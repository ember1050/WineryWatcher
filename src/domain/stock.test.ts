import { describe, expect, it } from 'vitest'
import { initialBatches, initialCellars, initialVessels } from '../storage/sampleData'
import { stockGroups, stockRows, stockTotals } from './stock'

describe('cellar stock', () => {
  const rows = stockRows(initialVessels, initialBatches, initialCellars)

  it('totals wine and capacity across every tank', () => {
    expect(stockTotals(rows)).toMatchObject({
      volumeL: 40_790,
      // Twelve tanks, and the barrel room's eight 225 L barrels.
      capacityL: 72_800,
      occupied: 7,
      vessels: 20,
    })
  })

  it('groups volume and share by category', () => {
    const groups = stockGroups(rows, 'category')
    expect(groups.map((group) => [group.key, group.volumeL])).toEqual([
      ['White', 30_670],
      ['Red', 10_120],
    ])
    expect(groups.reduce((sum, group) => sum + group.share, 0)).toBeCloseTo(1)
  })
})
