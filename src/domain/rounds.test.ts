import { describe, expect, it } from 'vitest'
import { sampleWineryState } from '../storage/wineryData'
import { fieldInUse } from './fields'
import { openOrdersFor } from './removal'
import { bookReadingRound, bookTreatmentRound, roundQuantity, type AnalysisRound, type ReadingRoundBooking, type TanksRound, type TreatmentRound } from './rounds'
import type { Batch, FieldDefinition, WorkOrder } from './types'
import { stillToDoOf } from './workOrderFields'

const state = sampleWineryState()
// After every demo reading and plan start, which the demo puts near today.
const at = '2027-06-01T08:00:00.000Z'
const book = (round: AnalysisRound, changes: Partial<ReadingRoundBooking> = {}) =>
  bookReadingRound({
    round,
    batches: state.batches,
    definitions: state.analysisDefinitions,
    plans: state.fermentationPlans,
    vessels: state.vessels,
    products: state.treatmentProducts,
    lots: state.inventoryLots,
    workOrders: state.workOrders,
    observedAt: at,
    actor: 'Tester',
    ...changes,
  })
/** The reading the round recorded, at its time. */
const latest = (batches: Batch[], batchId: string, metricId: string) =>
  batches.find((batch) => batch.id === batchId)?.observations.find((item) => item.metricId === metricId && item.observedAt === at)
const sameBatch = (batches: Batch[], batchId: string) =>
  batches.find((batch) => batch.id === batchId) === state.batches.find((batch) => batch.id === batchId)

describe('analysis rounds', () => {
  it('records each filled row as at one time, leaving out empty and finished wines', () => {
    const result = book({
      kind: 'analysis',
      batchIds: ['batch-gamay', 'batch-cab-franc', 'batch-finished', 'batch-riesling'],
      metricIds: ['density', 'temperature'],
      values: {
        'batch-gamay': { density: '1.050', temperature: '24.5' },
        'batch-cab-franc': { density: ' ' },
        'batch-finished': { density: '0.995' },
        'batch-riesling': { temperature: '16' },
      },
    })
    expect(result.booked).toBe(2)
    expect(latest(result.batches, 'batch-gamay', 'density')).toMatchObject({ value: 1.05, observedAt: at })
    expect(latest(result.batches, 'batch-gamay', 'temperature')?.value).toBe(24.5)
    expect(latest(result.batches, 'batch-riesling', 'temperature')).toMatchObject({ value: 16, observedAt: at })
    expect(sameBatch(result.batches, 'batch-cab-franc') && sameBatch(result.batches, 'batch-finished')).toBe(true)
  })

  it("reads a density typed in the winery's unit", () => {
    const definitions = state.analysisDefinitions.map((item) => (item.id === 'density' ? { ...item, unit: '°Oe' } : item))
    const result = book({ kind: 'analysis', batchIds: ['batch-gamay'], metricIds: ['density'], values: { 'batch-gamay': { density: '50' } } }, { definitions })
    expect(latest(result.batches, 'batch-gamay', 'density')?.value).toBeCloseTo(1.05, 6)
  })

  it("moves a wine's fermentation plan on, as a single density reading does", () => {
    const result = book({ kind: 'analysis', batchIds: ['batch-pinot-alert'], metricIds: ['density'], values: { 'batch-pinot-alert': { density: '1.015' } } })
    const stage = result.plans.find((plan) => plan.batchId === 'batch-pinot-alert')?.stages.find((item) => item.startsAtDensity === 1.02)
    expect(stage?.reachedAt).toBe(at)
  })

  it("books the reading set's own fields with each wine's readings, and asks for the required ones (#15)", () => {
    const fields: FieldDefinition[] = [
      { id: 'sample', target: 'reading', label: 'Sample from', type: 'choice', source: 'list:sample', active: true },
      { id: 'note', target: 'reading', label: 'Note', type: 'text', active: true },
    ]
    const round: AnalysisRound = {
      kind: 'analysis',
      batchIds: ['batch-gamay', 'batch-riesling', 'batch-cab-franc'],
      metricIds: ['density'],
      fieldItems: [
        { fieldId: 'sample', required: true },
        { fieldId: 'note', required: false },
      ],
      values: { 'batch-gamay': { density: '1.050' }, 'batch-riesling': { density: '1.020' } },
      fieldValues: { 'batch-gamay': { sample: 'top', note: 'Cloudy' }, 'batch-riesling': { sample: 'bottom' }, 'batch-cab-franc': { sample: 'top' } },
    }
    const entry = (batches: Batch[], batchId: string) => batches.find((batch) => batch.id === batchId)?.events.find((event) => event.occurredAt === at)
    const result = book(round, { fields })
    expect(entry(result.batches, 'batch-gamay')?.fields).toEqual({ sample: 'top', note: 'Cloudy' })
    expect(entry(result.batches, 'batch-riesling')?.fields).toEqual({ sample: 'bottom' })
    // Fields alone, with no reading, book nothing.
    expect(sameBatch(result.batches, 'batch-cab-franc')).toBe(true)
    expect(() => book({ ...round, fieldValues: { 'batch-gamay': { note: 'Cloudy' } } }, { fields })).toThrow('Fill in Sample from for 2026-GA-003 first.')
  })

  it('refuses a reading that is not a number, or a round with nothing typed', () => {
    const round: AnalysisRound = { kind: 'analysis', batchIds: ['batch-gamay'], metricIds: ['density'], values: { 'batch-gamay': { density: '1.0x' } } }
    expect(() => book(round)).toThrow("Density for 2026-GA-003 isn't a number.")
    expect(() => book({ ...round, values: {} })).toThrow('Type at least one reading first.')
    expect(() => book({ ...round, values: { 'batch-gamay': { density: '1.05' } }, bookedAt: at })).toThrow('This round is booked already.')
  })
})

