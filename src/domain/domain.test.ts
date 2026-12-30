import { describe, expect, it } from 'vitest'
import {
  demoTime,
  initialAnalysisDefinitions,
  initialBatches,
  initialInventoryLots,
  initialInventoryMovements,
  initialLineage,
  initialTreatmentApplications,
  initialTreatmentProducts,
  initialVessels,
  initialWorkOrders,
} from '../storage/sampleData'
import {
  applyTreatment,
  availableWorkOrderActions,
  blendBatches,
  changeBatchVolume,
  changeWorkOrderStatus,
  comparedWines,
  batchLocations,
  editWorkOrder,
  isBatchNumberFormat,
  markVesselClean,
  needsPlan,
  nextBatchNumbers,
  openCleaningOrder,
  nextPartNumbers,
  partsOf,
  placeBatch,
  plannedKindOf,
  planSuits,
  cleaningsBetween,
  fillInOrder,
  proposeRackVolumes,
  proposeSplitVolumes,
  shareRackVolumes,
  tankHistory,
  dosageFromQuantity,
  finishBatch,
  formatVolume,
  getVesselState,
  isWaiting,
  quantityFromDosage,
  rackBatch,
  recordObservation,
  recordReadings,
  splitBatch,
  startBatch,
  vesselSince,
  wineVolume,
  winesIn,
  workOrderStatus,
} from './domain'
import { draftFromValue, formValues, valueFromDraft } from './fields'
import type { Batch, FieldDefinition, PlannedOperation, RackBatchInput, StartBatchInput, Vessel, WorkOrder } from './types'

const emptyCleanVessel = initialVessels.find(
  (vessel) => vessel.name === 'A04',
)!
const emptyDirtyVessel = initialVessels.find(
  (vessel) => vessel.name === 'B03',
)!
const occupiedVessel = initialVessels.find(
  (vessel) => vessel.name === 'A01',
)!

function validInput(overrides: Partial<StartBatchInput> = {}): StartBatchInput {
  return {
    vesselId: emptyCleanVessel.id,
    category: 'White',
    variety: 'Chardonnay',
    batchNumber: '2026-WW-021',
    startingVolumeL: 4_500,
    qualityGrade: 'Estate',
    startingSugarBrix: 22.4,
    startedAt: '2026-10-28T14:00:00.000Z',
    confirmClean: false,
    ...overrides,
  }
}

describe('getVesselState', () => {
  it('derives attention, ready, and cleaning states from live records', () => {
    expect(getVesselState(initialVessels[2], initialBatches)).toBe('attention')
    expect(getVesselState(emptyCleanVessel, initialBatches)).toBe('ready')
    expect(getVesselState(emptyDirtyVessel, initialBatches)).toBe(
      'needs-cleaning',
    )
  })
})

describe('workOrderStatus', () => {
  const now = new Date(2026, 11, 4, 10, 0)
  const scheduled = (day: number, hour: number) =>
    new Date(2026, 11, day, hour, 0).toISOString()

  it('derives due today and overdue from the schedule', () => {
    expect(workOrderStatus({ scheduledAt: scheduled(3, 23), status: 'open' }, now)).toBe('overdue')
    expect(workOrderStatus({ scheduledAt: scheduled(4, 0), status: 'open' }, now)).toBe('due')
    expect(workOrderStatus({ scheduledAt: scheduled(4, 23), status: 'open' }, now)).toBe('due')
    expect(workOrderStatus({ scheduledAt: scheduled(5, 0), status: 'open' }, now)).toBe('open')
  })

  it('keeps blocked, done, and cancelled orders as stored', () => {
    expect(workOrderStatus({ scheduledAt: scheduled(1, 9), status: 'blocked' }, now)).toBe('blocked')
    expect(workOrderStatus({ scheduledAt: scheduled(1, 9), status: 'done' }, now)).toBe('done')
    expect(workOrderStatus({ scheduledAt: scheduled(1, 9), status: 'cancelled' }, now)).toBe('cancelled')
  })
})

describe('startBatch', () => {
  it('rejects occupied vessels and duplicate batch numbers', () => {
    expect(() =>
      startBatch(
        initialVessels,
        initialBatches,
        validInput({ vesselId: occupiedVessel.id }),
        initialAnalysisDefinitions,
      ),
    ).toThrow('This tank is already occupied.')

    expect(() =>
      startBatch(
        initialVessels,
        initialBatches,
        validInput({
          batchNumber: ` ${initialBatches[0].number.toLowerCase()} `,
        }),
        initialAnalysisDefinitions,
      ),
    ).toThrow('is already in use')
  })

  it('enforces vessel capacity and sanitation acknowledgement', () => {
    expect(() =>
      startBatch(
        initialVessels,
        initialBatches,
        validInput({ startingVolumeL: emptyCleanVessel.capacityL + 1 }),
        initialAnalysisDefinitions,
      ),
    ).toThrow('Starting volume cannot exceed 5,000 L.')

    expect(() =>
      startBatch(
        initialVessels,
        initialBatches,
        validInput({ vesselId: emptyDirtyVessel.id }),
        initialAnalysisDefinitions,
      ),
    ).toThrow('Mark the tank as cleaned, or give a reason to start without cleaning.')
  })

  it('starts in an uncleaned tank only with a reason, without recording sanitation', () => {
    const result = startBatch(
      initialVessels,
      initialBatches,
      validInput({ vesselId: emptyDirtyVessel.id, uncleanReason: 'Rinsed; full clean booked' }),
      initialAnalysisDefinitions,
    )
    const vessel = result.vessels.find((item) => item.id === emptyDirtyVessel.id)!
    expect(vessel).toMatchObject({
      batchId: result.batchId,
      cleanliness: emptyDirtyVessel.cleanliness,
      lastSanitizedAt: emptyDirtyVessel.lastSanitizedAt,
    })
    const batch = result.batches.find((item) => item.id === result.batchId)!
    expect(batch.events[0].detail).toContain('Started without cleaning the tank: Rinsed; full clean booked')
    expect(vesselSince(batch)).toBe('2026-10-28T14:00:00.000Z')
  })

  it('starts a batch without a starting sugar, and a blend with it has none either', () => {
    const start = startBatch(initialVessels, initialBatches, validInput({ startingSugarBrix: null }), initialAnalysisDefinitions)
    expect(start.batches.find((item) => item.id === start.batchId)?.startingSugarBrix).toBeNull()
    expect(() =>
      startBatch(initialVessels, initialBatches, validInput({ startingSugarBrix: -1 }), initialAnalysisDefinitions),
    ).toThrow('Enter a valid starting sugar value.')
    const blend = blendBatches(start.vessels, start.batches, initialLineage, {
      targetVesselId: 'v-b04',
      contributions: [
        { batchId: start.batchId, volumeL: 1_000 },
        { batchId: 'batch-gamay', volumeL: 1_000 },
      ],
      newBatchNumber: '2026-BL-002',
      comment: '',
      occurredAt: '2026-10-29T12:00:00.000Z',
    })
    expect(blend.batches.find((item) => item.id === blend.targetBatchId)?.startingSugarBrix).toBeNull()
  })

  it("keeps the designation and the winery's field values a form asked for (#9)", () => {
    const start = (input: Partial<StartBatchInput>) => {
      const result = startBatch(initialVessels, initialBatches, validInput(input), initialAnalysisDefinitions)
      return result.batches.find((item) => item.id === result.batchId)!
    }
    expect(start({ designation: ' Famose Schose ', fields: { grower: 'grower-muller', weight: 820 } })).toMatchObject({
      designation: 'Famose Schose',
      fields: { grower: 'grower-muller', weight: 820 },
    })
    const plain = start({ designation: ' ', fields: {} })
    expect(plain.designation).toBe('New lot')
    expect('fields' in plain).toBe(false)
  })

  it('creates a clean occupied vessel without fabricating temperature', () => {
    const original = structuredClone(initialBatches)
    const result = startBatch(
      initialVessels,
      initialBatches,
      validInput({ batchNumber: ' 2026-WW-021 ' }),
      initialAnalysisDefinitions,
    )
    const batch = result.batches[0]
    const vessel = result.vessels.find(
      (item) => item.id === emptyCleanVessel.id,
    )

    expect(batch).toMatchObject({
      number: '2026-WW-021',
      designation: 'New lot',
      currentVolumeL: 4_500,
      currentTemperatureC: null,
      observations: [],
    })
    expect(batch.events[0]).toMatchObject({
      title: 'Batch started',
      actor: 'Emma Pinnell',
    })
    expect(vessel).toMatchObject({
      batchId: result.batchId,
      cleanliness: 'clean',
    })
    expect(initialBatches).toEqual(original)
  })
})

