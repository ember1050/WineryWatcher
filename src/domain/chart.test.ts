import { describe, expect, it } from 'vitest'
import {
  clampWindow,
  niceScale,
  readingsWithLineage,
  stackLabels,
  timeTicks,
  valueAt,
} from './chart'
import { initialBatches } from '../storage/sampleData'
import type { Batch, BatchLineage, Observation } from './types'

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
