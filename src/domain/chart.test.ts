import { describe, expect, it } from 'vitest'
import {
  clampWindow,
  compareLines,
  dayTicks,
  niceScale,
  readingsWithLineage,
  stackLabels,
  targetSeries,
  timeTicks,
  valueAt,
} from './chart'
import { initialBatches, initialFermentationPlans } from '../storage/sampleData'
import type { Batch, BatchLineage, FermentationPlan, Observation } from './types'

const density = (id: string, value: number, observedAt: string): Observation => ({
  id,
  metricId: 'density',
  value,
  observedAt,
  actor: 'Maya Chen',
})

describe('readingsWithLineage', () => {
  const parent: Batch = {
    ...initialBatches[0],
    id: 'parent',
    number: 'P-1',
    observations: [
      density('p1', 1.08, '2026-10-01T08:00:00.000Z'),
      density('p2', 1.06, '2026-10-02T08:00:00.000Z'),
      density('p3', 1.04, '2026-10-04T08:00:00.000Z'),
    ],
  }
  const child: Batch = {
    ...initialBatches[0],
    id: 'child',
    number: 'C-1',
    observations: [density('c1', 1.05, '2026-10-03T08:00:00.000Z')],
  }
  const split: BatchLineage = {
    id: 'edge',
    kind: 'split',
    sourceBatchId: 'parent',
    targetBatchId: 'child',
    volumeL: 1000,
    occurredAt: '2026-10-02T12:00:00.000Z',
  }

  it('includes split-parent readings taken before the split', () => {
    const readings = readingsWithLineage(child, [parent, child], [split])
    expect(readings.map((reading) => [reading.id, reading.inheritedFrom])).toEqual([
      ['p1', 'P-1'],
      ['p2', 'P-1'],
      ['c1', undefined],
    ])
  })

  it('does not inherit readings through a blend', () => {
    const readings = readingsWithLineage(child, [parent, child], [
      { ...split, kind: 'blend' },
    ])
    expect(readings.map((reading) => reading.id)).toEqual(['c1'])
  })
})

describe('chart scales', () => {
  it('chooses tight density ticks', () => {
    const scale = niceScale(0.994, 1.104, 5)
    expect(scale.step).toBe(0.02)
    expect(scale.ticks[0]).toBe(0.98)
    expect(scale.ticks.at(-1)).toBe(1.12)
  })

  it('places time ticks on local midnights for multi-day spans', () => {
    const start = new Date(2026, 11, 1, 9, 30).getTime()
    const end = new Date(2026, 11, 5, 18, 0).getTime()
    const ticks = timeTicks(start, end, 7)
    expect(ticks.length).toBe(4)
    ticks.forEach((tick) => {
      expect(new Date(tick.at).getHours()).toBe(0)
      expect(tick.at).toBeGreaterThanOrEqual(start)
    })
  })
})

describe('chart helpers', () => {
  const series = [
    { at: 0, value: 1 },
    { at: 10, value: 2 },
  ]

  it('reads exact, interpolated, and stepped values', () => {
    expect(valueAt(series, 0, 1)).toEqual({ value: 1, exact: true })
    expect(valueAt(series, 5, 1)).toEqual({ value: 1.5, exact: false })
    expect(valueAt(series, 5, 0, true)).toEqual({ value: 1, exact: true })
    expect(valueAt(series, 20, 1)).toBeNull()
  })

  it('stacks overlapping labels into separate rows', () => {
    expect(
      stackLabels(
        [
          { x: 100, width: 50 },
          { x: 105, width: 50 },
          { x: 300, width: 50 },
        ],
        3,
      ),
    ).toEqual([0, 1, 0])
  })

  it('keeps a window inside the data extent', () => {
    const extent = { start: 0, end: 100 }
    expect(clampWindow({ start: 90, end: 120 }, extent)).toEqual({
      start: 70,
      end: 100,
    })
    expect(clampWindow({ start: -10, end: 200 }, extent)).toEqual(extent)
  })
})