describe('recordObservation', () => {
  // After the sample batch's last reading, which is at 09:15 that day.
  const observedAt = demoTime('2026-10-28T13:34:00-07:00')

  it('records a timestamped density reading, snapshot, and timeline event', () => {
    const batch = initialBatches[0]
    const definition = initialAnalysisDefinitions.find(
      (item) => item.id === 'density',
    )!
    const updated = recordObservation(
      initialBatches,
      batch.id,
      definition,
      1.04,
      observedAt,
    ).find((item) => item.id === batch.id)!

    expect(
      updated.analyses.find((analysis) => analysis.id === 'density'),
    ).toMatchObject({
      value: 1.04,
      observedAt,
    })
    expect(updated.observations?.[0]).toMatchObject({
      metricId: 'density',
      value: 1.04,
      observedAt,
    })
    expect(updated.observations).toHaveLength(batch.observations.length + 1)
    expect(updated.events[0]).toMatchObject({
      kind: 'analysis',
      title: 'Density recorded',
      occurredAt: observedAt,
      actor: 'Emma Pinnell',
    })
  })

  it('updates temperature without changing analysis cards', () => {
    const batch = initialBatches[0]
    const definition = initialAnalysisDefinitions.find(
      (item) => item.id === 'temperature',
    )!
    const updated = recordObservation(
      initialBatches,
      batch.id,
      definition,
      19.2,
      observedAt,
    ).find((item) => item.id === batch.id)!

    expect(updated.currentTemperatureC).toBe(19.2)
    expect(updated.observations[0]).toMatchObject({
      metricId: 'temperature',
      value: 19.2,
    })
    expect(updated.analyses).toEqual(batch.analyses)
  })

  it('keeps the latest value when a reading taken earlier is entered later (#20)', () => {
    const batch = initialBatches[0]
    const density = initialAnalysisDefinitions.find((item) => item.id === 'density')!
    const temperature = initialAnalysisDefinitions.find((item) => item.id === 'temperature')!
    const earlier = demoTime('2026-10-27T13:34:00-07:00')
    let batches = recordObservation(initialBatches, batch.id, density, 1.012, observedAt)
    batches = recordObservation(batches, batch.id, temperature, 14.1, observedAt)
    batches = recordObservation(batches, batch.id, density, 1.03, earlier)
    batches = recordObservation(batches, batch.id, temperature, 16, earlier)
    const updated = batches.find((item) => item.id === batch.id)!

    expect(updated.analyses.find((analysis) => analysis.id === 'density')).toMatchObject({ value: 1.012, observedAt })
    expect(updated.currentTemperatureC).toBe(14.1)
    expect(updated.observations.slice(0, 4).map((observation) => [observation.value, observation.observedAt])).toEqual([
      [16, earlier],
      [1.03, earlier],
      [14.1, observedAt],
      [1.012, observedAt],
    ])
  })

  it('records several readings taken at one time, with one entry in the timeline (#8)', () => {
    const batch = initialBatches[0]
    const density = initialAnalysisDefinitions.find((item) => item.id === 'density')!
    const ph = initialAnalysisDefinitions.find((item) => item.id === 'ph')!
    const updated = recordReadings(
      initialBatches,
      batch.id,
      [
        { definition: density, value: 1.012 },
        { definition: ph, value: 3.4 },
      ],
      observedAt,
    ).find((item) => item.id === batch.id)!

    expect(updated.observations.slice(0, 2).map((observation) => [observation.metricId, observation.value, observation.observedAt])).toEqual([
      ['ph', 3.4, observedAt],
      ['density', 1.012, observedAt],
    ])
    expect(updated.analyses.find((analysis) => analysis.id === 'ph')).toMatchObject({ value: 3.4, observedAt })
    expect(updated.events).toHaveLength(batch.events.length + 1)
    expect(updated.events[0]).toMatchObject({ title: 'Readings recorded', occurredAt: observedAt })
    expect(updated.events[0].detail).toMatch(/^Density measured at 1\.012 .+\. pH measured at 3\.4 .+\.$/)
  })

  it('puts a comment given with readings after what was measured, as an operation does', () => {
    const batch = initialBatches[0]
    const ph = initialAnalysisDefinitions.find((item) => item.id === 'ph')!
    const entry = (comment?: string) =>
      recordReadings(initialBatches, batch.id, [{ definition: ph, value: 3.3 }], observedAt, comment).find((item) => item.id === batch.id)!.events[0]
    expect(entry('  Sampled from the top ').detail).toMatch(/^pH measured at 3\.3\b.*\. Sampled from the top$/)
    expect(entry(' ').detail).toBe(entry().detail)
  })

  it('rejects observations for a missing batch', () => {
    const definition = initialAnalysisDefinitions[0]
    expect(() =>
      recordObservation(
        initialBatches,
        'missing-batch',
        definition,
        1.04,
        '2026-10-28T13:34:00.000Z',
      ),
    ).toThrow('The selected batch no longer exists.')
  })
})

describe('batch locations', () => {
  const batch = initialBatches.find((item) => item.vesselId)!
  const at = '2026-11-01T08:00:00.000Z'

  it('treats a batch from before locations were kept as being in its vessel since it got there', () => {
    expect(batchLocations({ ...batch, locations: undefined })).toEqual([
      { vesselId: batch.vesselId, from: vesselSince(batch), to: null },
    ])
  })

  it('ends the stay in the old vessel when a batch moves or leaves, and keeps it when it stays', () => {
    const legacy = { ...batch, locations: undefined }
    const moved = { ...legacy, ...placeBatch(legacy, 'v-new', at) }
    expect(moved.locations).toEqual([
      { vesselId: batch.vesselId, from: vesselSince(batch), to: at },
      { vesselId: 'v-new', from: at, to: null },
    ])
    expect(placeBatch(moved, 'v-new', '2026-12-01T00:00:00.000Z').locations).toBe(moved.locations)
    expect(placeBatch(moved, null, '2026-12-01T00:00:00.000Z').locations?.at(-1)).toEqual({ vesselId: 'v-new', from: at, to: '2026-12-01T00:00:00.000Z' })
    expect(placeBatch(null, 'v-x', at)).toEqual({ vesselId: 'v-x', vesselSince: at, locations: [{ vesselId: 'v-x', from: at, to: null }] })
  })
})

