import { describe, expect, it } from 'vitest'
import { mentionParts } from './activity'
import type { EventMention } from './types'

const batch = (id: string, label: string): EventMention => ({ kind: 'batch', id, label })
const tank = (id: string, label: string): EventMention => ({ kind: 'tank', id, label })

describe('mentionParts', () => {
  it('splits a detail into its text and what it names, in reading order', () => {
    const parts = mentionParts('A03 to B02; 120 L loss.', [tank('b', 'B02'), tank('a', 'A03')])
    expect(parts).toEqual([tank('a', 'A03'), ' to ', tank('b', 'B02'), '; 120 L loss.'])
  })

  it('finds whole names only, and gives two of the same name their own place', () => {
    const parent = batch('p', '2026-PN-006')
    const child = batch('c', '2026-PN-006-A')
    expect(mentionParts('300 L from 2026-PN-006-A; 500 L from 2026-PN-006.', [parent, child])).toEqual([
      '300 L from ',
      child,
      '; 500 L from ',
      parent,
      '.',
    ])
    expect(mentionParts('A01 to A01; 0 L loss.', [tank('north', 'A01'), tank('south', 'A01')])).toEqual([
      tank('north', 'A01'),
      ' to ',
      tank('south', 'A01'),
      '; 0 L loss.',
    ])
  })

  it('leaves out what the detail does not name, and older entries stay text', () => {
    expect(mentionParts('Started in vessel A01.', [tank('x', 'B09'), tank('e', '')])).toEqual(['Started in vessel A01.'])
    expect(mentionParts('Started in vessel A01.')).toEqual(['Started in vessel A01.'])
  })
})
