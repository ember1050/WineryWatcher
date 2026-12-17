import type { BarrelStorage } from '../../domain/barrels'
import { formatDate } from '../../domain/domain'
import { DAY_MS } from '../../domain/fermentation'
import { formatDay } from '../../domain/format'
import { strings } from '../../strings'

const b = strings.barrels

/** How a barrel in storage is kept, as one line, saying when it's due; with `next`, when it's next due. */
export function storageText(storage: BarrelStorage, { next = false } = {}) {
  const { method, since, last } = storage
  const kept =
    method === 'sulfur'
      ? b.storage.sulfur(formatDate(since))
      : method === 'water'
        ? last === since
          ? b.storage.water(formatDate(since))
          : b.storage.waterTopped(formatDate(since), formatDate(last))
        : b.storage.unknown
  if (storage.due) return `${kept}, ${b.due[method ?? 'sulfur']}`
  return next ? `${kept}, ${b.dueOn(formatDate(storage.dueAt))}` : kept
}

export interface StorageStatus {
  tone: 'kept' | 'due' | 'none'
  icon: 'sulfur' | 'water' | 'alert'
  title: string
  detail: string
}

/**
 * An empty barrel's storage for the top of its dialog: what was done and how
 * long ago, then when the next burn or top-up falls or how overdue it is. Null
 * storage is an empty barrel with no storage care recorded.
 */
export function storageStatus(storage: BarrelStorage | null, now: number): StorageStatus {
  const s = b.status
  if (!storage) return { tone: 'none', icon: 'alert', title: s.none, detail: s.noneDetail }
  const { method, since, last, dueAt, due } = storage
  const daysSince = (at: string) => Math.max(0, Math.floor((now - Date.parse(at)) / DAY_MS))
  const next = due
    ? s.dueSince(formatDay(dueAt), daysSince(dueAt))
    : (method === 'sulfur' ? s.nextBurn : method === 'water' ? s.nextTopUp : s.nextCare)(formatDay(dueAt))
  const tone = due ? 'due' : 'kept'
  if (method === 'sulfur') {
    const ago = s.ago(daysSince(last))
    return { tone, icon: 'sulfur', title: due ? s.sulfurDue(ago) : s.sulfur(ago), detail: [formatDay(last), next].join(' · ') }
  }
  if (method === 'water') {
    const filled = [s.filled(formatDay(since)), ...(last === since ? [] : [s.toppedUp(formatDay(last))]), next]
    return { tone, icon: 'water', title: due ? s.waterDue(daysSince(since)) : s.water(daysSince(since)), detail: filled.join(' · ') }
  }
  return { tone, icon: 'alert', title: due ? s.keptDue(daysSince(since)) : s.kept(daysSince(since)), detail: [s.unknownHow, next].join(' · ') }
}
