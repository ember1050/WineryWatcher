import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react'
import { collections, type WineryData, type WinerySetters, type WineryState } from '../wineryData'
import {
  applyChanges,
  CloudError,
  getRevision,
  getSnapshot,
  toCloudError,
  type Member,
  type Snapshot,
  type WineryRole,
} from './api'
import {
  applySaved,
  baseFromRecords,
  diffState,
  stateFromRecords,
  summarizeChanges,
  type BaseMap,
  type RecordChange,
} from './records'
import { keepChanges, keptFromRefusal } from './keptChanges'

export type SyncStatus = 'loading' | 'saved' | 'saving' | 'offline' | 'error'

export interface CloudWinery {
  data: WineryData | null
  status: SyncStatus
  loadError: string | null
  /** The winery was deleted, or this member was removed from it. */
  gone: boolean
  /** The server refused a save from this version of the app; reloading gets the new one (#7). */
  outdated: boolean
  role: WineryRole | null
  members: Member[]
  wineryName: string
  /** Replaces local state with the server copy. */
  reload: () => Promise<void>
  /** Picks up other members' changes unless local edits are still saving. */
  refresh: () => Promise<void>
  hasUnsavedChanges: () => boolean
}

const SAVE_DELAY_MS = 300
const RETRY_MS = 5000
const POLL_MS = 60_000

/**
 * A shared winery. Edits apply locally at once and are saved in the
 * background; other members' saves arrive through Realtime (with focus,
 * reconnect, and polling as fallbacks).
 *
 * Every save or membership change raises the winery's revision by one, so a
 * save that comes back exactly one revision later means nobody else saved in
 * between. When a newer revision is known, the local copy is missing someone's
 * work and is reloaded as soon as local edits are saved.
 */
