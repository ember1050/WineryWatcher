import { describe, expect, it } from 'vitest'
import type { Batch, Observation } from '../domain/types'
import { sampleWineryState } from '../storage/wineryData'
import { correctReading } from './readings'
import type { CommandContext } from './winery'

const context: CommandContext = { actor: 'Owner', at: '2026-05-02T09:00:00.000Z' }
const reading = (id: string, metricId: string, value: number, observedAt: string): Observation => ({
  id,
  metricId,
  value,
  observedAt,
  actor: 'Worker',
})
const base = sampleWineryState()
const batch: Batch = {
  ...base.batches[0],
  currentTemperatureC: 18,
  observations: [
    reading('ph-new', 'ph', 3.8, '2026-05-01T10:00:00.000Z'),
    reading('ph-old', 'ph', 3.5, '2026-04-01T10:00:00.000Z'),
    reading('temp-new', 'temperature', 18, '2026-05-01T10:00:00.000Z'),
  ],
  analyses: [{ id: 'ph', label: 'pH', abbreviation: 'pH', unit: '', value: 3.8, observedAt: '2026-05-01T10:00:00.000Z' }],
}
const state = { ...base, batches: [batch] }
const correct = (observationId: string, value: string, reason = 'Typo') =>
  correctReading(state, { batchId: batch.id, observationId, value, reason }, context).changes.batches![0]

describe('correctReading', () => {
  it('changes the latest reading and the batch result, keeping the old value and why', () => {
    const next = correct('ph-new', '3.4')
    expect(next.observations[0]).toMatchObject({ value: 3.4, corrections: [{ from: 3.8, actor: 'Owner', at: context.at, reason: 'Typo' }] })
    expect(next.analyses[0].value).toBe(3.4)
    expect(next.events[0]).toMatchObject({ kind: 'analysis', title: 'pH corrected', actor: 'Owner' })
    expect(next.events[0].detail).toContain('Changed from 3.8 to 3.4')
  })

  it('leaves the batch result alone when an older reading is corrected', () => {
    const next = correct('ph-old', '3.6')
    expect(next.observations[1].value).toBe(3.6)
    expect(next.analyses[0].value).toBe(3.8)
  })

  it('updates the current temperature from the latest temperature reading', () => {
    expect(correct('temp-new', '16.5').currentTemperatureC).toBe(16.5)
  })

  it('needs a new value and a reason', () => {
    expect(() => correct('ph-new', '3.8')).toThrow('already recorded')
    expect(() => correct('ph-new', '')).toThrow('corrected value')
    expect(() => correct('ph-new', '3.4', ' ')).toThrow('reason')
  })
})