describe('batch operations', () => {
  it('racks a batch without changing its identity', () => {
    const batch = initialBatches.find(
      (item) => item.id === 'batch-pinot-alert',
    )!
    const result = rackBatch(initialVessels, initialBatches, {
      batchId: batch.id,
      destinationVesselId: emptyCleanVessel.id,
      lossVolumeL: 100,
      comment: 'Lees removed',
      occurredAt: '2026-10-29T10:00:00.000Z',
      confirmClean: false,
    })
    const updated = result.batches.find((item) => item.id === batch.id)!

    expect(updated.vesselId).toBe(emptyCleanVessel.id)
    expect(updated.currentVolumeL).toBe(4_600)
    expect(vesselSince(updated)).toBe('2026-10-29T10:00:00.000Z')
    expect(updated.startedAt).toBe(batch.startedAt)
    const history = tankHistory('v-a03', result.batches).filter((stay) => stay.batch.id === batch.id)
    expect(history).toEqual([{ batch: updated, from: vesselSince(batch), to: '2026-10-29T10:00:00.000Z' }])
    expect(tankHistory(emptyCleanVessel.id, result.batches)[0]).toMatchObject({ from: '2026-10-29T10:00:00.000Z', to: null })
    expect(
      result.vessels.find((item) => item.id === 'v-a03'),
    ).toMatchObject({
      batchId: undefined,
      cleanliness: 'needs-cleaning',
    })
    expect(
      result.vessels.find((item) => item.id === emptyCleanVessel.id),
    ).toMatchObject({ batchId: batch.id })
  })

  it('requires sanitation acknowledgement for a dirty destination', () => {
    expect(() =>
      rackBatch(initialVessels, initialBatches, {
        batchId: 'batch-pinot-alert',
        destinationVesselId: emptyDirtyVessel.id,
        lossVolumeL: 0,
        comment: '',
        occurredAt: '2026-10-29T10:00:00.000Z',
        confirmClean: false,
      }),
    ).toThrow('Confirm sanitation for B03.')
  })

  it('asks for a rinse before wine goes into a barrel in storage, and records it', () => {
    const stored = { ...emptyDirtyVessel, id: 'v-stored', name: 'B1 1', tankType: 'barrel' as const, capacityL: 5000, cleanliness: 'stored' as const }
    const input = {
      batchId: 'batch-pinot-alert',
      destinationVesselId: stored.id,
      lossVolumeL: 0,
      comment: '',
      occurredAt: '2026-10-29T10:00:00.000Z',
      confirmClean: false,
    }
    expect(() => rackBatch([...initialVessels, stored], initialBatches, input)).toThrow('Confirm B1 1 was drained and rinsed.')
    const result = rackBatch([...initialVessels, stored], initialBatches, { ...input, confirmClean: true })
    expect(result.vessels.find((item) => item.id === stored.id)).toMatchObject({
      cleanliness: 'clean',
      lastSanitizedAt: input.occurredAt,
    })
  })

  it('splits volume into child batches and records lineage', () => {
    const result = splitBatch(
      initialVessels,
      initialBatches,
      initialLineage,
      {
        batchId: 'batch-pinot-alert',
        destinations: [
          {
            vesselId: 'v-a04',
            volumeL: 2_000,
            batchNumber: '2026-PN-006-A',
            designation: 'Upper terrace A',
            confirmClean: false,
          },
          {
            vesselId: 'v-c04',
            volumeL: 1_500,
            batchNumber: '2026-PN-006-B',
            designation: 'Upper terrace B',
            confirmClean: false,
          },
        ],
        comment: 'Separated press fractions',
        occurredAt: '2026-10-29T11:00:00.000Z',
      },
    )

    expect(result.childBatchIds).toHaveLength(2)
    expect(result.lineage).toHaveLength(2)
    expect(
      result.batches.find((item) => item.id === 'batch-pinot-alert'),
    ).toMatchObject({ currentVolumeL: 1_200, status: 'active' })
    expect(
      result.batches.find((item) => item.number === '2026-PN-006-A'),
    ).toMatchObject({
      designation: 'Upper terrace A',
      currentVolumeL: 2_000,
      vesselId: 'v-a04',
    })
  })

  it('splits with a loss and a filtration, recorded on the wine and each new one (#15)', () => {
    const before = initialBatches.find((item) => item.id === 'batch-pinot-alert')!
    const input = {
      batchId: before.id,
      destinations: [{ vesselId: 'v-a04', volumeL: 2_000, batchNumber: '2026-PN-006-A', designation: 'Filtered', confirmClean: false }],
      comment: '',
      occurredAt: '2026-10-29T11:00:00.000Z',
      lossVolumeL: 12,
      filtration: { fields: { grade: 'K150' } },
    }
    expect(() => splitBatch(initialVessels, initialBatches, initialLineage, { ...input, lossVolumeL: before.currentVolumeL })).toThrow(
      'The split and its loss exceed the source batch volume.',
    )
    const result = splitBatch(initialVessels, initialBatches, initialLineage, input)
    const source = result.batches.find((item) => item.id === before.id)
    expect(source).toMatchObject({ currentVolumeL: before.currentVolumeL - 2_012, lossVolumeL: before.lossVolumeL + 12 })
    expect(source?.events[0]).toMatchObject({ fields: { grade: 'K150' } })
    expect(source?.events[0].detail).toContain('; 12 L loss. Filtered.')
    const child = result.batches.find((item) => item.number === '2026-PN-006-A')
    expect(child?.events[0]).toMatchObject({ fields: { grade: 'K150' } })
    expect(child?.events[0].detail).toContain('split from 2026-PN-006. Filtered.')
  })

  it('blends contributions into a new target and preserves source remainder', () => {
    const result = blendBatches(
      initialVessels,
      initialBatches,
      initialLineage,
      {
        targetVesselId: 'v-b04',
        contributions: [
          { batchId: 'batch-gamay', volumeL: 2_000 },
          { batchId: 'batch-cab-franc', volumeL: 2_000 },
        ],
        newBatch: {
          batchNumber: '2026-BL-001',
          category: 'Red',
          variety: 'Red blend',
          designation: 'Cellar blend',
          productionYear: 2026,
          qualityGrade: 'Estate',
        },
        comment: 'Bench trial approved',
        occurredAt: '2026-10-29T12:00:00.000Z',
        confirmTargetClean: false,
      },
    )
    const target = result.batches.find(
      (item) => item.id === result.targetBatchId,
    )!

    expect(target).toMatchObject({
      number: '2026-BL-001',
      variety: 'Red blend',
      designation: 'Cellar blend',
      currentVolumeL: 4_000,
      vesselId: 'v-b04',
    })
    expect(
      result.batches.find((item) => item.id === 'batch-gamay'),
    ).toMatchObject({ currentVolumeL: 680, status: 'active' })
    expect(result.lineage).toHaveLength(2)
    // A new blend has no results until it is measured itself.
    expect(target.analyses.length).toBeGreaterThan(0)
    expect(target.analyses.every((analysis) => analysis.value === null)).toBe(true)
    expect(vesselSince(target)).toBe('2026-10-29T12:00:00.000Z')
    // Each side's activity links the other.
    const gamay = result.batches.find((item) => item.id === 'batch-gamay')!
    expect(target.events[0].mentions?.map((mention) => mention.id)).toEqual(['batch-gamay', 'batch-cab-franc'])
    expect(gamay.events[0].mentions).toEqual([{ kind: 'batch', id: target.id, label: '2026-BL-001' }])
  })

  it('falls back to the last rack for records made before tank dates were stored', () => {
    const legacy = {
      ...initialBatches[0],
      vesselSince: undefined,
      events: [
        { id: 'e1', kind: 'operation' as const, title: 'Batch racked', detail: '', occurredAt: '2026-09-02T08:00:00.000Z', actor: 'A' },
        { id: 'e2', kind: 'operation' as const, title: 'Batch racked', detail: '', occurredAt: '2026-09-20T08:00:00.000Z', actor: 'A' },
      ],
    }
    expect(vesselSince(legacy)).toBe('2026-09-20T08:00:00.000Z')
    expect(vesselSince({ ...legacy, events: [] })).toBe(legacy.startedAt)
  })

  it('changes volume, records processing loss, and finishes the batch', () => {
    const adjusted = changeBatchVolume(initialVessels, initialBatches, {
      batchId: 'batch-gamay',
      newVolumeL: 2_600,
      reason: 'Processing loss',
      comment: 'Post-press measurement',
      occurredAt: '2026-10-29T13:00:00.000Z',
    })
    const adjustedBatch = adjusted.find(
      (item) => item.id === 'batch-gamay',
    )!
    expect(adjustedBatch.currentVolumeL).toBe(2_600)
    expect(adjustedBatch.lossVolumeL).toBe(150)

    const finished = finishBatch(
      initialVessels,
      adjusted,
      'batch-gamay',
      '2026-10-29T14:00:00.000Z',
      'Moved to barrel.',
    )
    expect(
      finished.batches.find((item) => item.id === 'batch-gamay'),
    ).toMatchObject({ status: 'finished', vesselId: null })
    expect(
      finished.vessels.find((item) => item.id === 'v-c01'),
    ).toMatchObject({
      batchId: undefined,
      cleanliness: 'needs-cleaning',
    })
  })

  it('records where a finished batch went, and loses the rest', () => {
    const at = '2026-10-29T14:00:00.000Z'
    const { batches } = finishBatch(initialVessels, initialBatches, 'batch-gamay', at, 'Good year.', {
      outputs: [
        { kind: 'bottles', sizeL: 0.75, count: 3000, volumeL: 99 },
        { kind: 'other', volumeL: 300, description: '  distilled ' },
      ],
      lot: ' L26-GA-003 ',
    })
    const finished = batches.find((item) => item.id === 'batch-gamay')!
    expect(finished.finish).toEqual({
      at,
      vesselId: 'v-c01',
      outputs: [
        { kind: 'bottles', sizeL: 0.75, count: 3000 },
        { kind: 'other', volumeL: 300, description: 'distilled' },
      ],
      lot: 'L26-GA-003',
      lossL: 130,
    })
    expect(finished.events[0].detail).toBe(
      'Batch closed with 2,680 L: 3,000 × 750 mL bottles, 300 L distilled; 130 L lost. Bottling lot L26-GA-003. Good year.',
    )
  })

  it('refuses to package more than the batch holds', () => {
    expect(() =>
      finishBatch(initialVessels, initialBatches, 'batch-gamay', '2026-10-29T14:00:00.000Z', '', {
        outputs: [{ kind: 'bulk', volumeL: 2700 }],
      }),
    ).toThrow("That's 2,700 L, more than the 2,680 L in the batch.")
  })
})

