import { describe, expect, it } from 'vitest'
import {
  initialBatches,
  initialInventoryLots,
  initialInventoryMovements,
  initialTreatmentApplications,
  initialTreatmentProducts,
} from '../storage/sampleData'
import { additionQuantity, additionsLeft, bookAddition, takeBackAddition } from './additions'
import { isOrderFor } from './domain'
import type { AdditionLine, Batch } from './types'
import { stillToDoOf } from './workOrderFields'

const at = '2026-10-29T10:00:00.000Z'
const fermaid = initialTreatmentProducts.find((product) => product.id === 'product-fermaid-o')!
const lot = initialInventoryLots.find((item) => item.id === 'lot-1')!
// A second Fermaid O lot, and one of another product.
const spare = { ...lot, id: 'lot-spare', lotNumber: 'FO-27-001', currentQuantity: 5 }
const other = initialInventoryLots.find((item) => item.productId !== fermaid.id)!
const wine: Batch = { ...initialBatches.find((batch) => batch.vesselId && batch.status === 'active')!, currentVolumeL: 1_000 }
const records = {
  batches: [wine, ...initialBatches.filter((batch) => batch.id !== wine.id)],
  lots: [lot, spare, other],
  products: initialTreatmentProducts,
  applications: initialTreatmentApplications,
  movements: initialInventoryMovements,
}
const line: AdditionLine = { id: 'line-1', batchId: wine.id, productId: fermaid.id, lotId: lot.id, dosage: 25, dosageUnit: 'g/hL', quantity: 0.25 }
const stock = (lots: typeof records.lots, id: string) => lots.find((item) => item.id === id)?.currentQuantity

describe('additions (Emma 2026-12-28)', () => {
  it("works out a wine's amount from its volume in the lot's unit, and none for a dose the unit doesn't suit", () => {
    expect(additionQuantity(1_000, { dosage: 25, dosageUnit: 'g/hL' }, fermaid, 'kg')).toBe(0.25)
    expect(additionQuantity(1_000, { dosage: 1, dosageUnit: 'mL/L' }, fermaid, 'kg')).toBeUndefined()
  })

  it('adds a line at once: its planned amount from its lot, on the wine, noting who and when', () => {
    const booked = bookAddition({ ...records, line, at, code: 'WO-1' })
    const application = booked.applications[0]
    expect(application).toMatchObject({ batchId: wine.id, lotId: lot.id, dosage: 25, dosageUnit: 'g/hL', quantity: 0.25, appliedAt: at, comment: 'WO-1' })
    expect(stock(booked.lots, lot.id)).toBe(18.15)
    expect(booked.movements[0]).toMatchObject({ lotId: lot.id, kind: 'application', quantity: -0.25, batchId: wine.id })
    expect(booked.batches.find((batch) => batch.id === wine.id)!.events[0].title).toBe('Fermaid O added')
    expect(booked.line.done).toEqual({ at, actor: application.actor, applicationId: application.id })
    expect(() => bookAddition({ ...records, line: booked.line, at, code: 'WO-1' })).toThrow('done already')
  })

  it('takes the amount from another lot of the product the worker chose, and refuses one of another product', () => {
    const booked = bookAddition({ ...records, line, lotId: spare.id, at, code: 'WO-1' })
    expect([stock(booked.lots, lot.id), stock(booked.lots, spare.id)]).toEqual([18.4, 4.75])
    expect(booked.line.lotId).toBe(spare.id)
    expect(() => bookAddition({ ...records, line, lotId: other.id, at, code: 'WO-1' })).toThrow('Choose a lot of that product.')
    expect(() => bookAddition({ ...records, line: { ...line, quantity: 6 }, lotId: spare.id, at, code: 'WO-1' })).toThrow('Only 5 kg remains')
  })

  it("taking a line back returns its amount to the lot, marks its treatment taken back, and notes both", () => {
    const booked = bookAddition({ ...records, line, at, code: 'WO-1' })
    const later = '2026-10-29T11:00:00.000Z'
    const back = takeBackAddition({ ...booked, line: booked.line, at: later, code: 'WO-1' })
    expect(stock(back.lots, lot.id)).toBe(18.4)
    // Kept on record rather than deleted, as a cellar worker can't delete records.
    expect(back.applications).toHaveLength(booked.applications.length)
    expect(back.applications.find((item) => item.id === booked.line.done!.applicationId)?.takenBack).toEqual({ at: later, actor: expect.any(String) })
    expect(back.movements[0]).toMatchObject({ lotId: lot.id, kind: 'adjustment', quantity: 0.25, batchId: wine.id, comment: 'Taken back, WO-1' })
    const [undone, added] = back.batches.find((batch) => batch.id === wine.id)!.events
    expect([undone.title, undone.detail, added.title]).toEqual(['Fermaid O taken back', '0.25 kg back to lot FO-26-188, from WO-1.', 'Fermaid O added'])
    expect(back.line.done).toBeUndefined()
    expect(() => takeBackAddition({ ...back, line: back.line, at, code: 'WO-1' })).toThrow("isn't done")
    // A line still ticked on another device, its treatment already taken back, gives nothing back twice.
    const again = takeBackAddition({ ...back, line: booked.line, at: later, code: 'WO-1' })
    expect([stock(again.lots, lot.id), again.movements.length, again.line.done]).toEqual([18.4, back.movements.length, undefined])
  })

  it('keeps an order from being done until each addition is done or left out, and lists it on each wine', () => {
    const order = {
      additions: [
        { ...line, id: 'done', done: { at, actor: 'Avery Stone', applicationId: 'x' } },
        { ...line, id: 'out', skipped: true as const },
        { ...line, id: 'open', batchId: 'batch-other' },
      ],
    }
    expect(additionsLeft(order).map((item) => item.id)).toEqual(['open'])
    expect(stillToDoOf(order, { fields: [] }, [])).toEqual(['1 addition'])
    expect([isOrderFor(order, 'batch-other'), isOrderFor(order, wine.id), isOrderFor(order, 'batch-none')]).toEqual([true, true, false])
  })
})
