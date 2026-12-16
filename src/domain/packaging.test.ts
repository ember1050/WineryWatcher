import { describe, expect, it } from 'vitest'
import { describeOutput, describePackaging, finishedAt, formatSize, lastVesselId, outputProblem, packagedVolume } from './packaging'

describe('packaging', () => {
  it('writes sizes as their labels do', () => {
    expect([0.75, 0.375, 0.187, 1.5, 20, 19.5].map(formatSize)).toEqual(['750 mL', '375 mL', '187 mL', '1.5 L', '20 L', '19.5 L'])
  })

  it('describes each output, and adds up the wine packaged', () => {
    const outputs = [
      { kind: 'bottles' as const, sizeL: 0.75, count: 1200 },
      { kind: 'kegs' as const, sizeL: 20, count: 1 },
      { kind: 'bag-in-box' as const, sizeL: 3, count: 10 },
      { kind: 'bulk' as const, volumeL: 500 },
      { kind: 'other' as const, volumeL: 40, description: 'distilled' },
    ]
    expect(outputs.map(describeOutput)).toEqual([
      '1,200 × 750 mL bottles',
      '1 × 20 L keg',
      '10 × 3 L bag-in-box',
      '500 L sold in bulk',
      '40 L distilled',
    ])
    expect(packagedVolume(outputs)).toBe(1490)
    expect(describePackaging({ finish: { at: '', vesselId: null, outputs: [], lossL: 4 } })).toBe('Nothing packaged')
    expect(describePackaging({})).toBeUndefined()
  })

  it('needs a size and a whole count, or a volume', () => {
    expect(outputProblem({ kind: 'bottles', sizeL: 0.75, count: 2.5 })).toBe('Enter how many, as a whole number.')
    expect(outputProblem({ kind: 'kegs', count: 3 })).toBe('Enter the size of each container.')
    expect(outputProblem({ kind: 'bulk' })).toBe('Enter the volume.')
    expect(outputProblem({ kind: 'other', volumeL: 12 })).toBeNull()
  })

  it('knows the tank a batch was last in, and when it was finished', () => {
    const finish = { at: '2026-08-18T22:45:00.000Z', vesselId: 'v-a03', outputs: [], lossL: 0 }
    expect(lastVesselId({ vesselId: null, finish })).toBe('v-a03')
    expect(lastVesselId({ vesselId: null, locations: [{ vesselId: 'v-b01', from: '' }, { vesselId: 'v-b02', from: '' }] })).toBe('v-b02')
    expect(finishedAt({ status: 'finished', finish, events: [] })).toBe(finish.at)
    const older = { status: 'finished' as const, events: [{ id: 'e', kind: 'operation' as const, title: 'Batch finished', detail: '', occurredAt: '2026-01-02T00:00:00.000Z', actor: '' }] }
    expect(finishedAt(older)).toBe('2026-01-02T00:00:00.000Z')
    expect(finishedAt({ ...older, status: 'active' })).toBeUndefined()
  })
})