describe('batches not in a tank', () => {
  const at = '2026-10-29T09:00:00.000Z'
  const waiting = (startingVolumeL = 4_500) =>
    startBatch(initialVessels, initialBatches, validInput({ vesselId: null, startingVolumeL }), initialAnalysisDefinitions)

  it('starts a batch outside any tank, with no tank to limit or change', () => {
    const start = waiting(30_000)
    const batch = start.batches.find((item) => item.id === start.batchId)!
    expect(batch).toMatchObject({ vesselId: null, status: 'active', currentVolumeL: 30_000 })
    expect(isWaiting(batch)).toBe(true)
    expect(batch.events[0].detail).toBe('30,000 L started, not in a tank yet.')
    expect(batchLocations(batch)).toEqual([])
    expect(start.vessels).toEqual(initialVessels)
  })

  it('puts a waiting batch in an empty tank', () => {
    const start = waiting()
    const result = rackBatch(start.vessels, start.batches, {
      batchId: start.batchId,
      destinationVesselId: emptyCleanVessel.id,
      lossVolumeL: 50,
      comment: '',
      occurredAt: at,
      confirmClean: false,
    })
    const batch = result.batches.find((item) => item.id === start.batchId)!
    expect(batch).toMatchObject({ vesselId: emptyCleanVessel.id, currentVolumeL: 4_450, lossVolumeL: 50 })
    expect(batch.events[0]).toMatchObject({ title: 'Put in a tank', detail: 'A04; 50 L loss.' })
    expect(batchLocations(batch)).toEqual([{ vesselId: emptyCleanVessel.id, from: at, to: null }])
    expect(result.vessels.find((item) => item.id === emptyCleanVessel.id)?.batchId).toBe(start.batchId)
    expect(result.vessels.filter((item) => item.id !== emptyCleanVessel.id)).toEqual(
      initialVessels.filter((item) => item.id !== emptyCleanVessel.id),
    )
  })

  it("adds a waiting batch to a full tank's batch, or makes a new batch of both", () => {
    const start = waiting(1_000)
    const riesling = start.batches.find((item) => item.vesselId === occupiedVessel.id)!
    const into = blendBatches(start.vessels, start.batches, initialLineage, {
      targetVesselId: occupiedVessel.id,
      targetBatchId: riesling.id,
      contributions: [{ batchId: start.batchId, volumeL: 1_000 }],
      comment: '',
      occurredAt: at,
    })
    expect(into.targetBatchId).toBe(riesling.id)
    expect(into.batches.find((item) => item.id === riesling.id)?.currentVolumeL).toBe(riesling.currentVolumeL + 1_000)
    expect(into.batches.find((item) => item.id === start.batchId)).toMatchObject({ status: 'finished', currentVolumeL: 0, vesselId: null })

    const asNew = blendBatches(start.vessels, start.batches, initialLineage, {
      targetVesselId: occupiedVessel.id,
      combineAsNew: true,
      contributions: [{ batchId: start.batchId, volumeL: 1_000 }],
      newBatch: {
        batchNumber: '2026-RI-020',
        category: 'White',
        variety: 'Riesling',
        designation: 'Estate and bins',
        productionYear: 2026,
        qualityGrade: 'Estate',
      },
      comment: '',
      occurredAt: at,
    })
    const made = asNew.batches.find((item) => item.id === asNew.targetBatchId)!
    expect(made).toMatchObject({ number: '2026-RI-020', currentVolumeL: riesling.currentVolumeL + 1_000, vesselId: occupiedVessel.id })
    expect(made.events[0].detail).toBe(`${formatVolume(riesling.currentVolumeL)} from ${riesling.number}; 1,000 L from 2026-WW-021.`)
    expect(asNew.batches.find((item) => item.id === riesling.id)).toMatchObject({ status: 'finished', vesselId: null })
    expect(asNew.vessels.find((item) => item.id === occupiedVessel.id)?.batchId).toBe(made.id)
    expect(asNew.lineage.slice(0, 2).map((edge) => edge.sourceBatchId)).toEqual([riesling.id, start.batchId])
    expect(() =>
      blendBatches(start.vessels, start.batches, initialLineage, {
        targetVesselId: occupiedVessel.id,
        combineAsNew: true,
        contributions: [{ batchId: riesling.id, volumeL: 100 }],
        newBatchNumber: '2026-RI-021',
        comment: '',
        occurredAt: at,
      }),
    ).toThrow(`${riesling.number} joins the new batch in full.`)
  })

  it('splits a waiting batch into tanks, leaving the rest waiting', () => {
    const start = waiting(6_000)
    const result = splitBatch(start.vessels, start.batches, initialLineage, {
      batchId: start.batchId,
      destinations: [{ vesselId: emptyCleanVessel.id, volumeL: 4_000, batchNumber: '2026-WW-022', designation: '', confirmClean: false }],
      comment: '',
      occurredAt: at,
    })
    expect(result.batches.find((item) => item.id === start.batchId)).toMatchObject({ currentVolumeL: 2_000, status: 'active', vesselId: null })
    expect(result.vessels.find((item) => item.id === emptyCleanVessel.id)?.batchId).toBe(result.childBatchIds[0])
  })

  it('changes a waiting batch’s volume without a tank to limit it, and finishes it', () => {
    const start = waiting()
    const batches = changeBatchVolume(start.vessels, start.batches, {
      batchId: start.batchId,
      newVolumeL: 20_000,
      reason: 'Correction',
      comment: '',
      occurredAt: at,
    })
    expect(batches.find((item) => item.id === start.batchId)?.currentVolumeL).toBe(20_000)
    const finished = finishBatch(start.vessels, batches, start.batchId, at, '')
    expect(finished.batches.find((item) => item.id === start.batchId)).toMatchObject({ status: 'finished', vesselId: null })
    expect(finished.vessels).toEqual(start.vessels)
  })
})

