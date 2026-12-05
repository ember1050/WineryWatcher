import type { InventoryLot } from './types'

export type LotStatus = 'closed' | 'empty' | 'expired' | 'low' | 'in-stock'

/** A lot's state, from its stock, its expiry, and whether it was closed. */
export function lotStatus(lot: InventoryLot, now = Date.now()): LotStatus {
  if (lot.closedAt) return 'closed'
  if (lot.currentQuantity <= 0) return 'empty'
  if (Date.parse(lot.expiresAt) <= now) return 'expired'
  if (lot.currentQuantity <= lot.lowStockAt) return 'low'
  return 'in-stock'
}

/** Open, with stock left to apply. */
export const isLotUsable = (lot: InventoryLot) => !lot.closedAt && lot.currentQuantity > 0
