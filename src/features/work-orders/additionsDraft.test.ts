import { describe, expect, it } from 'vitest'
import { initialBatches, initialInventoryLots, initialTreatmentProducts } from '../../storage/sampleData'
import type { Batch, PlannedOperation } from '../../domain/types'
import { additionLines, plannedFrom, sameFor, type PlannedTreatment } from './additionsDraft'

const fermaid = initialTreatmentProducts.find((product) => product.id === 'product-fermaid-o')!
const lot = initialInventoryLots.find((item) => item.id === 'lot-1')!
const other = initialInventoryLots.find((item) => item.productId !== fermaid.id)!
const catalog = { products: initialTreatmentProducts, lots: [lot, other] }
const [first, second] = initialBatches.filter((batch) => batch.vesselId && batch.status === 'active')
const big: Batch = { ...first, currentVolumeL: 1_000 }
const small: Batch = { ...second, currentVolumeL: 500 }
const plan: PlannedOperation = {
  kind: 'treatment',
  input: { batchId: big.id, lotId: lot.id, dosage: 30, dosageUnit: 'g/hL', quantity: 0.3, appliedAt: '', comment: '' },
}

describe("a new treatment order's planned treatments (Emma 2026-12-30, 3A)", () => {
  it("keeps a wine's planned treatment as planned, and gives another wine the same dose for its volume", () => {
    const [line] = plannedFrom(plan, catalog)
    expect(line).toMatchObject({ batchId: big.id, productId: fermaid.id, lotId: lot.id, dosage: 30, dosageUnit: 'g/hL', quantity: 0.3 })
    expect(sameFor(line, small, catalog)).toMatchObject({ batchId: small.id, productId: fermaid.id, lotId: lot.id, dosage: 30, quantity: 0.15 })
    const made = additionLines([line, sameFor(line, small, catalog)!], catalog)
    if ('error' in made) throw new Error(made.error)
    expect(made.lines.map(({ batchId, quantity }) => [batchId, quantity])).toEqual([[big.id, 0.3], [small.id, 0.15]])
  })

  it('makes no order without a treatment, a lot of its product, a dose, and an amount above zero', () => {
    const [line] = plannedFrom(plan, catalog)
    const error = (planned: PlannedTreatment[]) => {
      const made = additionLines(planned, catalog)
      return 'error' in made ? made.error : null
    }
    expect(error([])).toBe('Add a treatment first.')
    expect(error([{ ...line, lotId: other.id }])).toBe('Choose a lot of that product.')
    expect(error([{ ...line, dosage: 0 }])).toBe('Enter a dose above zero for each product.')
    expect(error([{ ...line, quantity: 0 }])).toBe('Enter an amount above zero for each addition.')
  })
})
