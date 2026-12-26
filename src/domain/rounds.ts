import { strings } from '../strings'
import { keptReading, readingUnit, type DensityWords } from './density'
import { applyTreatment, isWorkable, recordReadings } from './domain'
import { doseText, measuresIngredient, quantityFromDosage } from './dosage'
import { advanceFermentationPlan } from './fermentation'
import type {
  AnalysisDefinition,
  Batch,
  FieldDefinition,
  FieldValue,
  FermentationPlan,
  InventoryLot,
  InventoryMovement,
  TreatmentApplication,
  TreatmentProduct,
  Vessel,
  WorkOrder,
  WorkOrderRound,
  WorkOrderType,
} from './types'

const r = strings.workOrders.round

export type AnalysisRound = Extract<WorkOrderRound, { kind: 'analysis' }>
export type TreatmentRound = Extract<WorkOrderRound, { kind: 'treatment' }>
export type TanksRound = Extract<WorkOrderRound, { kind: 'tanks' }>

/** The work a template can do for several tanks at once (#15); analyses and treatments make their own tables, and moves need a plan each. */
export const forSeveralTanks = (type: WorkOrderType) => type === 'General' || type === 'Cleaning'

/** A tanks round's rows in its order (#15): each tank, the wine in it now, and whether it's ticked. */
export function roundTanks(round: TanksRound, vessels: Vessel[], batches: Batch[]) {
  return round.vesselIds.map((vesselId) => {
    const vessel = vessels.find((item) => item.id === vesselId)
    return { vesselId, vessel, batch: batches.find((item) => item.id === vessel?.batchId), included: !round.skipped?.includes(vesselId) }
  })
}

/** A round's wines in its order, each with its tank, and whether it can still be booked (in progress, not in parts). */
export function roundWines(round: WorkOrderRound, batches: Batch[], vessels: Vessel[]) {
  return round.batchIds.map((batchId) => {
    const batch = batches.find((item) => item.id === batchId)
    return {
      batchId,
      batch,
      vessel: vessels.find((item) => item.id === batch?.vesselId),
      bookable: batch !== undefined && isWorkable(batch),
    }
  })
}

/** How much of the product a wine takes at the round's dose, in the lot's unit, to the gram or millilitre. */
export function roundQuantity(round: TreatmentRound, batch: Pick<Batch, 'currentVolumeL'>, product: TreatmentProduct, unit: InventoryLot['unit']) {
  return Math.round(quantityFromDosage(batch.currentVolumeL, round.dosage, round.dosageUnit, { ...product, inventoryUnit: unit }) * 1000) / 1000
}

/** A wine's amount as a table shows it: none when the lot's unit doesn't suit the round's dose. */
export function roundAmount(round: TreatmentRound, batch: Pick<Batch, 'currentVolumeL'>, product: TreatmentProduct, unit: InventoryLot['unit']) {
  try {
    return roundQuantity(round, batch, product, unit)
  } catch {
    return undefined
  }
}

/** What a treatment round adds: Fermaid O at 25 g/hL, or at 30 mg/L SO2 for an ingredient. */
export const roundDose = (round: TreatmentRound, product: TreatmentProduct) =>
  r.dose(product.name, doseText(round.dosage, round.dosageUnit, measuresIngredient(product) ? product.ingredient : null))

/** A measurement's column heading, with its unit. */
export function measurementHeading(definition: AnalysisDefinition) {
  const unit = readingUnit(definition)
  return unit ? `${definition.name} (${unit})` : definition.name
}

/**
 * The reading set's own fields a round asks for each wine (#15), in its order: those still on, or
 * with a value typed; a field deleted since is left out.
 */
export function roundFieldRows(round: AnalysisRound, fields: FieldDefinition[]) {
  return (round.fieldItems ?? []).flatMap((item) => {
    const field = fields.find((entry) => entry.id === item.fieldId && entry.target === 'reading')
    const typed = Object.values(round.fieldValues ?? {}).some((values) => values[item.fieldId] !== undefined)
    return field && (field.active || typed) ? [{ field, required: item.required && field.active }] : []
  })
}

export interface ReadingRoundBooking {
  round: AnalysisRound
  /** The winery's fields, for the reading set's own. */
  fields?: FieldDefinition[]
  batches: Batch[]
  definitions: AnalysisDefinition[]
  plans: FermentationPlan[]
  vessels: Vessel[]
  products: TreatmentProduct[]
  lots: InventoryLot[]
  workOrders: WorkOrder[]
  observedAt: string
  actor: string
  densityWords?: DensityWords
}

