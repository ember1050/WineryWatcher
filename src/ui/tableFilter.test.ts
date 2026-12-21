import { describe, expect, it } from 'vitest'
import { matchesFilter } from './tableFilter'

describe('table filters', () => {
  it('match numbers with or without thousands separators (#21)', () => {
    expect(matchesFilter(5000, '5,000', '5000')).toBe(true)
    expect(matchesFilter(5000, '5,000', '5,000')).toBe(true)
    expect(matchesFilter(12500.5, '12,500.5', '2500.5')).toBe(true)
    expect(matchesFilter(5000, '5,000', '6000')).toBe(false)
  })

  it('leave separators in text as typed', () => {
    expect(matchesFilter('Lot 5,000', 'Lot 5,000', '5000')).toBe(false)
    expect(matchesFilter('Lot 5,000', 'Lot 5,000', 'lot 5,000')).toBe(true)
  })
})