describe('a wine in several tanks (#10)', () => {
  const at = '2026-10-29T10:00:00.000Z'
  const pinot = initialBatches.find((batch) => batch.id === 'batch-pinot-alert')!
  const start = { vessels: initialVessels, batches: initialBatches }
  const rack = (
    state: { vessels: Vessel[]; batches: Batch[] },
    batchId: string,
    destinations: Array<[string, number]>,
    lossVolumeL = 0,
  ) =>
    rackBatch(state.vessels, state.batches, {
      batchId,
      destinationVesselId: destinations[0][0],
      destinations: destinations.map(([vesselId, volumeL]) => ({ vesselId, volumeL, confirmClean: true })),
      lossVolumeL,
      comment: '',
      occurredAt: at,
      confirmClean: true,
    })
  const find = (batches: Batch[], id: string) => batches.find((batch) => batch.id === id)!
  const holder = (vessels: Vessel[], id: string) => vessels.find((vessel) => vessel.id === id)!.batchId

  it('makes the wine a heading with a part in every tank, what stays behind included', () => {
    const result = rack(start, pinot.id, [['v-c04', 2_500], ['v-r1-8', 225]], 25)
    const wine = find(result.batches, pinot.id)
    expect(wine).toMatchObject({ inParts: true, vesselId: null, currentVolumeL: 0, lossVolumeL: pinot.lossVolumeL + 25, status: 'active' })
    expect(result.parts.map((part) => [part.number, part.vesselId, part.currentVolumeL, part.partOf])).toEqual([
      ['2026-PN-006-1', 'v-c04', 2_500, pinot.id],
      ['2026-PN-006-2', 'v-r1-8', 225, pinot.id],
      ['2026-PN-006-3', 'v-a03', 1_950, pinot.id],
    ])
    expect(['v-c04', 'v-r1-8', 'v-a03'].map((id) => holder(result.vessels, id))).toEqual(result.parts.map((part) => part.id))
    expect(wineVolume(wine, result.batches)).toBe(pinot.currentVolumeL - 25)
    expect(isWaiting(wine)).toBe(false)
    expect(() => rack(result, pinot.id, [['v-a04', 100]])).toThrow('2026-PN-006 is in several tanks. Choose one of its parts.')
    expect(() => recordReadings(result.batches, pinot.id, [{ definition: initialAnalysisDefinitions[0], value: 1 }], at)).toThrow(
      'is in several tanks',
    )
    // All of it into one tank is a plain rack; more than there is, none.
    expect(rack(start, pinot.id, [['v-a04', 4_700]]).parts).toEqual([])
    expect(() => rack(start, pinot.id, [['v-a04', 4_000], ['v-b04', 800]])).toThrow('more than the')
  })

  it('compares a wine in several tanks as its parts, and finds the part each tank holds', () => {
    const result = rack(start, pinot.id, [['v-c04', 2_500], ['v-r1-8', 225]])
    const parts = result.parts.map((part) => part.id)
    const riesling = result.batches.find((batch) => batch.vesselId === 'v-a01')!
    expect(comparedWines([find(result.batches, pinot.id), riesling, find(result.batches, parts[0])], result.batches)).toEqual([...parts, riesling.id])
    expect(winesIn(['v-r1-8', 'v-b04', 'v-c04'], result.batches)).toEqual([parts[1], parts[0]])
    // Once none of its parts hold wine, all of them are compared.
    const emptied = result.batches.map((batch) => (batch.partOf === pinot.id ? { ...batch, status: 'finished' as const } : batch))
    expect(comparedWines([find(emptied, pinot.id)], emptied)).toEqual(parts)
  })

  it('numbers a part racked again on from the wine’s highest, noting it on the wine', () => {
    const first = rack(start, pinot.id, [['v-c04', 2_500], ['v-a04', 2_200]])
    const part = first.parts[0]
    const again = rack(first, part.id, [['v-b04', 1_500], ['v-r1-8', 225]])
    expect(again.parts.map((item) => item.number)).toEqual(['2026-PN-006-3', '2026-PN-006-4'])
    expect(find(again.batches, part.id)).toMatchObject({ currentVolumeL: 775, vesselId: 'v-c04', status: 'active' })
    expect(find(again.batches, pinot.id).events[0].title).toBe('Racked into parts')
    expect(find(again.batches, pinot.id).events[0].detail).toMatch(/^2026-PN-006-1 into 2026-PN-006-3 in B04/)

    const emptied = rack(first, part.id, [['v-b04', 2_000], ['v-r1-8', 225]], 275)
    expect(find(emptied.batches, part.id)).toMatchObject({ status: 'finished', vesselId: null, currentVolumeL: 0 })
    expect(emptied.vessels.find((vessel) => vessel.id === 'v-c04')).toMatchObject({ batchId: undefined, cleanliness: 'needs-cleaning' })
  })

  it('leaves a last part as it is, and finishes the wine with it', () => {
    const racked = rack(start, pinot.id, [['v-c04', 2_500], ['v-a04', 2_200]])
    const [first, second] = racked.parts
    const one = finishBatch(racked.vessels, racked.batches, first.id, at, '')
    expect(find(one.batches, pinot.id)).toMatchObject({ inParts: true, status: 'active' })
    expect(find(one.batches, pinot.id).events[0]).toMatchObject({ title: 'Part finished', detail: '2026-PN-006-1 in C04 is finished.' })
    expect(find(one.batches, second.id)).toMatchObject({ status: 'active', vesselId: 'v-a04' })
    expect(holder(one.vessels, 'v-a04')).toBe(second.id)

    const both = finishBatch(one.vessels, one.batches, second.id, at, '')
    expect(find(both.batches, pinot.id).status).toBe('finished')
    expect(find(both.batches, pinot.id).events[0].detail).toContain("That was its last part, so it's finished.")
  })

  it('is whole again when a blend brings all its parts into one tank', () => {
    const racked = rack(start, pinot.id, [['v-c04', 2_500], ['v-a04', 2_200]])
    const blended = blendBatches(racked.vessels, racked.batches, initialLineage, {
      targetVesselId: 'v-b03',
      contributions: racked.parts.map((part) => ({ batchId: part.id, volumeL: part.currentVolumeL })),
      comment: '',
      occurredAt: at,
      confirmTargetClean: true,
    })
    expect(blended.targetBatchId).toBe(pinot.id)
    expect(find(blended.batches, pinot.id)).toMatchObject({ vesselId: 'v-b03', currentVolumeL: 4_700, status: 'active' })
    expect(find(blended.batches, pinot.id).inParts).toBeUndefined()
    expect(holder(blended.vessels, 'v-b03')).toBe(pinot.id)
    expect(racked.parts.map((part) => find(blended.batches, part.id).status)).toEqual(['finished', 'finished'])
    expect(blended.batches.filter((batch) => batch.number === pinot.number)).toHaveLength(1)
  })

  it('is whole again in a part’s tank when its other parts are blended into it', () => {
    const racked = rack(start, pinot.id, [['v-b04', 2_500], ['v-a04', 2_200]])
    const [kept, other] = racked.parts
    const blended = blendBatches(racked.vessels, racked.batches, initialLineage, {
      targetVesselId: 'v-b04',
      targetBatchId: kept.id,
      contributions: [{ batchId: other.id, volumeL: other.currentVolumeL }],
      comment: '',
      occurredAt: at,
    })
    expect(find(blended.batches, pinot.id)).toMatchObject({ vesselId: 'v-b04', currentVolumeL: 4_700 })
    expect(find(blended.batches, kept.id)).toMatchObject({ status: 'finished', vesselId: null })
    expect(find(blended.batches, kept.id).events[0].title).toBe('Back into 2026-PN-006')
    expect(holder(blended.vessels, 'v-b04')).toBe(pinot.id)
  })

  it('makes a new part, not a new wine, from some of its parts', () => {
    const racked = rack(start, pinot.id, [['v-b04', 2_000], ['v-a04', 2_000], ['v-c04', 700]])
    const blended = blendBatches(racked.vessels, racked.batches, initialLineage, {
      targetVesselId: 'v-b03',
      contributions: racked.parts.slice(1).map((part) => ({ batchId: part.id, volumeL: part.currentVolumeL })),
      newBatch: { batchNumber: 'unused', category: 'X', variety: 'X', designation: 'X', productionYear: 2026, qualityGrade: 'X' },
      comment: '',
      occurredAt: at,
      confirmTargetClean: true,
    })
    expect(find(blended.batches, blended.targetBatchId)).toMatchObject({
      number: '2026-PN-006-4',
      partOf: pinot.id,
      designation: pinot.designation,
      currentVolumeL: 2_700,
    })
    expect(find(blended.batches, pinot.id)).toMatchObject({ inParts: true })
    expect(find(blended.batches, pinot.id).events[0].title).toBe('Parts combined')
  })

  it('gives wines split or blended from a part their own identity', () => {
    const racked = rack(start, pinot.id, [['v-b04', 2_500], ['v-a04', 2_200]])
    const [part] = racked.parts
    const split = splitBatch(racked.vessels, racked.batches, initialLineage, {
      batchId: part.id,
      destinations: [{ vesselId: 'v-c04', volumeL: 500, batchNumber: '2026-PN-099', confirmClean: false }],
      comment: '',
      occurredAt: at,
    })
    expect(split.batches.find((batch) => batch.number === '2026-PN-099')!.partOf).toBeUndefined()
    const other = initialBatches.find((batch) => batch.vesselId === 'v-c01')!
    const blended = blendBatches(racked.vessels, racked.batches, initialLineage, {
      targetVesselId: 'v-b03',
      contributions: [
        { batchId: part.id, volumeL: 100 },
        { batchId: other.id, volumeL: 100 },
      ],
      newBatch: { batchNumber: '2026-BL-001', category: 'Red', variety: 'Blend', designation: 'Blend', productionYear: 2026, qualityGrade: pinot.qualityGrade },
      comment: '',
      occurredAt: at,
      confirmTargetClean: true,
    })
    expect(find(blended.batches, blended.targetBatchId).partOf).toBeUndefined()
  })

  it('blends into several tanks as a new wine in parts, the loss on the wine', () => {
    const riesling = initialBatches.find((batch) => batch.vesselId === 'v-a01')!
    const chardonnay = initialBatches.find((batch) => batch.vesselId === 'v-a02')!
    const input = {
      targets: [
        { vesselId: 'v-a04', volumeL: 2_000, confirmClean: false },
        { vesselId: 'v-b04', volumeL: 1_900, confirmClean: false },
      ],
      contributions: [
        { batchId: riesling.id, volumeL: 2_000 },
        { batchId: chardonnay.id, volumeL: 2_000 },
      ],
      lossVolumeL: 100,
      newBatch: { batchNumber: '2026-BL-001', category: 'White', variety: 'Blend', designation: 'House white', productionYear: 2026, qualityGrade: 'Estate' },
      comment: '',
      occurredAt: at,
    }
    const blended = blendBatches(initialVessels, initialBatches, initialLineage, input)
    const wine = find(blended.batches, blended.targetBatchId)
    expect(wine).toMatchObject({ number: '2026-BL-001', inParts: true, vesselId: null, currentVolumeL: 0, initialVolumeL: 3_900, lossVolumeL: 100 })
    const parts = partsOf(wine, blended.batches)
    expect(parts.map((part) => [part.number, part.vesselId, part.currentVolumeL, part.designation])).toEqual([
      ['2026-BL-001-1', 'v-a04', 2_000, 'House white'],
      ['2026-BL-001-2', 'v-b04', 1_900, 'House white'],
    ])
    expect(holder(blended.vessels, 'v-b04')).toBe(parts[1].id)
    expect(find(blended.batches, riesling.id).currentVolumeL).toBe(riesling.currentVolumeL - 2_000)
    expect(blended.lineage.filter((edge) => edge.targetBatchId === wine.id)).toHaveLength(2)
    expect(() =>
      blendBatches(initialVessels, initialBatches, initialLineage, { ...input, lossVolumeL: 0 }),
    ).toThrow('The tanks take 3,900 L, but the blend makes 4,000 L.')
  })

  it('blends a wine’s parts into several tanks as new parts of it', () => {
    const racked = rack(start, pinot.id, [['v-c04', 2_500], ['v-a04', 2_200]])
    const blended = blendBatches(racked.vessels, racked.batches, initialLineage, {
      targets: [
        { vesselId: 'v-b04', volumeL: 2_350, confirmClean: false },
        { vesselId: 'v-b03', volumeL: 2_350, confirmClean: true },
      ],
      contributions: racked.parts.map((part) => ({ batchId: part.id, volumeL: part.currentVolumeL })),
      comment: '',
      occurredAt: at,
    })
    const wine = find(blended.batches, pinot.id)
    expect(blended.targetBatchId).toBe(pinot.id)
    expect(wine).toMatchObject({ inParts: true })
    expect(wine.events[0]).toMatchObject({ title: 'Parts combined', detail: '2026-PN-006-1, 2026-PN-006-2 went into 2026-PN-006-3, 2026-PN-006-4.' })
    expect(partsOf(wine, blended.batches).map((part) => [part.number, part.status])).toEqual([
      ['2026-PN-006-1', 'finished'],
      ['2026-PN-006-2', 'finished'],
      ['2026-PN-006-3', 'active'],
      ['2026-PN-006-4', 'active'],
    ])
    expect(blended.lineage).toHaveLength(initialLineage.length)
  })

  it('takes a blend’s loss off what goes into one tank', () => {
    const riesling = initialBatches.find((batch) => batch.vesselId === 'v-a01')!
    const blended = blendBatches(initialVessels, initialBatches, initialLineage, {
      targetVesselId: 'v-c04',
      contributions: [{ batchId: riesling.id, volumeL: 1_000 }],
      lossVolumeL: 50,
      newBatch: { batchNumber: '2026-RI-099', category: 'White', variety: 'Riesling', designation: 'Filtered', productionYear: 2026, qualityGrade: 'Estate' },
      comment: '',
      occurredAt: at,
    })
    const made = find(blended.batches, blended.targetBatchId)
    expect(made).toMatchObject({ currentVolumeL: 950, initialVolumeL: 950, lossVolumeL: 50 })
    expect(made.events[0].detail).toBe(`${formatVolume(1_000)} from ${riesling.number}; ${formatVolume(50)} lost.`)
  })

  it('notes wine filtered on the way, with the winery’s filtration fields (#16)', () => {
    const filtration = { fields: { 'field-grade': 'K100' } }
    const racked = rackBatch(initialVessels, initialBatches, {
      batchId: pinot.id,
      destinationVesselId: 'v-a04',
      lossVolumeL: 20,
      comment: '',
      occurredAt: at,
      confirmClean: false,
      filtration,
    })
    expect(find(racked.batches, pinot.id).events[0]).toMatchObject({ detail: `A03 to A04; ${formatVolume(20)} loss. Filtered.`, fields: filtration.fields })
    const riesling = initialBatches.find((batch) => batch.vesselId === 'v-a01')!
    const blended = blendBatches(initialVessels, initialBatches, initialLineage, {
      targetVesselId: 'v-c04',
      contributions: [{ batchId: riesling.id, volumeL: 1_000 }],
      newBatch: { batchNumber: '2026-RI-099', category: 'White', variety: 'Riesling', designation: 'Filtered', productionYear: 2026, qualityGrade: 'Estate' },
      comment: '',
      occurredAt: at,
      filtration: { fields: {} },
    })
    const event = find(blended.batches, blended.targetBatchId).events[0]
    expect(event.detail).toBe(`${formatVolume(1_000)} from ${riesling.number}. Filtered.`)
    expect(event.fields).toBeUndefined()
  })
})

