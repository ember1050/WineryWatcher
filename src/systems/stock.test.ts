import { describe, expect, it } from 'vitest'
import { sampleWineryState } from '../storage/wineryData'
import { closeLot, countLot, editLot, receiveLot, reopenLot, writeOffLot, type ReceiveLotInput } from './stock'
import { CommandError, type CommandContext } from './winery'

const state = sampleWineryState()
const context: CommandContext = { actor: 'Tester', at: '2026-05-01T10:00:00.000Z' }
const product = state.treatmentProducts[0]
const receipt: ReceiveLotInput = {
  productId: product.id,
  lotNumber: ' NEW-1 ',
  quantity: '12.3456',
  lowStockAt: '',
  receivedAt: '2026-05-01T08:00:00.000Z',
  expiresAt: '2027-05-01T12:00:00.000Z',
  price: '',
  comment: '',
}

describe('stock commands', () => {
  it('receives a lot with its receipt movement, rounding the amount', () => {
    const { changes, notice } = receiveLot(state, { ...receipt, price: '4.5' }, context)
    const lot = changes.inventoryLots?.[0]
    expect(lot).toMatchObject({
      lotNumber: 'NEW-1',
      product: product.name,
      unit: product.inventoryUnit,
      startingQuantity: 12.346,
      currentQuantity: 12.346,
      lowStockAt: 0,
      price: 4.5,
    })
    expect(changes.inventoryMovements?.[0]).toMatchObject({ lotId: lot?.id, kind: 'receipt', quantity: 12.346, actor: 'Tester' })
    expect(notice).toBe(`${product.name} lot NEW-1 received.`)
    expect(receiveLot(state, receipt, context).changes.inventoryLots?.[0].price).toBeNull()
  })

  it('refuses a used lot number, no amount, or a negative price', () => {
    const used = state.inventoryLots[0].lotNumber.toLowerCase()
    expect(() => receiveLot(state, { ...receipt, lotNumber: used }, context)).toThrow('already exists')
    expect(() => receiveLot(state, { ...receipt, quantity: '0' }, context)).toThrow(CommandError)
    expect(() => receiveLot(state, { ...receipt, price: '-1' }, context)).toThrow('price')
  })

  it('receives lots without a supplier number, as many as come', () => {
    const first = receiveLot(state, { ...receipt, lotNumber: '  ' }, context)
    expect(first.changes.inventoryLots?.[0].lotNumber).toBe('')
    expect(first.notice).toBe(`${product.name} received.`)
    const next = { ...state, inventoryLots: first.changes.inventoryLots ?? [] }
    expect(receiveLot(next, { ...receipt, lotNumber: '' }, context).changes.inventoryLots).toHaveLength(next.inventoryLots.length + 1)
  })

  it('corrects stock to a count, keeping the difference and reason as a movement', () => {
    const lot = { ...state.inventoryLots[0], currentQuantity: 10 }
    const counted = { ...state, inventoryLots: [lot, ...state.inventoryLots.slice(1)] }
    const { changes } = countLot(counted, { lotId: lot.id, counted: '8.5', reason: ' Shelf count ' }, context)
    expect(changes.inventoryLots?.[0].currentQuantity).toBe(8.5)
    expect(changes.inventoryMovements?.[0]).toMatchObject({ lotId: lot.id, kind: 'adjustment', quantity: -1.5, comment: 'Shelf count', actor: 'Tester', occurredAt: context.at })
    expect(() => countLot(counted, { lotId: lot.id, counted: '10', reason: 'x' }, context)).toThrow('matches')
    expect(() => countLot(counted, { lotId: lot.id, counted: '9', reason: ' ' }, context)).toThrow('reason')
    expect(() => countLot(counted, { lotId: lot.id, counted: '', reason: 'x' }, context)).toThrow('amount counted')
  })

  it('writes off no more than the stock left', () => {
    const lot = { ...state.inventoryLots[0], currentQuantity: 4 }
    const stocked = { ...state, inventoryLots: [lot] }
    const { changes } = writeOffLot(stocked, { lotId: lot.id, quantity: '1.25', reason: 'Spilt' }, context)
    expect(changes.inventoryLots?.[0].currentQuantity).toBe(2.75)
    expect(changes.inventoryMovements?.[0]).toMatchObject({ kind: 'disposal', quantity: -1.25, comment: 'Spilt' })
    expect(() => writeOffLot(stocked, { lotId: lot.id, quantity: '4.5', reason: 'Spilt' }, context)).toThrow('no more than 4')
  })

  it('closes a lot, writing off what is left, and can reopen it', () => {
    const lot = { ...state.inventoryLots[0], currentQuantity: 3 }
    const stocked = { ...state, inventoryLots: [lot] }
    expect(() => closeLot(stocked, { lotId: lot.id, reason: '' }, context)).toThrow('reason')
    const { changes } = closeLot(stocked, { lotId: lot.id, reason: 'Expired' }, context)
    const closed = changes.inventoryLots?.[0]
    expect(closed).toMatchObject({ currentQuantity: 0, closedAt: context.at })
    expect(changes.inventoryMovements?.[0]).toMatchObject({ kind: 'disposal', quantity: -3, comment: 'Expired' })
    const after = { ...stocked, ...changes }
    expect(() => countLot(after, { lotId: lot.id, counted: '1', reason: 'Found' }, context)).toThrow('closed')
    expect(reopenLot(after, lot.id, context).changes.inventoryLots?.[0]).toMatchObject({ closedAt: null, currentQuantity: 0 })
    const empty = { ...state, inventoryLots: [{ ...lot, currentQuantity: 0 }] }
    expect(closeLot(empty, { lotId: lot.id, reason: '' }, context).changes.inventoryMovements).toBeUndefined()
  })

  it('edits a lot without touching its stock', () => {
    const lot = state.inventoryLots[0]
    const input = { lotId: lot.id, lotNumber: lot.lotNumber, lowStockAt: '5', expiresAt: lot.expiresAt, price: '12', comment: ' Shelf B ' }
    const edited = editLot(state, input, context).changes.inventoryLots?.find((item) => item.id === lot.id)
    expect(edited).toEqual({ ...lot, lowStockAt: 5, price: 12, comment: 'Shelf B' })
    const other = state.inventoryLots[1].lotNumber
    expect(() => editLot(state, { ...input, lotNumber: other }, context)).toThrow('already exists')
  })
})
