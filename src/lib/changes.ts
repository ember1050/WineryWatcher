import changelog from '../../CHANGELOG.md?raw'

/** A day in the changelog: when its changes went live, and what they were. */
export type ChangeDay = { date: string; items: string[] }

/** The changelog's days as written, newest first: each `## YYYY-MM-DD` heading and the `- ` lines under it. */
export function parseChanges(text: string): ChangeDay[] {
  const days: ChangeDay[] = []
  for (const line of text.split('\n')) {
    const heading = line.match(/^## (\d{4}-\d{2}-\d{2})\s*$/)
    const last = days.at(-1)
    if (heading) days.push({ date: heading[1], items: [] })
    else if (line.startsWith('- ') && last) last.items.push(line.slice(2).trim())
  }
  return days
}

export const changeDays = parseChanges(changelog)

const SEEN_KEY = 'winerywatcher.changes-seen'

/**
 * The days to tell someone about, newest first and at most `limit`: those
 * after the last day they saw, or the newest day if they've seen none yet.
 */
export function unseenChanges(days: ChangeDay[], seen: string | null, limit = 2) {
  return (seen ? days.filter((day) => day.date > seen) : days.slice(0, 1)).slice(0, limit)
}

export const changesSeen = () => localStorage.getItem(SEEN_KEY)

/** Remembers the newest day as told, so its note doesn't show again. */
export function markChangesSeen(days = changeDays) {
  if (days[0]) localStorage.setItem(SEEN_KEY, days[0].date)
}

/** A changelog day as a date here, so 2026-12-23 is the 23rd in every time zone. */
export function dayOf(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}