describe('targetSeries', () => {
  const day = (date: number) => Date.parse(`2026-10-${String(date).padStart(2, '0')}T08:00:00.000Z`)
  const iso = (date: number) => new Date(day(date)).toISOString()
  const batch: Batch = { ...initialBatches[0], targetTemperatureC: 15, targetChanges: undefined }
  const series = (changes: Batch['targetChanges'], plan?: FermentationPlan) =>
    targetSeries({ ...batch, targetChanges: changes }, plan, day(1), day(20))

  it('draws the current target across the chart when nothing changed it', () => {
    expect(series(undefined)).toEqual([
      { at: day(1), value: 15 },
      { at: day(20), value: 15 },
    ])
  })

  it('steps through targets set by hand, leaving a gap while none was set', () => {
    const points = series([
      { at: iso(5), valueC: 12, fromC: 15 },
      { at: iso(8), valueC: null, fromC: 12 },
      { at: iso(11), valueC: 10, fromC: null },
    ])
    expect(points).toEqual([
      { at: day(1), value: 15 },
      { at: day(5), value: 12 },
      { at: day(8), value: 12 },
      { at: day(11), value: 10, breakBefore: true },
      { at: day(20), value: 10 },
    ])
    expect(valueAt(points, day(3), 0, true)?.value).toBe(15)
    expect(valueAt(points, day(6), 0, true)?.value).toBe(12)
    expect(valueAt(points, day(9), 0, true)).toBeNull()
    expect(valueAt(points, day(11), 0, true)?.value).toBe(10)
  })

  it("merges a plan's stage targets with targets set by hand, ending the plan's with the plan", () => {
    const template = initialFermentationPlans[0]
    const plan: FermentationPlan = {
      ...template,
      status: 'completed',
      completedAt: iso(12),
      stages: template.stages.map((stage, index) => ({
        ...stage,
        reachedAt: index === 0 ? iso(2) : index === 1 ? iso(6) : null,
        targetTemperatureC: index === 0 ? 22 : index === 1 ? 24 : null,
      })),
    }
    expect(series([{ at: iso(4), valueC: 20, fromC: 22 }, { at: iso(15), valueC: 12, fromC: 24 }], plan)).toEqual([
      { at: day(2), value: 22 },
      { at: day(4), value: 20 },
      { at: day(6), value: 24 },
      { at: day(12), value: 24 },
      { at: day(15), value: 12, breakBefore: true },
      { at: day(20), value: 12 },
    ])
  })
})

describe('compareLines', () => {
  const wine = (id: string, startedAt: string, observations: Observation[]): Batch => ({
    ...initialBatches[0],
    id,
    number: id,
    startedAt,
    observations,
  })
  const early = wine('early', '2026-10-01T08:00:00.000Z', [density('e1', 1.08, '2026-10-02T08:00:00.000Z')])
  const late = wine('late', '2026-10-05T08:00:00.000Z', [
    density('l1', 1.09, '2026-10-06T20:00:00.000Z'),
    { ...density('l2', 18, '2026-10-06T20:00:00.000Z'), metricId: 'temperature' },
  ])
  const lines = (axis: 'date' | 'day', plans: FermentationPlan[] = [], unit = 'SG') =>
    compareLines({ wines: [early, late], batches: [early, late], lineage: [], plans, definition: { id: 'density', unit }, axis })

  it('lines wines up by the days since each started, or places them by date', () => {
    expect(lines('day').map((line) => line.points.map((point) => [point.x, point.value]))).toEqual([[[2, 1.08]], [[2.5, 1.09]]])
    expect(lines('date')[1].points.map((point) => point.x)).toEqual([Date.parse('2026-10-06T20:00:00.000Z')])
  })

  it("counts days from the fermentation plan's start, and shows the winery's density unit", () => {
    const plan = { ...initialFermentationPlans[0], batchId: 'early', status: 'active' as const, startedAt: '2026-10-02T08:00:00.000Z' }
    const [first] = lines('day', [plan], '°Oe')
    expect(first.points.map((point) => [point.x, point.value])).toEqual([[1, 80]])
  })

  it('marks whole days along a day axis', () => {
    expect(dayTicks(1, 4.5)).toEqual([1, 2, 3, 4])
    expect(dayTicks(0.5, 30)).toEqual([5, 10, 15, 20, 25, 30])
  })
})