/**
 * Records each wine's readings as typed, as at one time. Wines left empty,
 * finished since, or now in parts are left out. A density moves a wine's
 * fermentation plan on, as a single reading does.
 */
export function bookReadingRound(input: ReadingRoundBooking) {
  const { round } = input
  if (round.bookedAt) throw new Error(r.booked)
  let batches = input.batches
  let plans = input.plans
  const createdOrders: WorkOrder[] = []
  const fieldRows = roundFieldRows(round, input.fields ?? [])
  let booked = 0
  for (const batchId of round.batchIds) {
    const batch = batches.find((item) => item.id === batchId)
    if (!batch || !isWorkable(batch)) continue
    const readings = round.metricIds.flatMap((metricId) => {
      const typed = round.values?.[batchId]?.[metricId]?.trim()
      const definition = input.definitions.find((item) => item.id === metricId)
      if (!typed || !definition) return []
      const entered = Number(typed)
      if (!Number.isFinite(entered)) throw new Error(r.notANumber(definition.name, batch.number))
      return [{ definition, value: keptReading(definition, entered) }]
    })
    if (readings.length === 0) continue
    // The set's own fields go on the same timeline entry, as with one wine's readings; a wine booked needs the required ones.
    const given: Record<string, FieldValue> = {}
    const missing: string[] = []
    for (const { field, required } of fieldRows) {
      const value = round.fieldValues?.[batchId]?.[field.id]
      if (value !== undefined) given[field.id] = value
      else if (required) missing.push(field.label)
    }
    if (missing.length > 0) throw new Error(r.fieldsMissing(missing.join(', '), batch.number))
    batches = recordReadings(batches, batchId, readings, input.observedAt, Object.keys(given).length > 0 ? given : undefined)
    booked += 1
    const density = readings.find((reading) => reading.definition.id === 'density')
    const plan = plans.find((item) => item.batchId === batchId && item.status === 'active')
    const recorded = batches.find((item) => item.id === batchId)
    if (!plan || !density || !recorded) continue
    const result = advanceFermentationPlan({
      plan,
      batch: recorded,
      vessel: input.vessels.find((vessel) => vessel.id === recorded.vesselId),
      reading: { value: density.value, observedAt: input.observedAt },
      products: input.products,
      lots: input.lots,
      workOrders: [...createdOrders, ...input.workOrders],
      actor: input.actor,
      densityWords: input.densityWords,
    })
    batches = batches.map((item) => (item.id === batchId ? result.batch : item))
    plans = plans.map((item) => (item.id === plan.id ? result.plan : item))
    createdOrders.push(...result.createdOrders)
  }
  if (booked === 0) throw new Error(r.nothingTyped)
  return { batches, plans, createdOrders, booked }
}

export interface TreatmentRoundBooking {
  round: TreatmentRound
  batches: Batch[]
  lots: InventoryLot[]
  products: TreatmentProduct[]
  applications: TreatmentApplication[]
  movements: InventoryMovement[]
  lotId: string
  appliedAt: string
  comment: string
}

/**
 * Gives each ticked wine the round's dose from one lot, as at one time, the
 * amount worked out from its volume. Wines finished since or now in parts are
 * left out. Nothing is recorded unless every wine's treatment can be.
 */
export function bookTreatmentRound(input: TreatmentRoundBooking) {
  const { round } = input
  if (round.bookedAt) throw new Error(r.booked)
  const product = input.products.find((item) => item.id === round.productId)
  if (!product) throw new Error(r.productMissing)
  const lot = input.lots.find((item) => item.id === input.lotId && item.productId === product.id)
  if (!lot) throw new Error(r.lotRequired)
  let state = { batches: input.batches, lots: input.lots, applications: input.applications, movements: input.movements }
  let booked = 0
  for (const batchId of round.batchIds) {
    const batch = state.batches.find((item) => item.id === batchId)
    if (round.skipped?.includes(batchId) || !batch || !isWorkable(batch)) continue
    try {
      state = applyTreatment(state.batches, state.lots, input.products, state.applications, state.movements, {
        batchId,
        lotId: lot.id,
        productId: product.id,
        dosage: round.dosage,
        dosageUnit: round.dosageUnit,
        quantity: roundQuantity(round, batch, product, lot.unit),
        appliedAt: input.appliedAt,
        comment: input.comment,
      })
    } catch (error) {
      throw new Error(r.failed(batch.number, error instanceof Error ? error.message : String(error)))
    }
    booked += 1
  }
  if (booked === 0) throw new Error(r.nothingTicked)
  return { ...state, booked }
}
