import { afterEach, describe, expect, it } from 'vitest'
import { dateStyleExample, formatDate, formatDateTime, formatDay, formatHour, setDateStyle } from './format'

describe('date styles', () => {
  const sample = new Date(2026, 11, 31, 14, 30)
  // Axis ticks fall on the hour.
  const tick = new Date(2026, 11, 31, 14)
  afterEach(() => setDateStyle('month-first'))

  it('reads month first with a 12-hour clock unless the winery chooses otherwise', () => {
    expect([formatDate(sample), formatDateTime(sample), formatDay(sample), formatHour(tick)]).toEqual([
      'Dec 31, 2026',
      'Dec 31, 2:30 PM',
      'Dec 31',
      '2 PM',
    ])
  })

  it('reads day first with a 24-hour clock once chosen, everywhere at once', () => {
    setDateStyle('day-first')
    expect([formatDate(sample), formatDateTime(sample), formatDay(sample), formatHour(tick)]).toEqual([
      '31 Dec 2026',
      '31 Dec, 14:30',
      '31 Dec',
      '14:00',
    ])
    expect(dateStyleExample('month-first')).toBe('Dec 31, 2026, 2:30 PM')
  })
})
