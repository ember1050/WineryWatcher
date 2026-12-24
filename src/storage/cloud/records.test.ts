import { describe, expect, it } from 'vitest'
import { sampleWineryState } from '../wineryData'
import {
  applySaved,
  baseFromRecords,
  diffState,
  namedRecords,
  stableStringify,
  stateFromRecords,
  summarizeChanges,
  type StoredRecord,
} from './records'

/** Pretends to save changes the way the database would. */
function store(changes: ReturnType<typeof diffState>, records: StoredRecord[] = []) {
  const next = [...records]
  const versions: Array<{ collection: string; id: string; version: number }> = []
  for (const change of changes) {
    const index = next.findIndex(
      (record) => record.collection === change.collection && record.id === change.id,
    )
    if (change.op === 'delete') {
      next.splice(index, 1)
      continue
    }
    const data = JSON.parse(JSON.stringify(change.data))
    if (index >= 0) {
      next[index] = { ...next[index], data, version: next[index].version + 1 }
      versions.push({ collection: change.collection, id: change.id, version: next[index].version })
    } else {
      next.push({ collection: change.collection, id: change.id, data, version: 1 })
      versions.push({ collection: change.collection, id: change.id, version: 1 })
    }
  }
  return { records: next, versions }
}

describe('cloud records', () => {
  it('round-trips a winery, keeping each list in the app order', () => {
    const state = sampleWineryState()
    const changes = diffState(new Map(), state)
    expect(changes.every((change) => change.op === 'upsert' && change.baseVersion === null)).toBe(true)

    const { records } = store(changes)
    const loaded = stateFromRecords(records)
    expect(loaded).toEqual(JSON.parse(JSON.stringify(state)))
    expect(diffState(baseFromRecords(records), loaded)).toEqual([])
  })

  it('loads a list an owner put in order in that order, items not yet placed after it', () => {
    const state = sampleWineryState()
    const grades = state.qualityGrades
    const last = grades[grades.length - 1]
    state.qualityGrades = grades.map((grade) =>
      grade === last ? { ...grade, position: 1 } : grade === grades[0] ? { ...grade, position: 2 } : grade,
    )
    const loaded = stateFromRecords(store(diffState(new Map(), state)).records)
    expect(loaded.qualityGrades.map((grade) => grade.id)).toEqual([last.id, grades[0].id, ...grades.slice(1, -1).map((grade) => grade.id)])
  })

  it('sends only changed records with the version last seen', () => {
    const { records } = store(diffState(new Map(), sampleWineryState()))
    const base = baseFromRecords(records)
    const state = stateFromRecords(records)

    state.batches = state.batches.map((batch, index) =>
      index === 0 ? { ...batch, designation: 'Renamed' } : batch,
    )
    state.vessels = state.vessels.filter((vessel) => vessel.id !== 'v-c04')
    delete state.cellarLayout['v-c04']

    const changes = diffState(base, state)
    expect(changes.map((change) => [change.op, change.collection, change.id, change.baseVersion])).toEqual([
      ['upsert', 'batches', state.batches[0].id, 1],
      ['delete', 'vessels', 'v-c04', 1],
      ['delete', 'layout', 'v-c04', 1],
    ])
    expect(summarizeChanges(changes)).toBe('1 batch, 1 tank, 1 map position')
  })

  it("leaves records of a collection it doesn't know alone, as a newer version saved them", () => {
    const { records } = store(diffState(new Map(), sampleWineryState()))
    const newer = [...records, { collection: 'later-things', id: 'l1', data: { name: 'From a newer version' }, version: 1 }]
    const state = stateFromRecords(newer)
    state.vessels = state.vessels.filter((vessel) => vessel.id !== 'v-c04')
    delete state.cellarLayout['v-c04']

    expect(diffState(baseFromRecords(newer), state).map((change) => [change.op, change.collection, change.id])).toEqual([
      ['delete', 'vessels', 'v-c04'],
      ['delete', 'layout', 'v-c04'],
    ])
  })

  it('stores new front-of-list records last so they load first', () => {
    const { records } = store(diffState(new Map(), sampleWineryState()))
    const base = baseFromRecords(records)
    const state = stateFromRecords(records)
    const newest = { ...state.workOrders[0], id: 'wo-new', code: 'WO-2026-999' }
    state.workOrders = [newest, ...state.workOrders]

    const changes = diffState(base, state)
    const saved = store(changes, records)
    expect(stateFromRecords(saved.records).workOrders[0].id).toBe('wo-new')
    const nextBase = applySaved(base, changes, saved.versions)
    expect(diffState(nextBase, stateFromRecords(saved.records))).toEqual([])
  })

  it('ignores key order and undefined values when comparing', () => {
    expect(stableStringify({ b: 1, a: { d: undefined, c: [1, 'x'] } })).toBe(
      stableStringify({ a: { c: [1, 'x'] }, b: 1 }),
    )
  })
})

describe('the activity log', () => {
  it('names every kind of record in a save summary', () => {
    const change = (collection: string) => ({ key: collection, op: 'upsert' as const, collection, id: collection, data: {}, baseVersion: null })
    expect(summarizeChanges([change('cellar-sections'), change('sanitation-records'), change('sanitation-records')])).toBe(
      '1 cellar section, 2 cleaning records',
    )
  })

  it('names the records a save changed that still exist, once each', () => {
    const state = sampleWineryState()
    const [batch] = state.batches
    const [order] = state.workOrders
    const named = namedRecords(
      [
        { collection: 'batches', id: batch.id, op: 'update' },
        { collection: 'vessels', id: 'v-a01', op: 'update' },
        { collection: 'batches', id: batch.id, op: 'update' },
        { collection: 'work-orders', id: order.id, op: 'insert' },
        { collection: 'vessels', id: 'v-gone', op: 'update' },
        { collection: 'vessels', id: 'v-a02', op: 'delete' },
        { collection: 'lineage', id: 'l-1', op: 'insert' },
      ],
      state,
    )
    expect(named).toEqual([
      { collection: 'batches', id: batch.id, name: batch.number },
      { collection: 'vessels', id: 'v-a01', name: 'A01' },
      { collection: 'work-orders', id: order.id, name: order.code },
    ])
  })

  it('names batches first in a large save, or the kind being looked for', () => {
    const state = sampleWineryState()
    const changes = [
      { collection: 'cellars', id: state.cellars[0].id, op: 'insert' },
      { collection: 'vessels', id: 'v-a01', op: 'insert' },
      { collection: 'batches', id: state.batches[0].id, op: 'insert' },
    ]
    expect(namedRecords(changes, state).map((record) => record.collection)).toEqual(['batches', 'vessels', 'cellars'])
    expect(namedRecords(changes, state, 'cellars').map((record) => record.collection)).toEqual(['cellars', 'batches', 'vessels'])
  })
})
