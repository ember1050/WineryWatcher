import { describe, expect, it } from 'vitest'
import { initialInventoryLots } from '../storage/sampleData'
import { isLotUsable, lotStatus } from './inventory'

const now = Date.parse('2026-06-01T00:00:00.000Z')
const lot = { ...initialInventoryLots[0], currentQuantity: 10, lowStockAt: 2, expiresAt: '2027-01-01T00:00:00.000Z', closedAt: null }

describe('lotStatus', () => {
  it('puts closed before empty, expired, and low stock', () => {
    expect(lotStatus(lot, now)).toBe('in-stock')
    expect(lotStatus({ ...lot, currentQuantity: 2 }, now)).toBe('low')
    expect(lotStatus({ ...lot, currentQuantity: 2, expiresAt: '2026-05-01T00:00:00.000Z' }, now)).toBe('expired')
    expect(lotStatus({ ...lot, currentQuantity: 0, expiresAt: '2026-05-01T00:00:00.000Z' }, now)).toBe('empty')
    expect(lotStatus({ ...lot, currentQuantity: 0, closedAt: '2026-05-02T00:00:00.000Z' }, now)).toBe('closed')
  })

  it('only offers open lots with stock for treatments', () => {
    expect(isLotUsable(lot)).toBe(true)
    expect(isLotUsable({ ...lot, currentQuantity: 0 })).toBe(false)
    expect(isLotUsable({ ...lot, closedAt: '2026-05-02T00:00:00.000Z' })).toBe(false)
  })
})
