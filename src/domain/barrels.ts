import type { SanitationRecord, Vessel, WinerySettings } from './types'

const WEEK_MS = 7 * 86_400_000

/** A wooden barrel, on its own or as an older rack record. */
export const isBarrel = (vessel: Pick<Vessel, 'tankType'>) => vessel.tankType === 'barrel' || vessel.tankType === 'barrel-group'

/** How an empty barrel in storage is kept, since when, and when it's due again. */
export interface BarrelStorage {
  /** Null when nothing says how, such as a barrel set to In storage by hand. */
  method: 'sulfur' | 'water' | null
  /** When it started: the sulfur burned, or the holding water filled. */
  since: string
  /** The latest burn or top-up; the next is due from here. */
  last: string
  dueAt: string
  due: boolean
}

/**
 * An empty barrel's storage, from its care records: sulfur is due again some
 * weeks after it was burned, and holding water some weeks after it was filled
 * or last topped up.
 */
export function barrelStorage(
  vessel: Vessel,
  records: SanitationRecord[],
  settings: Pick<WinerySettings, 'sulfurEveryWeeks' | 'topUpEveryWeeks'>,
  now: number,
): BarrelStorage | null {
  if (!isBarrel(vessel) || vessel.batchId || vessel.cleanliness !== 'stored') return null
  // This storage is what's been done since the barrel was last cleaned or rinsed, newest first.
  const mine = records
    .filter((record) => record.vesselId === vessel.id)
    .sort((left, right) => Date.parse(right.at) - Date.parse(left.at))
  const rinsed = mine.findIndex((record) => !record.kind)
  const period = rinsed === -1 ? mine : mine.slice(0, rinsed)
  const latest = period[0]
  const method = !latest ? null : latest.kind === 'sulfured' ? 'sulfur' : 'water'
  let since = latest?.at ?? vessel.lastSanitizedAt
  if (method === 'water') {
    // Holding water began with its latest fill; top-ups after it continue it.
    const burned = period.findIndex((record) => record.kind === 'sulfured')
    const run = burned === -1 ? period : period.slice(0, burned)
    since = run.find((record) => record.kind === 'holding-water')?.at ?? run.at(-1)?.at ?? since
  }
  const last = latest?.at ?? since
  const weeks = method === 'water' ? settings.topUpEveryWeeks : settings.sulfurEveryWeeks
  const dueAt = new Date(Date.parse(last) + weeks * WEEK_MS).toISOString()
  return { method, since, last, dueAt, due: now >= Date.parse(dueAt) }
}
