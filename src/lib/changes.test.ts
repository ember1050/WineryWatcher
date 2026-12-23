import { describe, expect, it } from 'vitest'
import { changeDays, dayOf, parseChanges, unseenChanges } from './changes'

const sample = `# Changelog

Intro text.

## 2026-12-23
- Newest change.
- Another.

## 2026-12-21
- Older change.

## 2026-12-20
- Oldest change.
`

describe('the changelog', () => {
  it('reads each day and its items, and nothing else', () => {
    expect(parseChanges(sample)).toEqual([
      { date: '2026-12-23', items: ['Newest change.', 'Another.'] },
      { date: '2026-12-21', items: ['Older change.'] },
      { date: '2026-12-20', items: ['Oldest change.'] },
    ])
  })

  it('tells of the days after the last one seen, two at most, or the newest when none was seen', () => {
    const days = parseChanges(sample)
    expect(unseenChanges(days, '2026-12-20').map((day) => day.date)).toEqual(['2026-12-23', '2026-12-21'])
    expect(unseenChanges(days, '2026-12-23')).toEqual([])
    expect(unseenChanges(days, null).map((day) => day.date)).toEqual(['2026-12-23'])
  })

  it('reads a day in the local time zone', () => {
    expect([dayOf('2026-12-23').getFullYear(), dayOf('2026-12-23').getMonth(), dayOf('2026-12-23').getDate()]).toEqual([2026, 11, 23])
  })

  it('in CHANGELOG.md has one heading a day, newest first, each with one to five items', () => {
    expect(changeDays.length).toBeGreaterThan(0)
    changeDays.forEach((day, index) => {
      if (index > 0) expect(day.date < changeDays[index - 1].date).toBe(true)
      expect(day.items.length).toBeGreaterThanOrEqual(1)
      expect(day.items.length).toBeLessThanOrEqual(5)
    })
  })
})