describe('orders over several tanks (#15)', () => {
  const fields: FieldDefinition[] = [
    { id: 'rinse', target: 'work-order', label: 'Rinse', type: 'step', active: true },
    { id: 'sanitizer', target: 'work-order', label: 'Sanitizer', type: 'text', active: true },
    { id: 'note', target: 'work-order', label: 'Note', type: 'text', active: true },
  ]
  const items = [
    { fieldId: 'rinse', required: true },
    { fieldId: 'sanitizer', required: true },
    { fieldId: 'note', required: false },
  ]
  const vessels = [
    { id: 'a', name: 'A01' },
    { id: 'b', name: 'B01' },
    { id: 'c', name: 'C01' },
  ]
  const round: TanksRound = {
    kind: 'tanks',
    vesselIds: ['a', 'b', 'c'],
    batchIds: [],
    skipped: ['c'],
    values: { a: { rinse: true, sanitizer: 'Ozone' }, b: { rinse: true } },
  }

  it('is done once every tank ticked has its required fields, naming what each still lacks', () => {
    expect(stillToDoOf({ items, round }, { fields }, vessels)).toEqual(['B01 (Sanitizer)'])
    const filled = { ...round, values: { ...round.values, b: { rinse: true, sanitizer: 'Ozone' } } }
    expect(stillToDoOf({ items, round: filled }, { fields }, vessels)).toEqual([])
    expect(stillToDoOf({ items, round: { ...round, skipped: ['a', 'b', 'c'] } }, { fields }, vessels)).toEqual(['at least one tank ticked'])
  })

  it('is open work on each of its tanks, and what is typed counts as the field in use', () => {
    const order: WorkOrder = { id: 'o', code: 'WO-1', type: 'Cleaning', name: 'Clean', target: '3 tanks', assignee: 'A', assigneeInitials: 'A', scheduledAt: at, status: 'open', items, round }
    expect(openOrdersFor('b', [order])).toEqual([order])
    expect(openOrdersFor('b', [{ ...order, status: 'done' }])).toEqual([])
    expect(openOrdersFor('z', [order])).toEqual([])
    expect(fieldInUse('sanitizer', [], [order])).toBe(true)
  })
})

describe('treatment rounds', () => {
  const round: TreatmentRound = {
    kind: 'treatment',
    batchIds: ['batch-gamay', 'batch-cab-franc', 'batch-riesling'],
    productId: 'product-fermaid-o',
    dosage: 25,
    dosageUnit: 'g/hL',
    skipped: ['batch-riesling'],
  }
  const treat = (next: TreatmentRound, lotId = 'lot-1') =>
    bookTreatmentRound({
      round: next,
      batches: state.batches,
      lots: state.inventoryLots,
      products: state.treatmentProducts,
      applications: state.treatmentApplications,
      movements: state.inventoryMovements,
      lotId,
      appliedAt: at,
      comment: '',
    })

  it("gives each ticked wine the dose for its volume from one lot, leaving out those unticked", () => {
    const result = treat(round)
    const added = result.applications.slice(0, result.applications.length - state.treatmentApplications.length)
    // 2,680 L and 2,740 L at 25 g/hL.
    expect(added.map((item) => [item.batchId, item.quantity]).sort()).toEqual([
      ['batch-cab-franc', 0.685],
      ['batch-gamay', 0.67],
    ])
    expect(result.lots.find((lot) => lot.id === 'lot-1')?.currentQuantity).toBeCloseTo(18.4 - 1.355, 6)
    expect(sameBatch(result.batches, 'batch-riesling')).toBe(true)
    expect(roundQuantity(round, { currentVolumeL: 1000 }, state.treatmentProducts[0], 'kg')).toBe(0.25)
  })

  it('records nothing when one wine can’t be treated, saying which', () => {
    // 8,450 L and 9,100 L at 30 g/hL need 5.3 kg; the Go-Ferm lot holds 3.2.
    const short: TreatmentRound = { ...round, batchIds: ['batch-riesling', 'batch-sauvignon'], productId: 'product-go-ferm', dosage: 30, skipped: [] }
    expect(() => treat(short, 'lot-2')).toThrow(/^2026-SB-008: /)
    expect(() => treat({ ...round, skipped: round.batchIds })).toThrow('Tick at least one wine to treat.')
    expect(() => treat(round, 'lot-2')).toThrow('Choose the lot the product comes from.')
  })
})
