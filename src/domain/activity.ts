import type { Batch, EventMention, Vessel } from './types'

export const tankMention = (vessel: Pick<Vessel, 'id' | 'name'>): EventMention => ({
  kind: 'tank',
  id: vessel.id,
  label: vessel.name,
})

export const batchMention = (batch: Pick<Batch, 'id' | 'number'>): EventMention => ({
  kind: 'batch',
  id: batch.id,
  label: batch.number,
})

const partOfName = (char: string | undefined) => char !== undefined && /[\w-]/.test(char)

/** Where `label` next appears as a whole name in `text`, from `from` on, or -1. */
function wholeName(text: string, label: string, from = 0) {
  if (!label) return -1
  for (let at = text.indexOf(label, from); at >= 0; at = text.indexOf(label, at + 1)) {
    if (!partOfName(text[at - 1]) && !partOfName(text[at + label.length])) return at
  }
  return -1
}

/**
 * Splits an activity entry's detail into its text and the things it names, in
 * reading order. Each is found at its first whole mention not already taken,
 * so batch 2026-PN-006 isn't found inside 2026-PN-006-A, and two tanks named
 * A01 in different cellars each get their own. A mention the detail doesn't
 * name is left out.
 */
export function mentionParts(detail: string, mentions: EventMention[] = []): Array<string | EventMention> {
  const found: Array<{ mention: EventMention; at: number }> = []
  mentions.forEach((mention) => {
    const end = (at: number) => at + mention.label.length
    let at = wholeName(detail, mention.label)
    while (at >= 0 && found.some((taken) => at < taken.at + taken.mention.label.length && taken.at < end(at))) {
      at = wholeName(detail, mention.label, at + 1)
    }
    if (at >= 0) found.push({ mention, at })
  })
  found.sort((left, right) => left.at - right.at)
  const parts: Array<string | EventMention> = []
  let cursor = 0
  found.forEach(({ mention, at }) => {
    if (at > cursor) parts.push(detail.slice(cursor, at))
    parts.push(mention)
    cursor = at + mention.label.length
  })
  if (cursor < detail.length) parts.push(detail.slice(cursor))
  return parts
}
