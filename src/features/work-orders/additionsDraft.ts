import { additionQuantity } from '../../domain/additions'
import { dosageFromQuantity } from '../../domain/dosage'
import { isLotUsable } from '../../domain/inventory'
import type { AdditionLine, Batch, DosageUnit, InventoryLot, PlannedOperation, TreatmentProduct } from '../../domain/types'
import { strings } from '../../strings'

const a = strings.workOrders.additions

/** A product every wine on a new order gets: from a lot, at a dose, as typed. */
export interface DraftProduct {
  key: string
  productId: string
  lotId: string
  dosage: string
  dosageUnit: DosageUnit
}

/** What a new order adds: its products, and for each wine's addition another lot or amount, by `wine:product` key. */
export interface AdditionsDraft {
  products: DraftProduct[]
  changes: Record<string, { lotId?: string; amount?: string }>
}

export interface Catalog {
  products: TreatmentProduct[]
  lots: InventoryLot[]
}

/** A product's lots with stock, oldest received first, and the one chosen though it's run out. */
export const lotsOf = (lots: InventoryLot[], productId: string, chosen?: string) =>
  lots
    .filter((lot) => lot.productId === productId && (isLotUsable(lot) || lot.id === chosen))
    .sort((left, right) => left.receivedAt.localeCompare(right.receivedAt))

/** A product added with its first lot and its usual dose. */
export function newDraftProduct(product: TreatmentProduct, lots: InventoryLot[]): DraftProduct {
  return {
    key: crypto.randomUUID(),
    productId: product.id,
    lotId: lotsOf(lots, product.id)[0]?.id ?? '',
    dosage: String(product.standardDosage),
    dosageUnit: product.dosageUnit,
  }
}

/** A new order's additions: none yet, or what a wine's Treatment dialog planned, its amount as planned. */
export function draftFromPlan(plan: PlannedOperation | undefined, catalog: Catalog): AdditionsDraft {
  if (plan?.kind !== 'treatment') return { products: [], changes: {} }
  const { input } = plan
  const lot = catalog.lots.find((item) => item.id === input.lotId)
  const productId = input.productId ?? lot?.productId ?? ''
  const product = catalog.products.find((item) => item.id === productId)
  const key = crypto.randomUUID()
  return {
    products: [{ key, productId, lotId: input.lotId, dosage: String(input.dosage), dosageUnit: input.dosageUnit ?? product?.dosageUnit ?? 'g/hL' }],
    changes: { [`${input.batchId}:${key}`]: { amount: String(input.quantity) } },
  }
}

/** Each wine's addition of each product, with its lot and amount: as changed, or worked out from its volume. */
export function draftLines(wines: Batch[], draft: AdditionsDraft, catalog: Catalog) {
  return wines.flatMap((wine) =>
    draft.products.map((row) => {
      const key = `${wine.id}:${row.key}`
      const product = catalog.products.find((item) => item.id === row.productId)
      const lotId = draft.changes[key]?.lotId ?? row.lotId
      const lot = catalog.lots.find((item) => item.id === lotId)
      const dosage = Number(row.dosage)
      const worked = product && lot && dosage > 0 ? additionQuantity(wine.currentVolumeL, { dosage, dosageUnit: row.dosageUnit }, product, lot.unit) : undefined
      const amount = draft.changes[key]?.amount ?? (worked === undefined ? '' : String(worked))
      return { key, wine, row, product, lot, worked, amount }
    }),
  )
}

/** The order's additions, or why it can't be made yet. A typed amount restates the dose it gives. */
export function additionLines(wines: Batch[], draft: AdditionsDraft, catalog: Catalog): { lines: AdditionLine[] } | { error: string } {
  if (wines.length === 0 || draft.products.length === 0) return { error: a.none }
  for (const row of draft.products) {
    const lot = catalog.lots.find((item) => item.id === row.lotId)
    if (!lot || lot.productId !== row.productId) return { error: a.lotMissing }
    if (!(Number(row.dosage) > 0)) return { error: a.doseInvalid }
  }
  const lines: AdditionLine[] = []
  for (const line of draftLines(wines, draft, catalog)) {
    const quantity = Number(line.amount)
    if (!line.product || !line.lot || line.lot.productId !== line.row.productId) return { error: a.lotMissing }
    if (!(quantity > 0)) return { error: a.amountInvalid }
    let dosage = Number(line.row.dosage)
    if (line.worked === undefined || quantity !== line.worked) {
      try {
        dosage = Math.round(dosageFromQuantity(line.wine.currentVolumeL, quantity, line.row.dosageUnit, { ...line.product, inventoryUnit: line.lot.unit }) * 1000) / 1000
      } catch {
        return { error: a.doseInvalid }
      }
    }
    lines.push({ id: crypto.randomUUID(), batchId: line.wine.id, productId: line.row.productId, lotId: line.lot.id, dosage, dosageUnit: line.row.dosageUnit, quantity })
  }
  return { lines }
}
