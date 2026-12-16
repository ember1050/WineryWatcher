import { describe, expect, it } from 'vitest'
import { barrelStorage } from './barrels'
import type { SanitationRecord, Vessel } from './types'

const settings = { sulfurEveryWeeks: 4, topUpEveryWeeks: 3 }
const barrel: Vessel = {
  id: 'b1',
  cellarId: 'c',
  name: 'B1 1',
  description: '',
  tankType: 'barrel',
  capacityL: 225,
  cleanliness: 'stored',
  lastSanitizedAt: '2026-01-01T00:00:00.000Z',
}
const record = (at: string, kind?: SanitationRecord['kind']): SanitationRecord => ({ id: at, vesselId: 'b1', at, by: 'Maya', kind })
const day = (date: string) => Date.parse(`${date}T12:00:00.000Z`)

describe('barrel storage', () => {
  it('is due for sulfur again some weeks after it was burned', () => {
    const records = [record('2026-03-01T09:00:00.000Z', 'sulfured')]
    expect(barrelStorage(barrel, records, settings, day('2026-03-28'))).toMatchObject({ method: 'sulfur', since: '2026-03-01T09:00:00.000Z', due: false })
    expect(barrelStorage(barrel, records, settings, day('2026-03-29'))).toMatchObject({ dueAt: '2026-03-29T09:00:00.000Z', due: true })
  })

  it('keeps holding water from its fill, due some weeks after the latest top-up', () => {
    const records = [record('2026-03-01T09:00:00.000Z', 'holding-water'), record('2026-03-15T09:00:00.000Z', 'topped-up')]
    expect(barrelStorage(barrel, records, settings, day('2026-04-04'))).toMatchObject({
      method: 'water',
      since: '2026-03-01T09:00:00.000Z',
      last: '2026-03-15T09:00:00.000Z',
      dueAt: '2026-04-05T09:00:00.000Z',
      due: false,
    })
  })

  it('starts again after a rinse, and when holding water follows sulfur', () => {
    const records = [
      record('2026-01-05T09:00:00.000Z', 'holding-water'),
      record('2026-02-01T09:00:00.000Z'),
      record('2026-03-01T09:00:00.000Z', 'sulfured'),
      record('2026-03-20T09:00:00.000Z', 'topped-up'),
    ]
    expect(barrelStorage(barrel, records.slice(0, 3), settings, day('2026-03-02'))).toMatchObject({ method: 'sulfur', since: '2026-03-01T09:00:00.000Z' })
    // A top-up after sulfur, with no fill since the rinse, keeps water from the top-up itself.
    expect(barrelStorage(barrel, records, settings, day('2026-03-21'))).toMatchObject({ method: 'water', since: '2026-03-20T09:00:00.000Z' })
  })

  it('applies only to empty barrels in storage', () => {
    const records = [record('2026-03-01T09:00:00.000Z', 'sulfured')]
    const now = day('2026-03-02')
    expect(barrelStorage({ ...barrel, tankType: 'standard' }, records, settings, now)).toBeNull()
    expect(barrelStorage({ ...barrel, batchId: 'x' }, records, settings, now)).toBeNull()
    expect(barrelStorage({ ...barrel, cleanliness: 'clean' }, records, settings, now)).toBeNull()
    expect(barrelStorage(barrel, [], settings, now)).toMatchObject({ method: null, since: barrel.lastSanitizedAt })
  })
})
