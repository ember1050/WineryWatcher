import { describe, expect, it } from 'vitest'
import type { Batch } from '../domain/types'
import { sampleWineryState } from '../storage/wineryData'
import { setTarget } from './targets'
import { CommandError, type CommandContext } from './winery'

const context: CommandContext = { actor: 'Owner', at: '2026-05-02T09:00:00.000Z' }
const base = sampleWineryState()
const batch: Batch = { ...base.batches[0], targetTemperatureC: 15, targetChanges: undefined }
const state = { ...base, batches: [batch] }
const run = (value: string, from: Batch = batch) =>
  setTarget({ ...state, batches: [from] }, { batchId: batch.id, value }, context)

describe('setTarget', () => {
  it('sets a new target, keeping the one it replaced and when', () => {
    const outcome = run('12.5')
    const next = outcome.changes.batches![0]
    expect(next.targetTemperatureC).toBe(12.5)
    expect(next.targetChanges).toEqual([{ at: context.at, valueC: 12.5, fromC: 15 }])
    expect(next.events[0]).toMatchObject({ title: 'Target temperature set', detail: '15.0 °C → 12.5 °C.', actor: 'Owner' })
    expect(outcome.notice).toBe('Target set to 12.5 °C.')
  })

  it('clears the target when left empty, and adds to earlier changes', () => {
    const earlier = { at: '2026-05-01T09:00:00.000Z', valueC: 15, fromC: null }
    const next = run(' ', { ...batch, targetChanges: [earlier] }).changes.batches![0]
    expect(next.targetTemperatureC).toBeNull()
    expect(next.targetChanges).toEqual([earlier, { at: context.at, valueC: null, fromC: 15 }])
    expect(next.events[0]).toMatchObject({ title: 'Target temperature cleared', detail: 'Was 15.0 °C.' })
  })

  it('refuses a target out of range, the same target, or clearing no target', () => {
    expect(() => run('41')).toThrow(CommandError)
    expect(() => run('abc')).toThrow('Enter a target from -5 to 40 °C')
    expect(() => run('15')).toThrow('That is already the target.')
    expect(() => run('', { ...batch, targetTemperatureC: null })).toThrow('There is no target to clear')
  })
})
