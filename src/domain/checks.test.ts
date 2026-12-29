import { describe, expect, it } from 'vitest'
import { initialBatches, initialFermentationPlans } from '../storage/sampleData'
import { checkReadingSet, checkSetId, checksDue, isFermenting, knownDensity } from './checks'
import { providedForms } from './forms'
import type { AnalysisSnapshot, Batch, ReadingSet } from './types'

const now = Date.parse('2026-10-29T12:00:00.000Z')
const hoursAgo = (hours: number) => new Date(now - hours * 3_600_000).toISOString()
const density = (sg: number, at: string): AnalysisSnapshot => ({ id: 'density', label: 'Density', abbreviation: 'SG', value: sg, unit: 'SG', observedAt: at })
const base = initialBatches.find((batch) => batch.vesselId)!
const wine = (id: string, changes: Partial<Batch> = {}): Batch => ({
  ...base,
  id,
  number: id,
  vesselId: `v-${id}`,
  status: 'active',
  inParts: undefined,
  partOf: undefined,
  startingSugarBrix: null,
  analyses: [],
  ...changes,
})
const planFor = (batchId: string, status: 'active' | 'completed' = 'active') => ({ ...initialFermentationPlans[0], batchId, status })
const settings = { checkEveryHours: 24, dryAtSg: 0.996 }
const due = (batches: Batch[], plans = [planFor('none')]) => checksDue(batches, plans, settings, now).map((batch) => batch.id)

describe('fermentation checks (Gärkontrolle)', () => {
  it('makes a fermenting wine due once its last density reading is as old as the interval', () => {
    const batches = [wine('fresh', { analyses: [density(1.05, hoursAgo(23))] }), wine('stale', { analyses: [density(1.05, hoursAgo(24))] })]
    expect(due(batches)).toEqual(['stale'])
  })

  it('stops checking a wine without a plan once it is dry, and keeps checking one with an active plan', () => {
    const dry = wine('dry', { analyses: [density(0.996, hoursAgo(48))] })
    const planned = wine('planned', { analyses: [density(0.996, hoursAgo(48))] })
    const sweet = wine('sweet', { analyses: [density(1.02, hoursAgo(1))] })
    expect(due([dry, planned], [planFor('planned'), planFor('dry', 'completed')])).toEqual(['planned'])
    expect(isFermenting(dry, [dry], [], settings.dryAtSg)).toBe(false)
    expect(isFermenting(sweet, [sweet], [], settings.dryAtSg)).toBe(true)
  })

  it('goes by the starting sugar, from the start, until a density is read', () => {
    const started = (hours: number) => wine(`started-${hours}`, { startingSugarBrix: 22, startedAt: hoursAgo(hours) })
    expect(due([started(30), started(2)])).toEqual(['started-30'])
    // With neither, a wine with an active plan is due at once.
    expect(due([wine('unmeasured')], [planFor('unmeasured')])).toEqual(['unmeasured'])
  })

  it('reads a part with no reading of its own by its whole wine', () => {
    const fermenting = wine('fermenting', { vesselId: null, inParts: true, analyses: [density(1.04, hoursAgo(30))] })
    const dry = wine('dry', { vesselId: null, inParts: true, analyses: [density(0.992, hoursAgo(300))] })
    const parts = [wine('fermenting-1', { partOf: 'fermenting' }), wine('dry-1', { partOf: 'dry' })]
    const batches = [fermenting, dry, ...parts]
    expect(knownDensity(parts[0], batches)).toEqual({ sg: 1.04, at: hoursAgo(30) })
    expect(due(batches)).toEqual(['fermenting-1'])
  })

  it('never checks a wine out of a tank, finished, or in parts', () => {
    const reading = { analyses: [density(1.05, hoursAgo(48))] }
    const batches = [wine('waiting', { ...reading, vesselId: null }), wine('finished', { ...reading, status: 'finished' }), wine('whole', { ...reading, inParts: true })]
    expect(due(batches, batches.map((batch) => planFor(batch.id)))).toEqual([])
  })

  it('measures the provided Fermentation check set, or else the first set with density', () => {
    const sets = providedForms.filter((form): form is ReadingSet => form.kind === 'reading')
    expect(checkReadingSet(sets)?.id).toBe(checkSetId)
    const own: ReadingSet = { id: 'own', kind: 'reading', name: 'Gärkontrolle', items: [{ metricId: 'temperature' }, { metricId: 'density' }] }
    expect(checkReadingSet([...sets.filter((set) => set.id !== checkSetId), own])?.id).toBe('own')
  })
})
