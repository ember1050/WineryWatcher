import type { InventoryLot, InventoryMovement } from '../domain/types'
import { strings } from '../strings'
import { CommandError, type Command } from './winery'

const t = strings.stock

/** Amounts are kept to the gram or millilitre, so sums don't drift. */
const round = (value: number) => Math.round(value * 1000) / 1000

/** A number typed into a form, or null when left empty. */
function optionalNumber(value: string, message: string) {
  if (value.trim() === '') return null
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) throw new CommandError(message)
  return number
}

function validDate(value: string) {
  if (Number.isNaN(Date.parse(value))) throw new CommandError(t.dateInvalid)
  return value
}

function lotNumber(value: string, lots: InventoryLot[], lotId?: string) {
  const trimmed = value.trim()
  if (!trimmed) throw new CommandError(t.lotNumberRequired)
  const lower = trimmed.toLocaleLowerCase()
  if (lots.some((lot) => lot.id !== lotId && lot.lotNumber.toLocaleLowerCase() === lower)) {
    throw new CommandError(t.lotNumberTaken)
  }
  return trimmed
}

export interface ReceiveLotInput {
  productId: string
  lotNumber: string
  quantity: string
  lowStockAt: string
  /** ISO times. */
  receivedAt: string
  expiresAt: string
  price: string
  comment: string
}

/** Adds a supplier lot and the receipt that starts its stock. */
export const receiveLot: Command<ReceiveLotInput> = (state, input, { actor }) => {
  const product = state.treatmentProducts.find((item) => item.id === input.productId)
  if (!product) throw new CommandError(t.productRequired)
  const quantity = Number(input.quantity)
  if (!(quantity > 0)) throw new CommandError(t.quantityPositive)
  const lot: InventoryLot = {
    id: crypto.randomUUID(),
    productId: product.id,
    product: product.name,
    producer: product.producer,
    lotNumber: lotNumber(input.lotNumber, state.inventoryLots),
    currentQuantity: round(quantity),
    startingQuantity: round(quantity),
    unit: product.inventoryUnit,
    lowStockAt: optionalNumber(input.lowStockAt, t.lowStockInvalid) ?? 0,
    receivedAt: validDate(input.receivedAt),
    expiresAt: validDate(input.expiresAt),
    comment: input.comment.trim() || undefined,
    price: optionalNumber(input.price, t.priceInvalid),
  }
  const receipt: InventoryMovement = {
    id: crypto.randomUUID(),
    lotId: lot.id,
    kind: 'receipt',
    quantity: lot.startingQuantity,
    occurredAt: lot.receivedAt,
    actor,
    comment: lot.comment,
  }
  return {
    changes: {
      inventoryLots: [lot, ...state.inventoryLots],
      inventoryMovements: [receipt, ...state.inventoryMovements],
    },
    notice: t.received(lot.product, lot.lotNumber),
  }
}

export interface EditLotInput {
  lotId: string
  lotNumber: string
  lowStockAt: string
  expiresAt: string
  price: string
  comment: string
}

/** Corrects a lot's details. Its stock changes only through movements. */
export const editLot: Command<EditLotInput> = (state, input) => {
  const existing = state.inventoryLots.find((lot) => lot.id === input.lotId)
  if (!existing) throw new CommandError(t.lotMissing)
  const lot: InventoryLot = {
    ...existing,
    lotNumber: lotNumber(input.lotNumber, state.inventoryLots, existing.id),
    lowStockAt: optionalNumber(input.lowStockAt, t.lowStockInvalid) ?? 0,
    expiresAt: validDate(input.expiresAt),
    price: optionalNumber(input.price, t.priceInvalid),
    comment: input.comment.trim() || undefined,
  }
  return {
    changes: { inventoryLots: state.inventoryLots.map((item) => (item.id === lot.id ? lot : item)) },
    notice: t.saved(lot.lotNumber),
  }
}