export function useCloudWinery(
  client: SupabaseClient,
  wineryId: string,
  onNotice: (message: string) => void,
  /** Where this winery's per-device settings live; a save refused as too old keeps its changes there. */
  storagePrefix: string,
): CloudWinery {
  const [state, setState] = useState<WineryState | null>(null)
  const [meta, setMeta] = useState<{ role: WineryRole; members: Member[]; name: string } | null>(
    null,
  )
  const [status, setStatus] = useState<SyncStatus>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [gone, setGone] = useState(false)
  const [outdated, setOutdated] = useState(false)

  const stateRef = useRef<WineryState | null>(null)
  const baseRef = useRef<BaseMap>(new Map())
  /** The revision the local base fully reflects. */
  const revisionRef = useRef(0)
  /** The newest revision seen from the server. */
  const remoteRevisionRef = useRef(0)
  /** Counts local edits, so a reload never overwrites one made while it ran. */
  const editsRef = useRef(0)
  const savingRef = useRef(false)
  const pendingRef = useRef<{ changes: RecordChange[]; requestId: string } | null>(null)
  const retryRef = useRef<number | undefined>(undefined)
  const noticeRef = useRef(onNotice)
  const saveRef = useRef<() => Promise<void>>(() => Promise.resolve())
  const closedRef = useRef(false)

  useEffect(() => {
    noticeRef.current = onNotice
  }, [onNotice])

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const hasUnsavedChanges = useCallback(
    () =>
      savingRef.current ||
      pendingRef.current !== null ||
      (stateRef.current !== null && diffState(baseRef.current, stateRef.current).length > 0),
    [],
  )

  const isBehind = useCallback(() => remoteRevisionRef.current > revisionRef.current, [])

  const noteRemoteRevision = useCallback((revision: number) => {
    remoteRevisionRef.current = Math.max(remoteRevisionRef.current, revision)
  }, [])

  const applySnapshot = useCallback((snapshot: Snapshot) => {
    baseRef.current = baseFromRecords(snapshot.records)
    revisionRef.current = Number(snapshot.winery.revision)
    remoteRevisionRef.current = Math.max(remoteRevisionRef.current, revisionRef.current)
    const next = stateFromRecords(snapshot.records)
    stateRef.current = next
    setState(next)
    setMeta({ role: snapshot.role, members: snapshot.members, name: snapshot.winery.name })
    setLoadError(null)
  }, [])

  /**
   * With force, local edits are discarded. Without it, edits made while the
   * snapshot downloaded win: they are saved first and the reload follows.
   */
  const load = useCallback(
    async (force: boolean) => {
      const edits = editsRef.current
      const snapshot = await getSnapshot(client, wineryId)
      if (!force && (editsRef.current !== edits || savingRef.current)) {
        noteRemoteRevision(Number(snapshot.winery.revision))
        return
      }
      applySnapshot(snapshot)
    },
    [applySnapshot, client, noteRemoteRevision, wineryId],
  )

  const save = useCallback(async () => {
    if (savingRef.current) return
    window.clearTimeout(retryRef.current)
    savingRef.current = true
    let failure: CloudError | null = null
    try {
      for (;;) {
        const current = stateRef.current
        if (!current) break
        let request = pendingRef.current
        if (!request) {
          const changes = diffState(baseRef.current, current)
          if (changes.length === 0) break
          request = { changes, requestId: crypto.randomUUID() }
          pendingRef.current = request
        }
        setStatus('saving')
        const result = await applyChanges(
          client,
          wineryId,
          request.changes,
          summarizeChanges(request.changes),
          request.requestId,
        )
        pendingRef.current = null
        baseRef.current = applySaved(baseRef.current, request.changes, result.versions)
        const revision = Number(result.revision)
        noteRemoteRevision(revision)
        if (revision === revisionRef.current + 1) revisionRef.current = revision
      }
    } catch (caught) {
      failure = caught instanceof CloudError ? caught : toCloudError(caught as Error)
    } finally {
      savingRef.current = false
    }

    if (!failure) {
      if (isBehind()) {
        try {
          await load(false)
        } catch {
          // The next focus, reconnect, or poll tries again.
        }
      }
      setStatus('saved')
      return
    }
    if (failure.network) {
      // Keep the same request so a save that did arrive isn't applied twice.
      setStatus('offline')
      if (!closedRef.current) retryRef.current = window.setTimeout(() => void saveRef.current(), RETRY_MS)
      return
    }
    pendingRef.current = null
    if (failure.outdated) {
      // A refused older version is said once, with a way to reload, rather than at every save. What
      // wasn't saved is kept in this browser, for the new version to offer (keptChanges.ts).
      const current = stateRef.current
      const kept = current && keptFromRefusal(baseRef.current, current, new Date().toISOString())
      if (kept) keepChanges(storagePrefix, kept)
      setOutdated(true)
    } else
      noticeRef.current(
        failure.conflict
          ? `${failure.message} Your last change wasn't saved, so the latest records are shown. Please try it again.`
          : `Couldn't save: ${failure.message} The latest records are shown.`,
      )
    try {
      await load(true)
      setStatus('saved')
    } catch (reloadError) {
      setStatus(toCloudError(reloadError as Error).network ? 'offline' : 'error')
    }
  }, [client, isBehind, load, noteRemoteRevision, storagePrefix, wineryId])

  useEffect(() => {
    saveRef.current = save
  }, [save])

  // Leaving the winery (for another one, the demo, or with the browser's Back
  // button) sends edits still waiting out the save delay instead of dropping them.
  useEffect(() => {
    closedRef.current = false
    return () => {
      closedRef.current = true
      if (hasUnsavedChanges() && !savingRef.current) void saveRef.current()
    }
  }, [hasUnsavedChanges])

  /** Saving local edits reloads afterwards, so only reload now when idle. */
  const requestReload = useCallback(() => {
    if (hasUnsavedChanges()) return
    load(false).catch(() => {
      // The next focus, reconnect, or poll tries again.
    })
  }, [hasUnsavedChanges, load])

  const refreshIfChanged = useCallback(async () => {
    try {
      const revision = await getRevision(client, wineryId)
      // Members can always read their winery, so no row means it is gone for them.
      if (revision === null) {
        setGone(true)
        return
      }
      noteRemoteRevision(revision)
      if (isBehind()) requestReload()
      if (pendingRef.current) void save()
    } catch {
      // Offline; the next focus, reconnect, or poll tries again.
    }
  }, [client, isBehind, noteRemoteRevision, requestReload, save, wineryId])

  useEffect(() => {
    let cancelled = false
    getSnapshot(client, wineryId)
      .then((snapshot) => {
        if (cancelled) return
        applySnapshot(snapshot)
        setStatus('saved')
      })
      .catch((error) => {
        if (cancelled) return
        setLoadError(toCloudError(error as Error).message)
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [applySnapshot, client, wineryId])

  useEffect(() => {
    if (!state) return
    const timer = window.setTimeout(() => void save(), SAVE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [state, save])

  useEffect(() => {
    const channel = client
      .channel(`winery-${wineryId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'wineries', filter: `id=eq.${wineryId}` },
        (payload) => {
          noteRemoteRevision(Number((payload.new as { revision?: number }).revision ?? 0))
          if (isBehind()) requestReload()
        },
      )
      // Live updates start a moment after the records are read, and again after each reconnect;
      // anything saved in between is never sent, so it's fetched once they're ready.
      .on('system', {}, (payload: { status?: string }) => {
        if (payload.status === 'ok') void refreshIfChanged()
      })
      .subscribe()

    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshIfChanged()
    }
    const onFocus = () => void refreshIfChanged()
    const poll = window.setInterval(() => void refreshIfChanged(), POLL_MS)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      void client.removeChannel(channel)
      window.clearInterval(poll)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [client, isBehind, noteRemoteRevision, refreshIfChanged, requestReload, wineryId])

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.clearTimeout(retryRef.current)
    }
  }, [hasUnsavedChanges])

  const set = useMemo(() => {
    const setters: Record<string, (action: SetStateAction<unknown>) => void> = {}
    for (const spec of collections) {
      setters[spec.key] = (action) => {
        editsRef.current += 1
        setState((previous) => {
          if (!previous) return previous
          const current = previous[spec.key]
          const next =
            typeof action === 'function'
              ? (action as (value: unknown) => unknown)(current)
              : action
          return next === current ? previous : { ...previous, [spec.key]: next }
        })
      }
    }
    return setters as unknown as WinerySetters
  }, [])

  const data = useMemo(
    () =>
      state
        ? {
            state,
            set,
            replaceAll: (next: WineryState) => {
              editsRef.current += 1
              setState(next)
            },
          }
        : null,
    [set, state],
  )

  const reload = useCallback(() => load(true), [load])

  return {
    data,
    status,
    loadError,
    gone,
    outdated,
    role: meta?.role ?? null,
    members: meta?.members ?? [],
    wineryName: meta?.name ?? '',
    reload,
    refresh: refreshIfChanged,
    hasUnsavedChanges,
  }
}
