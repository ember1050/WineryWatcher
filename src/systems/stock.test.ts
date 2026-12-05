import { describe, expect, it } from 'vitest'
import { sampleWineryState } from '../storage/wineryData'
import { editLot, receiveLot, type ReceiveLotInput } from './stock'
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

  it('edits a lot without touching its stock', () => {
    const lot = state.inventoryLots[0]
    const input = { lotId: lot.id, lotNumber: lot.lotNumber, lowStockAt: '5', expiresAt: lot.expiresAt, price: '12', comment: ' Shelf B ' }
    const edited = editLot(state, input, context).changes.inventoryLots?.find((item) => item.id === lot.id)
    expect(edited).toEqual({ ...lot, lowStockAt: 5, price: 12, comment: 'Shelf B' })
    const other = state.inventoryLots[1].lotNumber
    expect(() => editLot(state, { ...input, lotNumber: other }, context)).toThrow('already exists')
  })
})
