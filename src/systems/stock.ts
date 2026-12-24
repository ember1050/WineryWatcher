import { formatNumber } from '../domain/format'
import { lotName } from '../domain/inventory'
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

/** A supplier lot number, which may be left out; those given are unique. */
function lotNumber(value: string, lots: InventoryLot[], lotId?: string) {
  const trimmed = value.trim()
  const lower = trimmed.toLocaleLowerCase()
  if (trimmed && lots.some((lot) => lot.id !== lotId && lot.lotNumber.toLocaleLowerCase() === lower)) {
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
    notice: t.saved(lotName(lot)),
  }
}

function openLot(lots: InventoryLot[], lotId: string) {
  const lot = lots.find((item) => item.id === lotId)
  if (!lot) throw new CommandError(t.lotMissing)
  if (lot.closedAt) throw new CommandError(t.lotClosed)
  return lot
}

function reasonFrom(value: string) {
  const reason = value.trim()
  if (!reason) throw new CommandError(strings.common.reasonRequired)
  return reason
}

/** The lot's new stock, and the movement that explains it. */
function moveStock(
  state: { inventoryLots: InventoryLot[]; inventoryMovements: InventoryMovement[] },
  lot: InventoryLot,
  movement: Omit<InventoryMovement, 'id' | 'lotId'>,
  change: Partial<InventoryLot> = {},
) {
  const next = { ...lot, ...change, currentQuantity: round(lot.currentQuantity + movement.quantity) }
  return {
    inventoryLots: state.inventoryLots.map((item) => (item.id === lot.id ? next : item)),
    inventoryMovements: [{ id: crypto.randomUUID(), lotId: lot.id, ...movement }, ...state.inventoryMovements],
  }
}

/** Sets stock to what was counted, recording the difference as an adjustment. */
export const countLot: Command<{ lotId: string; counted: string; reason: string }> = (state, input, { actor, at }) => {
  const lot = openLot(state.inventoryLots, input.lotId)
  const counted = input.counted.trim() === '' ? Number.NaN : Number(input.counted)
  if (!Number.isFinite(counted) || counted < 0) throw new CommandError(t.countInvalid)
  const difference = round(counted - lot.currentQuantity)
  if (difference === 0) throw new CommandError(t.countUnchanged)
  const comment = reasonFrom(input.reason)
  return {
    changes: moveStock(state, lot, { kind: 'adjustment', quantity: difference, occurredAt: at, actor, comment }),
    notice: t.countSaved(lotName(lot)),
  }
}

/** Removes spoiled, spilt, or expired stock. */
export const writeOffLot: Command<{ lotId: string; quantity: string; reason: string }> = (state, input, { actor, at }) => {
  const lot = openLot(state.inventoryLots, input.lotId)
  const quantity = round(Number(input.quantity))
  if (!(quantity > 0) || quantity > lot.currentQuantity) {
    throw new CommandError(t.writeOffInvalid(formatNumber(lot.currentQuantity), lot.unit))
  }
  const comment = reasonFrom(input.reason)
  return {
    changes: moveStock(state, lot, { kind: 'disposal', quantity: -quantity, occurredAt: at, actor, comment }),
    notice: t.wroteOff(formatNumber(quantity), lot.unit, lotName(lot)),
  }
}

/** Finishes a lot. Any stock left is written off, so the reason is needed then. */
export const closeLot: Command<{ lotId: string; reason: string }> = (state, input, { actor, at }) => {
  const lot = openLot(state.inventoryLots, input.lotId)
  const notice = t.closed(lotName(lot))
  if (lot.currentQuantity === 0) {
    const closed = { ...lot, closedAt: at }
    return { changes: { inventoryLots: state.inventoryLots.map((item) => (item.id === lot.id ? closed : item)) }, notice }
  }
  const comment = reasonFrom(input.reason)
  const movement = { kind: 'disposal' as const, quantity: -lot.currentQuantity, occurredAt: at, actor, comment }
  return { changes: moveStock(state, lot, movement, { closedAt: at }), notice }
}

/** Opens a closed lot again. Stock written off on closing stays written off. */
export const reopenLot: Command<string> = (state, lotId) => {
  const lot = state.inventoryLots.find((item) => item.id === lotId)
  if (!lot) throw new CommandError(t.lotMissing)
  if (!lot.closedAt) throw new CommandError(t.lotOpen)
  const reopened = { ...lot, closedAt: null }
  return {
    changes: { inventoryLots: state.inventoryLots.map((item) => (item.id === lot.id ? reopened : item)) },
    notice: t.reopened(lotName(lot)),
  }
}
