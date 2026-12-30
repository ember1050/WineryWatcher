import { additionQuantity } from '../../domain/additions'
import { isLotUsable } from '../../domain/inventory'
import type { AdditionLine, Batch, DosageUnit, InventoryLot, PlannedOperation, TemplateProduct, TreatmentApplicationInput, TreatmentProduct } from '../../domain/types'
import { strings } from '../../strings'

const a = strings.workOrders.additions

/** A treatment planned on a new order (Emma 2026-12-30, 3A): a product for a wine, from a lot, at a dose, as its Treatment dialog planned it. */
export interface PlannedTreatment {
  key: string
  batchId: string
  productId: string
  lotId: string
  dosage: number
  dosageUnit: DosageUnit
  quantity: number
  /** Brought by the template chosen (1A): it goes when the template does, unless changed since. */
  brought?: true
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

/** What a wine's Treatment dialog planned, kept as a line of the order; changed, it keeps its key. */
export function plannedTreatment(input: TreatmentApplicationInput, catalog: Catalog, key: string = crypto.randomUUID()): PlannedTreatment {
  const lot = catalog.lots.find((item) => item.id === input.lotId)
  const productId = input.productId ?? lot?.productId ?? ''
  const product = catalog.products.find((item) => item.id === productId)
  return {
    key,
    batchId: input.batchId,
    productId,
    lotId: input.lotId,
    dosage: input.dosage,
    dosageUnit: input.dosageUnit ?? product?.dosageUnit ?? 'g/hL',
    quantity: input.quantity,
  }
}

/** A new order's planned treatments: none yet, or the one a wine's Treatment dialog planned as a work order. */
export const plannedFrom = (plan: PlannedOperation | undefined, catalog: Catalog) => (plan?.kind === 'treatment' ? [plannedTreatment(plan.input, catalog)] : [])

/** The same treatment for another wine: its product, lot and dose, the amount for that wine's volume. None when it can't be worked out. */
export function sameFor(line: PlannedTreatment, wine: Pick<Batch, 'id' | 'currentVolumeL'>, catalog: Catalog): PlannedTreatment | undefined {
  const product = catalog.products.find((item) => item.id === line.productId)
  const lot = catalog.lots.find((item) => item.id === line.lotId)
  const quantity = product && lot ? additionQuantity(wine.currentVolumeL, line, product, lot.unit) : undefined
  return quantity !== undefined && quantity > 0 ? { ...line, key: crypto.randomUUID(), batchId: wine.id, quantity } : undefined
}

/**
 * A Treatment template's products for each wine (Emma 2026-12-30, 1A): from the product's oldest lot with stock, the
 * amount for the wine's volume. A product with no lot in stock is left out.
 */
export function templateTreatments(products: TemplateProduct[], wines: Array<Pick<Batch, 'id' | 'currentVolumeL'>>, catalog: Catalog): PlannedTreatment[] {
  return wines.flatMap((wine) =>
    products.flatMap((row): PlannedTreatment[] => {
      const lot = lotsOf(catalog.lots, row.productId)[0]
      if (!lot) return []
      const line = sameFor({ key: '', batchId: wine.id, productId: row.productId, lotId: lot.id, dosage: row.dosage, dosageUnit: row.dosageUnit, quantity: 0 }, wine, catalog)
      return line ? [{ ...line, brought: true }] : []
    }),
  )
}

/** A planned treatment as its Treatment dialog opens it again, to change. */
export const asPlan = (line: PlannedTreatment): PlannedOperation => ({
  kind: 'treatment',
  input: { batchId: line.batchId, lotId: line.lotId, productId: line.productId, dosage: line.dosage, dosageUnit: line.dosageUnit, quantity: line.quantity, appliedAt: '', comment: '' },
})

/** The order's additions, by wine as an order lists them, or why it can't be made yet. */
export function additionLines(planned: PlannedTreatment[], catalog: Catalog): { lines: AdditionLine[] } | { error: string } {
  if (planned.length === 0) return { error: a.none }
  const byWine = [...new Set(planned.map((line) => line.batchId))].flatMap((batchId) => planned.filter((line) => line.batchId === batchId))
  const lines: AdditionLine[] = []
  for (const line of byWine) {
    const lot = catalog.lots.find((item) => item.id === line.lotId)
    if (!lot || lot.productId !== line.productId) return { error: a.lotMissing }
    if (!(line.dosage > 0)) return { error: a.doseInvalid }
    if (!(line.quantity > 0)) return { error: a.amountInvalid }
    const { batchId, productId, lotId, dosage, dosageUnit, quantity } = line
    lines.push({ id: crypto.randomUUID(), batchId, productId, lotId, dosage, dosageUnit, quantity })
  }
  return { lines }
}
