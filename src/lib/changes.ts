import changelog from '../../CHANGELOG.md?raw'

/** A day's changes within a version: the day they were made, and what they were. */
export type ChangeDay = { date: string; items: string[] }

/** A version of the app, YYMMDD.Major.Minor.Patch: the day it went live, then its semantic version, with its changes by day. */
export type Release = { version: string; days: ChangeDay[] }

/** 261223.4.1.0: version 4.1.0, live on December 23, 2026. */
export const versionPattern = /^\d{6}\.\d+\.\d+\.\d+$/

/**
 * The changelog's versions as written, newest first: each `## version` heading, the
 * `### YYYY-MM-DD` days under it, and their `- ` lines. Changes under another heading,
 * such as Unreleased, aren't in a version yet.
 */
export function parseChanges(text: string): Release[] {
  const releases: Release[] = []
  let release: Release | null = null
  for (const line of text.split('\n')) {
    const heading = line.match(/^## (\S+)\s*$/)
    if (heading || line.startsWith('## ')) {
      release = heading && versionPattern.test(heading[1]) ? { version: heading[1], days: [] } : null
      if (release) releases.push(release)
      continue
    }
    const day = line.match(/^### (\d{4}-\d{2}-\d{2})\s*$/)
    if (day && release) release.days.push({ date: day[1], items: [] })
    else if (line.startsWith('- ')) release?.days.at(-1)?.items.push(line.slice(2).trim())
  }
  return releases
}

/** A version's changes, newest day first, without the days. */
export const releaseItems = (release: Release) => release.days.flatMap((day) => day.items)

/** Below zero when left is the older version, above when it's the newer. */
export function compareVersions(left: string, right: string) {
  const a = left.split('.').map(Number)
  const b = right.split('.').map(Number)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

/** The day a version went live, from its name: 261223.4.1.0 went live on 2026-12-23. */
export const versionDay = (version: string) => `20${version.slice(0, 2)}-${version.slice(2, 4)}-${version.slice(4, 6)}`

export const releases = parseChanges(changelog)

const SEEN_KEY = 'winerywatcher.changes-seen'

/**
 * The versions to tell someone about, newest first and at most `limit`: those after
 * the last one they saw, or the newest if they've seen none (or only a day, from
 * before versions had names).
 */
export function unseenChanges(list: Release[], seen: string | null, limit = 2) {
  const known = seen && versionPattern.test(seen) ? seen : null
  return (known ? list.filter((release) => compareVersions(release.version, known) > 0) : list.slice(0, 1)).slice(0, limit)
}

export const changesSeen = () => localStorage.getItem(SEEN_KEY)

/** Remembers the newest version as told, so its note doesn't show again. */
export function markChangesSeen(list = releases) {
  if (list[0]) localStorage.setItem(SEEN_KEY, list[0].version)
}
