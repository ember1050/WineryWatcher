import { strings } from '../strings'
import { formatDate } from './format'
import type { InventoryLot } from './types'

type LotNaming = Pick<InventoryLot, 'lotNumber' | 'receivedAt'>

/** A lot's supplier number, or for one received without it, the day it came, as in "from lot received Dec 23, 2026". */
export const lotName = (lot: LotNaming) => lot.lotNumber.trim() || strings.stock.receivedOn(formatDate(lot.receivedAt))

/** A lot named on its own, as in a list: its number, or "No lot number · received Dec 23, 2026". */
export const lotLabel = (lot: LotNaming) => lot.lotNumber.trim() || strings.stock.unnumbered(formatDate(lot.receivedAt))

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
