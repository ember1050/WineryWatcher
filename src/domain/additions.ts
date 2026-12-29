import { applyTreatment, currentActor } from './domain'
import { quantityFromDosage } from './dosage'
import { formatNumber } from './format'
import { lotName } from './inventory'
import { strings } from '../strings'
import type { AdditionLine, Batch, DosageUnit, InventoryLot, InventoryMovement, TreatmentApplication, TreatmentProduct, WorkOrder } from './types'

const a = strings.workOrders.additions

/** A product every wine on an order gets, from a lot, at a dose. */
export interface AdditionPlan {
  productId: string
  lotId: string
  dosage: number
  dosageUnit: DosageUnit
}

/**
 * How much of a product a volume of wine takes at a dose, in the lot's unit, to the gram or
 * millilitre; undefined when the unit doesn't suit the dose.
 */
export function additionQuantity(volumeL: number, dose: Pick<AdditionPlan, 'dosage' | 'dosageUnit'>, product: TreatmentProduct, unit: InventoryLot['unit']) {
  try {
    return Math.round(quantityFromDosage(volumeL, dose.dosage, dose.dosageUnit, { ...product, inventoryUnit: unit }) * 1000) / 1000
  } catch {
    return undefined
  }
}

/** The additions neither done nor left out, which keep an order from being marked done. */
export const additionsLeft = (order: Pick<WorkOrder, 'additions'>) => (order.additions ?? []).filter((line) => !line.done && !line.skipped)

interface Records {
  batches: Batch[]
  lots: InventoryLot[]
  products: TreatmentProduct[]
  applications: TreatmentApplication[]
  movements: InventoryMovement[]
}

/**
 * Adds one line's product to its wine at once (Emma 2026-12-28): the planned amount, from the planned
 * lot or another of the same product the worker chose, recorded on the wine and taken from the lot.
 */
export function bookAddition(input: Records & { line: AdditionLine; lotId?: string; at: string; code: string }) {
  const { line } = input
  if (line.done) throw new Error(a.alreadyDone)
  const lot = input.lots.find((item) => item.id === (input.lotId ?? line.lotId))
  if (!lot || lot.productId !== line.productId) throw new Error(a.lotMissing)
  const booked = applyTreatment(input.batches, input.lots, input.products, input.applications, input.movements, {
    batchId: line.batchId,
    lotId: lot.id,
    productId: line.productId,
    dosage: line.dosage,
    dosageUnit: line.dosageUnit,
    quantity: line.quantity,
    appliedAt: input.at,
    comment: input.code,
  })
  const application = booked.applications[0]
  return { ...booked, line: { ...line, lotId: lot.id, done: { at: input.at, actor: application.actor, applicationId: application.id } } }
}

/**
 * Takes back a line ticked done (Emma 2026-12-28): its treatment is marked taken back and no longer
 * counts on the wine, the amount goes back to its lot, and the wine's history and the lot's movements
 * say so.
 */
export function takeBackAddition(input: Omit<Records, 'products'> & { line: AdditionLine; at: string; code: string }) {
  const { line } = input
  if (!line.done) throw new Error(a.notDone)
  const applicationId = line.done.applicationId
  const application = input.applications.find((item) => item.id === applicationId && !item.takenBack)
  const lot = input.lots.find((item) => item.id === (application?.lotId ?? line.lotId))
  const undone = { ...line, done: undefined }
  // A treatment no longer on record, or already taken back, has nothing to give back.
  if (!application || !lot) return { batches: input.batches, lots: input.lots, applications: input.applications, movements: input.movements, line: undone }
  const actor = currentActor()
  return {
    // Marked rather than deleted, so a cellar worker's take-back saves too: only owners delete records.
    applications: input.applications.map((item) => (item.id === applicationId ? { ...item, takenBack: { at: input.at, actor } } : item)),
    lots: input.lots.map((item) =>
      item.id === lot.id ? { ...item, currentQuantity: Number((item.currentQuantity + application.quantity).toFixed(4)) } : item,
    ),
    movements: [
      {
        id: crypto.randomUUID(),
        lotId: lot.id,
        kind: 'adjustment' as const,
        quantity: application.quantity,
        occurredAt: input.at,
        actor,
        batchId: line.batchId,
        comment: a.takenBackMovement(input.code),
      },
      ...input.movements,
    ],
    batches: input.batches.map((batch) =>
      batch.id === line.batchId
        ? {
            ...batch,
            updatedAt: input.at,
            events: [
              {
                id: crypto.randomUUID(),
                kind: 'treatment' as const,
                title: a.takenBack(lot.product),
                detail: a.takenBackDetail(`${formatNumber(application.quantity)} ${application.unit}`, lotName(lot), input.code),
                occurredAt: input.at,
                actor,
                mentions: [{ kind: 'lot' as const, id: lot.id, label: lotName(lot) }],
              },
              ...batch.events,
            ],
          }
        : batch,
    ),
    line: undone,
  }
}
