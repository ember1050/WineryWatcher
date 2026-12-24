import { describe, expect, it } from 'vitest'
import changelog from '../../CHANGELOG.md?raw'
import { compareVersions, parseChanges, releaseItems, releases, unseenChanges, versionDay, versionPattern } from './changes'

const sample = `# Changelog

Intro text.

## Unreleased
### 2026-12-25
- Not out yet.

## 261224.1.15.1
### 2026-12-24
- A fix the same day.

## 261224.1.15.0
### 2026-12-24
- Newest feature.
### 2026-12-23
- Made the day before.

## 261221.1.14.0
### 2026-12-21
- Oldest change.
`

/** The number after a version's day: 261224.1.15.0 is 1.15.0. */
const numberOf = (version: string) => version.slice(version.indexOf('.') + 1)

/** Whether newer comes right after older: its next major, minor, or patch, as npm counts them. */
function comesNext(older: string, newer: string) {
  const [major, minor, patch] = numberOf(older).split('.').map(Number)
  return [`${major + 1}.0.0`, `${major}.${minor + 1}.0`, `${major}.${minor}.${patch + 1}`].includes(numberOf(newer))
}

describe('the changelog', () => {
  it('reads each version, its days and their items, leaving out what is unreleased', () => {
    expect(parseChanges(sample)).toEqual([
      { version: '261224.1.15.1', days: [{ date: '2026-12-24', items: ['A fix the same day.'] }] },
      {
        version: '261224.1.15.0',
        days: [
          { date: '2026-12-24', items: ['Newest feature.'] },
          { date: '2026-12-23', items: ['Made the day before.'] },
        ],
      },
      { version: '261221.1.14.0', days: [{ date: '2026-12-21', items: ['Oldest change.'] }] },
    ])
    expect(releaseItems(parseChanges(sample)[1])).toEqual(['Newest feature.', 'Made the day before.'])
  })

  it('orders versions by their day, then their number, and counts each step as npm does', () => {
    expect(compareVersions('261224.1.15.1', '261224.1.15.0')).toBeGreaterThan(0)
    expect(compareVersions('270101.1.16.0', '261231.1.15.3')).toBeGreaterThan(0)
    expect(compareVersions('261224.1.10.0', '261224.1.9.0')).toBeGreaterThan(0)
    expect(compareVersions('261221.1.14.0', '261221.1.14.0')).toBe(0)
    expect(versionDay('261224.1.15.0')).toBe('2026-12-24')
    expect([comesNext('261221.1.14.3', '261224.2.0.0'), comesNext('261221.1.14.3', '261224.1.15.0'), comesNext('261221.1.14.3', '261224.1.14.4')]).toEqual([true, true, true])
    expect([comesNext('261221.1.14.3', '261224.1.15.3'), comesNext('261221.1.14.3', '261224.1.16.0'), comesNext('261221.1.14.3', '261224.2.1.0')]).toEqual([false, false, false])
  })

  it('tells of every version after the last one seen, or the newest when none was seen', () => {
    const list = parseChanges(sample)
    expect(unseenChanges(list, '261221.1.14.0').map((release) => release.version)).toEqual(['261224.1.15.1', '261224.1.15.0'])
    expect(unseenChanges(list, '261220.1.13.0')).toHaveLength(3)
    expect(unseenChanges(list, '261224.1.15.1')).toEqual([])
    expect(unseenChanges(list, null).map((release) => release.version)).toEqual(['261224.1.15.1'])
    // A day remembered from before versions had names counts as none seen.
    expect(unseenChanges(list, '2026-12-23').map((release) => release.version)).toEqual(['261224.1.15.1'])
  })

  it('in CHANGELOG.md names each version for its day and the next semantic version, newest first, with one to five changes by day', () => {
    expect(releases.length).toBeGreaterThan(0)
    releases.forEach((release, index) => {
      expect(release.version).toMatch(versionPattern)
      const day = versionDay(release.version)
      expect(new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10)).toBe(day)
      if (index > 0) {
        const newer = releases[index - 1].version
        expect(compareVersions(newer, release.version)).toBeGreaterThan(0)
        expect(comesNext(release.version, newer)).toBe(true)
      }
      expect(release.days.length).toBeGreaterThan(0)
      release.days.forEach((change, dayIndex) => {
        expect(change.date <= day).toBe(true)
        if (dayIndex > 0) expect(change.date < release.days[dayIndex - 1].date).toBe(true)
      })
      expect(releaseItems(release).length).toBeGreaterThanOrEqual(1)
      expect(releaseItems(release).length).toBeLessThanOrEqual(5)
    })
  })

  it('in CHANGELOG.md has every change under a day, in a version or Unreleased', () => {
    const lines = changelog.split('\n')
    const start = lines.findIndex((line) => /^## Unreleased\s*$/.test(line))
    const end = lines.findIndex((line, index) => index > start && line.startsWith('## '))
    const waiting = start === -1 ? [] : lines.slice(start + 1, end === -1 ? undefined : end).filter((line) => line.startsWith('- '))
    const filed = releases.reduce((sum, release) => sum + releaseItems(release).length, 0)
    expect(filed + waiting.length).toBe(lines.filter((line) => line.startsWith('- ')).length)
  })
})
