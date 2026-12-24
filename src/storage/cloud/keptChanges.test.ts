import { describe, expect, it } from 'vitest'
import { sampleWineryState, type WineryState } from '../wineryData'
import {
  forgetKept,
  keepChanges,
  keptChanges,
  keptFromRefusal,
  keptToOffer,
  mergeChange,
  restoreKept,
  type KeptChanges,
} from './keptChanges'
import { baseFromRecords, diffState, stateFromRecords, storageEntries } from './records'

/** The sample winery as loading it from the server gives it: the state and the saved records. */
function loaded() {
  const records = storageEntries(sampleWineryState()).map((entry) => ({ ...entry, data: JSON.parse(JSON.stringify(entry.data)), version: 1 }))
  return { state: stateFromRecords(records), base: baseFromRecords(records) }
}

const copy = (state: WineryState): WineryState => JSON.parse(JSON.stringify(state))

/** A browser store in memory. */
function memoryStore() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  }
}

describe('kept changes', () => {
  it('keeps what a refused save left unsaved, each change with the record as it was', () => {
    const { state, base } = loaded()
    expect(keptFromRefusal(base, state, 'now', 5)).toBeNull()

    const mine = copy(state)
    const [changed, , removed] = mine.batches
    const before = JSON.parse(JSON.stringify(changed))
    changed.designation = 'Reserve'
    mine.batches = mine.batches.filter((batch) => batch !== removed)
    mine.batches.unshift({ ...changed, id: 'added', number: '2026-NEW-1' })

    const kept = keptFromRefusal(base, mine, '2026-12-24T14:00:00.000Z', 5)
    expect(kept?.at).toBe('2026-12-24T14:00:00.000Z')
    expect(kept?.version).toBe(5)
    const byId = new Map(kept?.changes.map((change) => [change.id, change]))
    expect(byId.get(changed.id)).toMatchObject({ collection: 'batches', op: 'upsert', base: before, data: { designation: 'Reserve' } })
    expect(byId.get('added')).toMatchObject({ op: 'upsert', base: null })
    expect(byId.get(removed.id)).toMatchObject({ op: 'delete', base: { number: removed.number } })
    expect(kept?.names).toEqual(expect.arrayContaining([changed.number, '2026-NEW-1']))
  })

  it('adds a second refusal to the first, and offers them only to a newer version', () => {
    const store = memoryStore()
    const first: KeptChanges = { at: 'first', version: 5, changes: [{ collection: 'batches', id: 'a', op: 'delete' }], names: ['A'] }
    const second: KeptChanges = { at: 'second', version: 5, changes: [{ collection: 'batches', id: 'b', op: 'delete' }], names: ['A', 'B'] }
    keepChanges('p', first, store)
    keepChanges('p', second, store)
    expect(keptChanges('p', store)).toEqual({ at: 'first', version: 5, changes: [...first.changes, ...second.changes], names: ['A', 'B'] })

    expect(keptToOffer('p', store, 5)).toBeNull()
    expect(keptToOffer('p', store, 6)?.changes).toHaveLength(2)
    expect(keptToOffer('other', store, 6)).toBeNull()

    forgetKept('p', store)
    expect(keptChanges('p', store)).toBeNull()
  })

  it("doesn't fail when the browser can't keep them", () => {
    const full = { ...memoryStore(), setItem: () => { throw new Error('QuotaExceededError') } }
    expect(() => keepChanges('p', { at: 'now', version: 5, changes: [], names: [] }, full)).not.toThrow()
    expect(keptChanges('p', { ...memoryStore(), getItem: () => '{not json' })).toBeNull()
  })
})

describe('merging a kept change', () => {
  it('lets values they changed win, keeping what others changed and fields their version left out', () => {
    expect(mergeChange({ a: 1, b: 1, dropped: 'x' }, { a: 2, b: 1 }, { a: 1, b: 3, dropped: 'x', newer: true })).toEqual({ a: 2, b: 3, dropped: 'x', newer: true })
    expect(mergeChange({ s: { x: 1, y: 1 } }, { s: { x: 2, y: 1 } }, { s: { x: 1, y: 5 } })).toEqual({ s: { x: 2, y: 5 } })
    expect(mergeChange({ a: 1 }, { a: 1 }, { a: 7 })).toEqual({ a: 7 })
  })

  it('merges lists of items with ids by id, keeping items others added', () => {
    const base = { readings: [{ id: 'r1', v: 1 }, { id: 'r2', v: 2 }] }
    const mine = { readings: [{ id: 'r1', v: 10 }, { id: 'r3', v: 3 }] }
    const current = { readings: [{ id: 'r1', v: 1, unit: 'g' }, { id: 'r2', v: 2 }, { id: 'r4', v: 4 }] }
    expect(mergeChange(base, mine, current)).toEqual({ readings: [{ id: 'r1', v: 10, unit: 'g' }, { id: 'r4', v: 4 }, { id: 'r3', v: 3 }] })
  })

  it('takes their value for anything else they changed', () => {
    expect(mergeChange({ tags: ['a'] }, { tags: ['a', 'b'] }, { tags: ['c'] })).toEqual({ tags: ['a', 'b'] })
    expect(mergeChange({ n: 1 }, { n: null }, { n: 4 })).toEqual({ n: null })
  })
})

describe('saving kept changes on the latest records', () => {
  it('merges changed records, adds new ones, and removes deleted ones', () => {
    const { state, base } = loaded()
    const mine = copy(state)
    const [changed, , removed] = mine.batches
    changed.designation = 'Reserve'
    mine.batches = mine.batches.filter((batch) => batch !== removed)
    mine.batches.unshift({ ...changed, id: 'added', number: '2026-NEW-1' })
    const kept = keptFromRefusal(base, mine, 'now', 5)!

    // Meanwhile someone else changed another field of the same batch.
    const latest = copy(state)
    latest.batches[0].targetTemperatureC = 12
    const { state: restored, leftOut } = restoreKept(kept, latest)

    expect(leftOut).toBe(0)
    expect(restored.batches.find((batch) => batch.id === changed.id)).toMatchObject({ designation: 'Reserve', targetTemperatureC: 12 })
    expect(restored.batches[0].id).toBe('added')
    expect(restored.batches.some((batch) => batch.id === removed.id)).toBe(false)
    expect(diffState(baseFromRecords(storageEntries(latest).map((entry) => ({ ...entry, version: 1 }))), restored).map((change) => [change.id, change.op]).sort()).toEqual(
      [[changed.id, 'upsert'], ['added', 'upsert'], [removed.id, 'delete']].sort(),
    )
  })

  it('leaves out and counts a change to a record deleted since, or of a kind this version lacks', () => {
    const { state, base } = loaded()
    const mine = copy(state)
    mine.batches[1].designation = 'Reserve'
    const kept = keptFromRefusal(base, mine, 'now', 5)!
    kept.changes.push({ collection: 'retired-things', id: 'x', op: 'upsert', data: {}, base: null })

    const latest = copy(state)
    const gone = latest.batches[1].id
    latest.batches = latest.batches.filter((batch) => batch.id !== gone)
    const { state: restored, leftOut } = restoreKept(kept, latest)
    expect(leftOut).toBe(2)
    expect(restored.batches.some((batch) => batch.id === gone)).toBe(false)
  })

  it('changes nothing else, so only the kept changes are saved', () => {
    const { state, base } = loaded()
    const { state: restored, leftOut } = restoreKept({ at: 'now', version: 4, changes: [], names: [] }, state)
    expect(leftOut).toBe(0)
    expect(diffState(base, restored)).toEqual([])
  })
})
