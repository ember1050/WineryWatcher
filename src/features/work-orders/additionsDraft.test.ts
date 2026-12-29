import { describe, expect, it } from 'vitest'
import { initialBatches, initialInventoryLots, initialTreatmentProducts } from '../../storage/sampleData'
import type { Batch, PlannedOperation } from '../../domain/types'
import { additionLines, draftFromPlan, newDraftProduct } from './additionsDraft'

const fermaid = initialTreatmentProducts.find((product) => product.id === 'product-fermaid-o')!
const lot = initialInventoryLots.find((item) => item.id === 'lot-1')!
const spare = { ...lot, id: 'lot-spare', lotNumber: 'FO-27-001', receivedAt: '2027-01-01' }
const other = initialInventoryLots.find((item) => item.productId !== fermaid.id)!
const catalog = { products: initialTreatmentProducts, lots: [lot, spare, other] }
const [first, second] = initialBatches.filter((batch) => batch.vesselId && batch.status === 'active')
const big: Batch = { ...first, currentVolumeL: 1_000 }
const small: Batch = { ...second, currentVolumeL: 500 }

describe('a new treatment order\'s additions (Emma 2026-12-28)', () => {
  it("gives each wine each product's amount for its volume, a typed amount restating its dose and a changed lot its own", () => {
    const row = newDraftProduct(fermaid, catalog.lots)
    expect(row).toMatchObject({ lotId: lot.id, dosage: String(fermaid.standardDosage), dosageUnit: fermaid.dosageUnit })
    const draft = {
      products: [{ ...row, dosage: '25', dosageUnit: 'g/hL' as const }],
      changes: { [`${big.id}:${row.key}`]: { lotId: spare.id }, [`${small.id}:${row.key}`]: { amount: '0.2' } },
    }
    const made = additionLines([big, small], draft, catalog)
    if ('error' in made) throw new Error(made.error)
    expect(made.lines.map(({ batchId, lotId, dosage, quantity }) => ({ batchId, lotId, dosage, quantity }))).toEqual([
      { batchId: big.id, lotId: spare.id, dosage: 25, quantity: 0.25 },
      { batchId: small.id, lotId: lot.id, dosage: 40, quantity: 0.2 },
    ])
  })

  it("starts from a wine's planned treatment, its amount as planned", () => {
    const plan: PlannedOperation = {
      kind: 'treatment',
      input: { batchId: big.id, lotId: lot.id, dosage: 30, dosageUnit: 'g/hL', quantity: 0.3, appliedAt: '', comment: '' },
    }
    const made = additionLines([big], draftFromPlan(plan, catalog), catalog)
    if ('error' in made) throw new Error(made.error)
    expect(made.lines).toEqual([expect.objectContaining({ batchId: big.id, productId: fermaid.id, lotId: lot.id, dosage: 30, quantity: 0.3 })])
  })

  it('makes no order without a wine and a product, a lot of it, a dose, and an amount above zero', () => {
    const row = newDraftProduct(fermaid, catalog.lots)
    const draft = (changes: Partial<typeof row>, amount?: string) => ({
      products: [{ ...row, ...changes }],
      changes: amount === undefined ? {} : { [`${big.id}:${row.key}`]: { amount } },
    })
    const error = (made: ReturnType<typeof additionLines>) => ('error' in made ? made.error : null)
    expect(error(additionLines([], draft({}), catalog))).toBe('Choose a wine and at least one product.')
    expect(error(additionLines([big], { products: [], changes: {} }, catalog))).toBe('Choose a wine and at least one product.')
    expect(error(additionLines([big], draft({ lotId: other.id }), catalog))).toBe('Choose a lot of that product.')
    expect(error(additionLines([big], draft({ dosage: '0' }), catalog))).toBe('Enter a dose above zero for each product.')
    expect(error(additionLines([big], draft({}, '0'), catalog))).toBe('Enter an amount above zero for each addition.')
  })
})