describe('treatments', () => {
  it('converts dosage and quantity in both directions', () => {
    const quantity = quantityFromDosage(8_450, 25, 'g/hL', { inventoryUnit: 'kg' })
    expect(quantity).toBeCloseTo(2.1125)
    expect(dosageFromQuantity(8_450, quantity, 'g/hL', { inventoryUnit: 'kg' })).toBeCloseTo(25)
  })

  it('applies a supplier lot, reduces stock, and records traceability', () => {
    const result = applyTreatment(
      initialBatches,
      initialInventoryLots,
      initialTreatmentProducts,
      initialTreatmentApplications,
      initialInventoryMovements,
      {
        batchId: 'batch-riesling',
        productId: 'product-fermaid-o',
        lotId: 'lot-1',
        dosage: 20,
        quantity: 1.69,
        appliedAt: '2026-10-29T15:00:00.000Z',
        comment: 'Late fermentation addition',
      },
    )

    expect(result.applications[0]).toMatchObject({
      batchId: 'batch-riesling',
      lotId: 'lot-1',
      quantity: 1.69,
    })
    expect(result.lots.find((lot) => lot.id === 'lot-1')?.currentQuantity).toBe(
      16.71,
    )
    expect(result.movements[0]).toMatchObject({
      kind: 'application',
      batchId: 'batch-riesling',
      quantity: -1.69,
    })
    expect(
      result.batches.find((batch) => batch.id === 'batch-riesling')?.events[0],
    ).toMatchObject({ kind: 'treatment', title: 'Fermaid O added' })
  })
})

