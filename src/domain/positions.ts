import type { Positioned } from './types'

const placeOf = (item: Positioned) => item.position ?? Number.POSITIVE_INFINITY

/** A list in the order an owner gave it: placed items by their place, then the rest in the order they were added. */
export function inPlace<T extends Positioned>(items: T[]): T[] {
  if (!items.some((item) => item.position !== undefined)) return items
  return [...items].sort((left, right) => (placeOf(left) === placeOf(right) ? 0 : placeOf(left) - placeOf(right)))
}

/**
 * Puts the items with these ids in this order, numbered from 1, in the spots
 * they held among the others, so one list's options move without disturbing
 * another's. Items whose place doesn't change stay the same objects.
 */
export function placed<T extends Positioned & { id: string }>(items: T[], ids: string[]): T[] {
  const moving = new Set(ids)
  const byId = new Map(items.map((item) => [item.id, item]))
  const ordered = ids.flatMap((id) => byId.get(id) ?? [])
  let place = 0
  return items.map((item) => {
    if (!moving.has(item.id)) return item
    const next = ordered[place]
    place += 1
    return next.position === place ? next : { ...next, position: place }
  })
}
