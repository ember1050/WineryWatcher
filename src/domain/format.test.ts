import { afterEach, describe, expect, it } from 'vitest'
import { dateStyleExample, formatDate, formatDateTime, formatDay, formatHour, formatTime, localDay, setDateStyle } from './format'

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

  it('pads a 24-hour clock to two digits, and leaves a 12-hour one as is', () => {
    const morning = new Date(2026, 11, 31, 9, 5)
    expect([formatDateTime(morning), formatTime(morning)]).toEqual(['Dec 31, 9:05 AM', '9:05 AM'])
    setDateStyle('day-first')
    expect([formatDateTime(morning), formatTime(morning)]).toEqual(['31 Dec, 09:05', '09:05'])
  })
})

describe('days', () => {
  it('read a YYYY-MM-DD day in the local time zone, and nothing else', () => {
    const day = localDay('2026-12-23')
    expect(day && [day.getFullYear(), day.getMonth(), day.getDate(), day.getHours()]).toEqual([2026, 11, 23, 0])
    expect(localDay('soon')).toBeNull()
  })
})