describe('work-order lifecycle', () => {
  const at = '2026-10-30T09:00:00.000Z'
  const order: WorkOrder = { ...initialWorkOrders[0], status: 'open', history: undefined, blockedReason: undefined }

  it('needs a reason before marking work as unable to proceed', () => {
    expect(() => changeWorkOrderStatus(order, 'block', { at, comment: '  ' })).toThrow(
      'Explain why the work cannot proceed.',
    )
    const blocked = changeWorkOrderStatus(order, 'block', { at, comment: 'Pump is broken' })
    expect(blocked).toMatchObject({ status: 'blocked', blockedReason: 'Pump is broken' })
    expect(blocked.history?.at(-1)).toMatchObject({ status: 'blocked', comment: 'Pump is broken', at })
    expect(availableWorkOrderActions(blocked)).toEqual(['done', 'unblock', 'cancel'])

    const reopened = changeWorkOrderStatus(blocked, 'unblock', { at })
    expect(reopened).toMatchObject({ status: 'open', blockedReason: undefined })
    expect(reopened.history).toHaveLength(2)
  })

  it('cancels and reactivates, and refuses moves the status does not allow', () => {
    const cancelled = changeWorkOrderStatus(order, 'cancel', { at, comment: 'Duplicate' })
    expect(cancelled.status).toBe('cancelled')
    expect(availableWorkOrderActions(cancelled)).toEqual(['reactivate'])
    expect(changeWorkOrderStatus(cancelled, 'reactivate', { at }).status).toBe('open')
    expect(() => changeWorkOrderStatus(order, 'reopen', { at })).toThrow("can't be reopened")
  })

  it('records which details changed, and ignores edits that change nothing', () => {
    expect(order.assignee).not.toBe('Sam Ortiz')
    const edited = editWorkOrder(order, { assignee: 'Sam Ortiz', estimatedMinutes: 45 }, at)
    expect(edited).toMatchObject({ assignee: 'Sam Ortiz', assigneeInitials: 'SO', estimatedMinutes: 45 })
    expect(edited.history?.at(-1)).toMatchObject({ status: 'edited', comment: 'Changed assignee, estimated time' })
    expect(editWorkOrder(order, { name: order.name }, at)).toBe(order)
    // 7A: another tank is one change of target; a general job may be for none.
    const moved = editWorkOrder(order, { target: 'B03', batchId: undefined, vesselId: 'v-b03' }, at)
    expect(moved).toMatchObject({ target: 'B03', batchId: undefined, vesselId: 'v-b03' })
    expect(moved.history?.at(-1)?.comment).toBe('Changed target')
    expect(editWorkOrder(order, { target: ' ' }, at).target).toBe('')
  })

  it('records changed links, and treats no links as none', () => {
    const links = [{ id: 'l1', name: 'Procedure', url: 'https://example.com/sop.pdf' }]
    const linked = editWorkOrder(order, { links }, at)
    expect(linked.links).toEqual(links)
    expect(linked.history?.at(-1)?.comment).toBe('Changed links')
    expect(editWorkOrder(order, { links: [] }, at)).toBe(order)
  })

  it('records time worked, and refuses a negative time', () => {
    const worked = editWorkOrder(order, { workedMinutes: 45 }, at)
    expect(worked.workedMinutes).toBe(45)
    expect(worked.history?.at(-1)?.comment).toBe('Changed time worked')
    expect(() => editWorkOrder(order, { workedMinutes: -5 }, at)).toThrow('Time worked must be zero or more minutes.')
  })
})

describe('fillInOrder', () => {
  it('fills each tank in turn until the wine runs out', () => {
    expect(fillInOrder(2_000, Array(12).fill(225))).toEqual([...Array(8).fill(225), 200, 0, 0, 0])
    expect(fillInOrder(9_000, [5_000, 2_500])).toEqual([5_000, 2_500])
  })
})

describe('proposeSplitVolumes', () => {
  it('fills tanks in order up to capacity and leaves the rest in the source', () => {
    expect(proposeSplitVolumes(9_000, [5_000, 2_500])).toEqual([5_000, 2_500])
    expect(proposeSplitVolumes(3_000, [1_000, 1_000, 5_000])).toEqual([1_000, 1_000, 1_000])
  })

  it('shares the wine out when the first tank could take it all', () => {
    expect(proposeSplitVolumes(4_700, [5_000, 2_500])).toEqual([2_350, 2_350])
    expect(proposeSplitVolumes(4_700, [5_000, 1_000])).toEqual([2_350, 1_000])
  })
})

describe('proposeRackVolumes', () => {
  it('fills tanks in order, the last one reached taking exactly what is left', () => {
    expect(proposeRackVolumes(1_000.4, [225, 225, 225, 225, 225])).toEqual([225, 225, 225, 225, 100.4])
    expect(proposeRackVolumes(300, [225, 225, 225])).toEqual([225, 75, 0])
  })

  it('leaves what the tanks cannot hold', () => {
    expect(proposeRackVolumes(1_000, [800])).toEqual([800])
    expect(proposeRackVolumes(-5, [800])).toEqual([0])
  })
})

describe('shareRackVolumes', () => {
  it('fills in order while every tank gets some', () => {
    expect(shareRackVolumes(4_700, [2_500, 2_200])).toEqual([2_500, 2_200])
    expect(shareRackVolumes(1_000, [800])).toEqual([800])
  })

  it('shares the wine out when filling in order would leave a tank with none', () => {
    expect(shareRackVolumes(4_600, [5_000, 7_500])).toEqual([2_300, 2_300])
    expect(shareRackVolumes(4_700, [5_000, 1_000, 5_000])).toEqual([1_850, 1_000, 1_850])
    expect(shareRackVolumes(100.4, [225, 225, 225])).toEqual([34, 33.4, 33])
  })
})

