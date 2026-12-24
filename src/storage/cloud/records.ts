import { lotLabel } from '../../domain/inventory'
import { inPlace } from '../../domain/positions'
import type { Positioned } from '../../domain/types'
import { strings } from '../../strings'
import { collections, emptyWineryState, type WineryState } from '../wineryData'

/** One row of winery_records as the database returns it. */
export interface StoredRecord {
  collection: string
  id: string
  data: Record<string, unknown>
  version: number
}

/** What the client last saved or loaded for one record. */
export interface BaseEntry {
  collection: string
  id: string
  version: number
  json: string
}

/** Keyed by `${collection}/${id}`. */
export type BaseMap = Map<string, BaseEntry>

export interface RecordChange {
  key: string
  collection: string
  id: string
  op: 'upsert' | 'delete'
  data?: Record<string, unknown>
  json?: string
  baseVersion: number | null
}

const recordKey = (collection: string, id: string) => `${collection}/${id}`

/** The collections this version stores. Records of any other, from a newer version, are left alone. */
const storedCollections = new Set(collections.map((spec) => spec.storage))

/** JSON with sorted keys, so key order never counts as a change. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null'
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : stableStringify(item))).join(',')}]`
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined && typeof item !== 'function')
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
  return `{${entries
    .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`)
    .join(',')}}`
}

/**
 * Records in the order they should be stored. Lists that add new items at
 * the front are stored oldest first, so loading by insertion order and
 * reversing restores the app's order.
 */
export function storageEntries(state: WineryState) {
  const entries: Array<{ collection: string; id: string; data: Record<string, unknown> }> = []
  for (const spec of collections) {
    if (spec.kind === 'map') {
      const map = state[spec.key] as unknown as Record<string, Record<string, unknown>>
      for (const [id, data] of Object.entries(map)) {
        entries.push({ collection: spec.storage, id, data })
      }
      continue
    }
    const list = state[spec.key] as unknown as Array<Record<string, unknown> & { id: string }>
    const ordered = spec.order === 'prepend' ? [...list].reverse() : list
    for (const item of ordered) {
      entries.push({ collection: spec.storage, id: item.id, data: item })
    }
  }
  return entries
}

/** The changes that turn the saved records into the current state. */
export function diffState(base: BaseMap, state: WineryState): RecordChange[] {
  const changes: RecordChange[] = []
  const seen = new Set<string>()
  for (const entry of storageEntries(state)) {
    const key = recordKey(entry.collection, entry.id)
    if (seen.has(key)) continue
    seen.add(key)
    const json = stableStringify(entry.data)
    const prior = base.get(key)
    if (prior?.json === json) continue
    changes.push({
      key,
      collection: entry.collection,
      id: entry.id,
      op: 'upsert',
      data: entry.data,
      json,
      baseVersion: prior ? prior.version : null,
    })
  }
  for (const [key, prior] of base) {
    if (seen.has(key) || !storedCollections.has(prior.collection)) continue
    changes.push({
      key,
      collection: prior.collection,
      id: prior.id,
      op: 'delete',
      baseVersion: prior.version,
    })
  }
  return changes
}

export function baseFromRecords(records: StoredRecord[]): BaseMap {
  return new Map(
    records.map((record) => [
      recordKey(record.collection, record.id),
      {
        collection: record.collection,
        id: record.id,
        version: record.version,
        json: stableStringify(record.data),
      },
    ]),
  )
}

/** Rebuilds the app state from records ordered by insertion. */
export function stateFromRecords(records: StoredRecord[]): WineryState {
  const state = emptyWineryState()
  const byCollection = new Map<string, StoredRecord[]>()
  for (const record of records) {
    const list = byCollection.get(record.collection) ?? []
    list.push(record)
    byCollection.set(record.collection, list)
  }
  for (const spec of collections) {
    const stored = byCollection.get(spec.storage) ?? []
    if (spec.kind === 'map') {
      ;(state as unknown as Record<string, unknown>)[spec.key] = Object.fromEntries(
        stored.map((record) => [record.id, record.data]),
      )
      continue
    }
    const items = stored.map((record) => ({ ...record.data, id: record.id }))
    const ordered = spec.order === 'prepend' ? items.reverse() : items
    ;(state as unknown as Record<string, unknown>)[spec.key] = spec.positioned ? inPlace(ordered as Array<Positioned>) : ordered
  }
  for (const batch of state.batches) {
    batch.observations ??= []
    batch.events ??= []
  }
  return state
}

/** The saved records after a successful save of these changes. */
export function applySaved(
  base: BaseMap,
  changes: RecordChange[],
  versions: Array<{ collection: string; id: string; version: number }>,
): BaseMap {
  const next = new Map(base)
  const saved = new Map(versions.map((entry) => [recordKey(entry.collection, entry.id), entry.version]))
  for (const change of changes) {
    if (change.op === 'delete') {
      next.delete(change.key)
      continue
    }
    const version = saved.get(change.key)
    if (version === undefined) continue
    next.set(change.key, {
      collection: change.collection,
      id: change.id,
      version,
      json: change.json ?? stableStringify(change.data),
    })
  }
  return next
}

/** A short description of a save for the activity log, e.g. "2 batches, 1 tank". */
export function summarizeChanges(changes: RecordChange[]) {
  const counts = new Map<string, number>()
  for (const change of changes) {
    counts.set(change.collection, (counts.get(change.collection) ?? 0) + 1)
  }
  return Array.from(counts, ([collection, count]) => {
    const [one, many] = strings.activityLog.kinds[collection] ?? [collection, collection]
    return `${count} ${count === 1 ? one : many}`
  }).join(', ')
}

/** How a logged change names its record, by collection, most useful first. */
const recordNames: Partial<Record<string, (state: WineryState, id: string) => string | undefined>> = {
  batches: (state, id) => state.batches.find((item) => item.id === id)?.number,
  vessels: (state, id) => state.vessels.find((item) => item.id === id)?.name,
  'work-orders': (state, id) => state.workOrders.find((item) => item.id === id)?.code,
  'inventory-lots': (state, id) => {
    const lot = state.inventoryLots.find((item) => item.id === id)
    return lot && lotLabel(lot)
  },
  cellars: (state, id) => state.cellars.find((item) => item.id === id)?.name,
  'treatment-products': (state, id) => state.treatmentProducts.find((item) => item.id === id)?.name,
  'plan-templates': (state, id) => state.planTemplates.find((item) => item.id === id)?.name,
}
const namedOrder = Object.keys(recordNames)

export interface NamedRecord {
  collection: string
  id: string
  name: string
}

/**
 * The records a logged save changed that still exist and have a name, once
 * each: batches by number, then tanks, work orders, lots, cellars, products,
 * and plan templates. Records of the `first` kind come before the rest.
 */
export function namedRecords(
  changes: Array<{ collection: string; id: string; op: string }>,
  state: WineryState,
  first?: string,
): NamedRecord[] {
  const seen = new Set<string>()
  const rank = (collection: string) => (collection === first ? -1 : namedOrder.indexOf(collection))
  return changes
    .flatMap((change) => {
      const key = recordKey(change.collection, change.id)
      if (change.op === 'delete' || seen.has(key)) return []
      seen.add(key)
      const name = recordNames[change.collection]?.(state, change.id)
      return name ? [{ collection: change.collection, id: change.id, name }] : []
    })
    .sort((left, right) => rank(left.collection) - rank(right.collection))
}
