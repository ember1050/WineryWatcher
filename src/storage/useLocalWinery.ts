import { useEffect, useMemo, useRef, useState, type SetStateAction } from 'react'
import {
  collections,
  sampleWineryState,
  type WineryData,
  type WinerySetters,
  type WineryState,
} from './wineryData'

const key = (name: string) => `winerywatcher.v3.${name}`

/** A fingerprint of the sample winery, set at build time from its source. */
declare const __SAMPLE_VERSION__: string
/** The sample a browser's demo was made from. */
const sampleVersionKey = 'winerywatcher.sample-version'

/**
 * Reads each collection saved in this browser; anything missing comes from the sample winery.
 * A demo kept from an older sample, or from before samples were marked, starts again from
 * the current one, so its new tanks and records show (#5).
 */
function loadState(): { state: WineryState; refreshed: boolean } {
  const state = sampleWineryState()
  const stored = collections.map((spec) => {
    try {
      return { spec, value: window.localStorage.getItem(key(spec.storage)) }
    } catch {
      return { spec, value: null }
    }
  })
  let refreshed = false
  try {
    refreshed = stored.some(({ value }) => value !== null) && window.localStorage.getItem(sampleVersionKey) !== __SAMPLE_VERSION__
  } catch {
    // Storage that can't be read keeps the sample data.
  }
  if (refreshed) return { state, refreshed }
  for (const { spec, value } of stored) {
    try {
      if (value) (state as unknown as Record<string, unknown>)[spec.key] = JSON.parse(value)
    } catch {
      // A damaged entry keeps the sample data.
    }
  }
  return { state, refreshed }
}

/** The demo winery, saved only in this browser; `refreshed` when an older sample was replaced. */
export function useLocalWinery(): WineryData & { refreshed: boolean } {
  const [start] = useState(loadState)
  const [state, setState] = useState(start.state)
  const saved = useRef<WineryState | null>(null)

  // Marks which sample this browser's demo comes from.
  useEffect(() => {
    try {
      window.localStorage.setItem(sampleVersionKey, __SAMPLE_VERSION__)
    } catch {
      // Without storage the demo isn't kept anyway.
    }
  }, [])

  // Writes only the collections that changed since the last save; the first save writes them all,
  // which replaces an older sample's copy.
  useEffect(() => {
    for (const spec of collections) {
      if (saved.current?.[spec.key] !== state[spec.key]) {
        window.localStorage.setItem(key(spec.storage), JSON.stringify(state[spec.key]))
      }
    }
    saved.current = state
  }, [state])

  const set = useMemo(() => {
    const setters: Record<string, (action: SetStateAction<unknown>) => void> = {}
    for (const spec of collections) {
      setters[spec.key] = (action) =>
        setState((previous) => {
          const current = previous[spec.key]
          const next =
            typeof action === 'function' ? (action as (value: unknown) => unknown)(current) : action
          return next === current ? previous : { ...previous, [spec.key]: next }
        })
    }
    return setters as unknown as WinerySetters
  }, [])

  return { state, set, replaceAll: setState, refreshed: start.refreshed }
}
