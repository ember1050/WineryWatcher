import { collections, type WineryState } from '../wineryData'
import { CLIENT_VERSION } from './api'
import { diffState, namedRecords, stableStringify, stateFromRecords, storageEntries, type BaseMap } from './records'

/** A change the server refused because it came from an older version of the app, as that person made it. */
export interface KeptChange {
  collection: string
  id: string
  op: 'upsert' | 'delete'
  /** The record as they left it. */
  data?: Record<string, unknown>
  /** The record as it was before they changed it; none for a record they added. */
  base?: Record<string, unknown> | null
}

/**
 * Changes kept in this browser after the server refused a save from an older version of the app
 * (#7), to offer again once a newer version has loaded.
 */
export interface KeptChanges {
  /** When the save was refused. */
  at: string
  /** The app version that made them; only a newer one offers them, as this one would be refused again. */
  version: number
  changes: KeptChange[]
  /** What they were about, such as batch numbers, to say what wasn't saved. */
  names: string[]
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const keyOf = (prefix: string) => `${prefix}.kept-changes`

/** Everything not yet saved when a save was refused: each change with the record as it was before. */
export function keptFromRefusal(base: BaseMap, state: WineryState, at: string, version = CLIENT_VERSION): KeptChanges | null {
  const changes = diffState(base, state)
  if (changes.length === 0) return null
  return {
    at,
    version,
    changes: changes.map((change) => {
      const prior = base.get(change.key)
      return {
        collection: change.collection,
        id: change.id,
        op: change.op,
        data: change.data,
        base: prior ? (JSON.parse(prior.json) as Record<string, unknown>) : null,
      }
    }),
    names: namedRecords(changes, state).map((record) => record.name),
  }
}

export function keptChanges(prefix: string, store: Store = localStorage): KeptChanges | null {
  try {
    const raw = store.getItem(keyOf(prefix))
    return raw ? (JSON.parse(raw) as KeptChanges) : null
  } catch {
    return null
  }
}

/** The kept changes this version of the app can save: ones an older version made. */
export function keptToOffer(prefix: string, store: Store = localStorage, version = CLIENT_VERSION): KeptChanges | null {
  const kept = keptChanges(prefix, store)
  return kept && kept.version < version && kept.changes.length > 0 ? kept : null
}

/** Adds to what's kept, so a second refused save before the reload keeps the first too. */
export function keepChanges(prefix: string, kept: KeptChanges, store: Store = localStorage) {
  const prior = keptChanges(prefix, store)
  const next: KeptChanges = prior
    ? {
        at: prior.at,
        version: Math.min(prior.version, kept.version),
        changes: [...prior.changes, ...kept.changes],
        names: [...new Set([...prior.names, ...kept.names])],
      }
    : kept
  try {
    store.setItem(keyOf(prefix), JSON.stringify(next))
  } catch {
    // A full browser store keeps nothing; the banner still asks for a reload.
  }
}

export function forgetKept(prefix: string, store: Store = localStorage) {
  store.removeItem(keyOf(prefix))
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const same = (left: unknown, right: unknown) => stableStringify(left) === stableStringify(right)
type Identified = Record<string, unknown> & { id: unknown }
const identified = (value: unknown): value is Identified[] => Array.isArray(value) && value.every((item) => isObject(item) && item.id !== undefined)
const idOf = (item: Identified) => stableStringify(item.id)

/**
 * What someone changed from base to mine, made on current: values they changed or added win,
 * and everything else stays as current has it, including fields their version didn't know. A
 * field they no longer have stays too, since an older app can drop fields it doesn't know.
 * Lists of items with ids, such as readings, merge by id: items they added, changed, or removed,
 * with others' items kept.
 */
export function mergeChange(base: unknown, mine: unknown, current: unknown): unknown {
  if (same(base, mine)) return current
  if (isObject(mine) && isObject(current)) {
    const before = isObject(base) ? base : {}
    const merged: Record<string, unknown> = { ...current }
    for (const [key, value] of Object.entries(mine)) {
      if (!same(before[key], value)) merged[key] = mergeChange(before[key], value, current[key])
    }
    return merged
  }
  if (identified(mine) && identified(current) && (base === undefined || identified(base))) {
    const before = new Map((base ?? []).map((item) => [idOf(item), item]))
    const theirs = new Map(mine.map((item) => [idOf(item), item]))
    const merged: unknown[] = current
      .filter((item) => !before.has(idOf(item)) || theirs.has(idOf(item)))
      .map((item) => (before.has(idOf(item)) ? mergeChange(before.get(idOf(item)), theirs.get(idOf(item)), item) : item))
    const present = new Set(current.map(idOf))
    for (const [id, item] of theirs) if (!before.has(id) && !present.has(id)) merged.push(item)
    return merged
  }
  return mine
}

/** The collections this version stores. */
const stored = new Set(collections.map((spec) => spec.storage))

/**
 * The latest state with kept changes made on it, in the order they were made. A change to a record
 * someone has deleted since, or to a kind of record this version doesn't keep, is left out and counted.
 */
export function restoreKept(kept: KeptChanges, state: WineryState) {
  const records = storageEntries(state)
  const indexOf = (change: KeptChange) => records.findIndex((record) => record.collection === change.collection && record.id === change.id)
  let leftOut = 0
  for (const change of kept.changes) {
    if (!stored.has(change.collection)) {
      leftOut += 1
      continue
    }
    const index = indexOf(change)
    if (change.op === 'delete') {
      if (index !== -1) records.splice(index, 1)
    } else if (index !== -1) {
      records[index] = { ...records[index], data: mergeChange(change.base ?? {}, change.data ?? {}, records[index].data) as Record<string, unknown> }
    } else if (change.base) {
      leftOut += 1
    } else {
      records.push({ collection: change.collection, id: change.id, data: change.data ?? {} })
    }
  }
  return { state: stateFromRecords(records.map((record) => ({ ...record, version: 0 }))), leftOut }
}