describe('markVesselClean', () => {
  it('records cleaning for an empty tank and refuses an occupied one', () => {
    const cleaned = markVesselClean(initialVessels, emptyDirtyVessel.id, '2026-10-30T07:30:00.000Z')
    expect(cleaned.find((item) => item.id === emptyDirtyVessel.id)).toMatchObject({
      cleanliness: 'clean',
      lastSanitizedAt: '2026-10-30T07:30:00.000Z',
    })
    expect(() => markVesselClean(initialVessels, occupiedVessel.id, '2026-10-30T07:30:00.000Z')).toThrow(
      "A01 holds a batch, so it can't be cleaned now.",
    )
  })
})

describe('openCleaningOrder (Emma 2026-12-29)', () => {
  it("finds a tank's open Cleaning order: its own, or one over several tanks with it ticked", () => {
    const base: WorkOrder = { ...initialWorkOrders[0], type: 'Cleaning', status: 'open', vesselId: undefined, round: undefined }
    const own = { ...base, id: 'own', vesselId: 'v-b03' }
    const rows = { ...base, id: 'rows', round: { kind: 'tanks' as const, vesselIds: ['v-b03', 'v-c03'], batchIds: [], skipped: ['v-c03'] } }
    expect(openCleaningOrder('v-b03', [own])?.id).toBe('own')
    expect(openCleaningOrder('v-b03', [rows])?.id).toBe('rows')
    expect(openCleaningOrder('v-c03', [rows])).toBeUndefined()
    expect(openCleaningOrder('v-b03', [{ ...own, status: 'done' }, { ...own, status: 'cancelled' }, { ...own, type: 'General' }])).toBeUndefined()
  })
})

describe('cleaningsBetween', () => {
  it('records a cleaning only for a tank left clean at a new time', () => {
    const cleaned = markVesselClean(initialVessels, emptyDirtyVessel.id, '2026-10-30T07:30:00.000Z')
    expect(cleaningsBetween(initialVessels, cleaned, 'Avery Stone')).toEqual([
      { id: expect.any(String), vesselId: emptyDirtyVessel.id, at: '2026-10-30T07:30:00.000Z', by: 'Avery Stone' },
    ])
    const emptied = initialVessels.map((item) =>
      item.id === emptyCleanVessel.id ? { ...item, cleanliness: 'needs-cleaning' as const } : item,
    )
    const added = [...initialVessels, { ...emptyCleanVessel, id: 'v-new', lastSanitizedAt: '2026-10-30T07:30:00.000Z' }]
    expect(cleaningsBetween(initialVessels, emptied, 'Avery Stone')).toEqual([])
    expect(cleaningsBetween(initialVessels, added, 'Avery Stone')).toEqual([])
  })
})

describe('batch numbers', () => {
  const now = new Date('2026-05-01T12:00:00Z')
  const numbered = (...numbers: string[]) => numbers.map((number) => ({ ...initialBatches[0], number }))

  it('continues from the highest number this year in the same format', () => {
    const batches = numbered('2026-WW-007', '2026-ww-012', '2025-WW-040', '2026-PN-006')
    expect(nextBatchNumbers(batches, undefined, 1, now)).toEqual(['2026-WW-013'])
  })

  it('fills a custom format and hands out several numbers in a row', () => {
    expect(nextBatchNumbers(numbered('B-260009'), 'B-{YY}{NNNN}', 3, now)).toEqual(['B-260010', 'B-260011', 'B-260012'])
  })

  it('treats the rest of the format as literal text', () => {
    const batches = numbered('Lot (A).07', 'Lot (A)x08')
    expect(nextBatchNumbers(batches, 'Lot (A).{NN}', 1, now)).toEqual(['Lot (A).08'])
  })

  it('needs exactly one running number', () => {
    expect(isBatchNumberFormat('{YYYY}-WW')).toBe(false)
    expect(isBatchNumberFormat('{NN}-{NNN}')).toBe(false)
    expect(isBatchNumberFormat('{YYYY}-{NNN}')).toBe(true)
  })

  it('numbers a wine’s parts on from its highest, skipping numbers in use', () => {
    const wine = { ...initialBatches[0], id: 'wine', number: '2026-WW-007' }
    const part = (number: string, partOf = 'wine') => ({ ...initialBatches[0], id: number, number, partOf })
    expect(nextPartNumbers(wine, [wine], 2)).toEqual(['2026-WW-007-1', '2026-WW-007-2'])
    const batches = [wine, part('2026-WW-007-1'), part('2026-WW-007-10'), part('2026-ww-007-12', 'other')]
    expect(nextPartNumbers(wine, batches, 2)).toEqual(['2026-WW-007-11', '2026-WW-007-13'])
    // Running numbers carry on past parts.
    expect(nextBatchNumbers(batches, undefined, 1, now)).toEqual(['2026-WW-008'])
  })
})

describe('field values (#9)', () => {
  const field = (input: Partial<FieldDefinition>): FieldDefinition => ({ id: 'f', target: 'batch', label: 'Field', type: 'text', active: true, ...input })

  it('reads each kind of input as its value, leaving empty ones out', () => {
    expect(valueFromDraft(field({ type: 'text' }), '  Famose Schose ')).toBe('Famose Schose')
    expect(valueFromDraft(field({ type: 'text' }), '  ')).toBeUndefined()
    expect(valueFromDraft(field({ type: 'number' }), '820.5')).toBe(820.5)
    expect(valueFromDraft(field({ type: 'number' }), '8,20')).toBeNull()
    expect(valueFromDraft(field({ type: 'yes-no' }), 'no')).toBe(false)
    expect(valueFromDraft(field({ type: 'choice', multiple: true }), [])).toBeUndefined()
    expect(valueFromDraft(field({ type: 'choice', multiple: true }), 'a')).toEqual(['a'])
  })

  it('shows a value in its input as saved, even after a choice comes to allow several', () => {
    expect(draftFromValue(field({ type: 'yes-no' }), false)).toBe('no')
    expect(draftFromValue(field({ type: 'number' }), 820)).toBe('820')
    expect(draftFromValue(field({ type: 'choice', multiple: true }), 'a')).toEqual(['a'])
    expect(draftFromValue(field({ type: 'choice', multiple: true }), undefined)).toEqual([])
  })

  it('names the required fields left empty, and the first number that is not one', () => {
    const rows = [
      { field: field({ id: 'grower', label: 'Grower', type: 'choice' }), required: true },
      { field: field({ id: 'weight', label: 'Weight', type: 'number' }), required: false },
      { field: field({ id: 'notes', label: 'Notes' }), required: true },
    ]
    expect(formValues(rows, { grower: 'g1', weight: '12', notes: 'ok' })).toEqual({
      values: { grower: 'g1', weight: 12, notes: 'ok' },
      missing: [],
      invalid: undefined,
    })
    expect(formValues(rows, { weight: 'x' })).toEqual({ values: {}, missing: ['Grower', 'Notes'], invalid: 'Weight' })
  })
})

describe('Filtration orders (#15)', () => {
  const input: RackBatchInput = {
    batchId: 'batch',
    destinationVesselId: 'tank',
    lossVolumeL: 0,
    comment: '',
    occurredAt: '2026-10-30T09:00:00.000Z',
    confirmClean: false,
  }
  const rack: PlannedOperation = { kind: 'rack', input }
  const filtered: PlannedOperation = { kind: 'rack', input: { ...input, filtration: { fields: {} } } }

  it('plan a rack, which must have Filtered ticked; a racking may be filtered or not', () => {
    expect(plannedKindOf('Filtration')).toBe('rack')
    expect(needsPlan('Filtration')).toBe(true)
    expect(planSuits('Filtration', filtered)).toBe(true)
    expect(planSuits('Filtration', rack)).toBe(false)
    expect(planSuits('Racking', filtered)).toBe(true)
    expect(planSuits('Racking', rack)).toBe(true)
    expect(planSuits('General', filtered)).toBe(false)
  })
})
