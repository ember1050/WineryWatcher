import type { BarrelStorage } from '../../domain/barrels'
import { formatDate } from '../../domain/domain'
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
