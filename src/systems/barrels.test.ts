import { describe, expect, it } from 'vitest'
import type { Vessel } from '../domain/types'
import { sampleWineryState } from '../storage/wineryData'
import { careForBarrels } from './barrels'
import type { CommandContext } from './winery'

const base = sampleWineryState()
const context: CommandContext = { actor: 'Maya', at: '2026-05-01T10:00:00.000Z' }
const barrel = (id: string, extra: Partial<Vessel> = {}): Vessel => ({
  id,
  cellarId: base.cellars[0].id,
  name: id.toUpperCase(),
  description: '',
  tankType: 'barrel',
  capacityL: 225,
  cleanliness: 'needs-cleaning',
  lastSanitizedAt: '2026-04-01T08:00:00.000Z',
  ...extra,
})
const state = { ...base, vessels: [...base.vessels, barrel('b1'), barrel('b2'), barrel('b3', { batchId: base.batches[0].id })] }

describe('barrel care', () => {
  it('burns sulfur in empty barrels, putting each in storage with its own record', () => {
    const { changes, notice } = careForBarrels(state, { vesselIds: ['b1', 'b2'], kind: 'sulfured', at: '2026-05-02T09:00:00.000Z', note: ' 2.5 g ' }, context)
    const stored = changes.vessels?.filter((vessel) => ['b1', 'b2'].includes(vessel.id))
    expect(stored?.every((vessel) => vessel.cleanliness === 'stored' && vessel.lastSanitizedAt === '2026-05-02T09:00:00.000Z')).toBe(true)
    expect(changes.sanitationRecords?.slice(0, 2)).toEqual([
      expect.objectContaining({ vesselId: 'b1', kind: 'sulfured', note: '2.5 g', by: 'Maya', at: '2026-05-02T09:00:00.000Z' }),
      expect.objectContaining({ vesselId: 'b2', kind: 'sulfured', note: '2.5 g' }),
    ])
    expect(changes.sanitationRecords).toHaveLength(state.sanitationRecords.length + 2)
    expect(notice).toBe('Sulfur burned: 2 barrels.')
  })

  it('keeps a later sanitation date when care is recorded for an earlier day', () => {
    const { changes } = careForBarrels(state, { vesselIds: ['b1'], kind: 'sulfured', at: '2026-03-20T09:00:00.000Z', note: '' }, context)
    expect(changes.vessels?.find((vessel) => vessel.id === 'b1')).toMatchObject({ cleanliness: 'stored', lastSanitizedAt: '2026-04-01T08:00:00.000Z' })
  })

  it('refuses tanks that aren’t barrels, and barrels holding wine', () => {
    const tank = base.vessels.find((vessel) => !vessel.batchId)!.id
    for (const vesselIds of [[tank], ['b3'], []]) {
      expect(() => careForBarrels(state, { vesselIds, kind: 'sulfured', at: context.at, note: '' }, context)).toThrow('Only empty barrels')
    }
  })

  it('tops up only barrels kept with holding water, without counting it as sanitizing', () => {
    expect(() => careForBarrels(state, { vesselIds: ['b1'], kind: 'topped-up', at: context.at, note: '' }, context)).toThrow('Only barrels kept with holding water')
    const filled = careForBarrels(state, { vesselIds: ['b1'], kind: 'holding-water', at: '2026-05-02T09:00:00.000Z', note: '' }, context).changes
    const next = { ...state, vessels: filled.vessels!, sanitationRecords: filled.sanitationRecords! }
    const topped = careForBarrels(next, { vesselIds: ['b1'], kind: 'topped-up', at: '2026-05-20T09:00:00.000Z', note: '' }, context).changes
    expect(topped.vessels?.find((vessel) => vessel.id === 'b1')?.lastSanitizedAt).toBe('2026-05-02T09:00:00.000Z')
    expect(topped.sanitationRecords?.[0]).toMatchObject({ kind: 'topped-up' })
    expect(topped.sanitationRecords?.[0]).not.toHaveProperty('note')
  })
})
