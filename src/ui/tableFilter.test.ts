import { describe, expect, it } from 'vitest'
import { inRange, matchesFilter, narrows, passes, underParents } from './tableFilter'

describe('table filters', () => {
  it('match numbers with or without thousands separators (#21)', () => {
    expect(matchesFilter(5000, '5,000', '5000')).toBe(true)
    expect(matchesFilter(5000, '5,000', '5,000')).toBe(true)
    expect(matchesFilter(12500.5, '12,500.5', '2500.5')).toBe(true)
    expect(matchesFilter(5000, '5,000', '6000')).toBe(false)
  })

  it('leave separators in text as typed', () => {
    expect(matchesFilter('Lot 5,000', 'Lot 5,000', '5000')).toBe(false)
    expect(matchesFilter('Lot 5,000', 'Lot 5,000', 'lot 5,000')).toBe(true)
  })

  it('narrow only once something is typed, ticked, or given an end', () => {
    expect([narrows(undefined), narrows({ kind: 'text', text: ' ' }), narrows({ kind: 'choice', values: [] }), narrows({ kind: 'range', from: '', to: '' })]).toEqual([false, false, false, false])
    expect([narrows({ kind: 'text', text: 'red' }), narrows({ kind: 'choice', values: [''] }), narrows({ kind: 'range', from: '', to: '-2' })]).toEqual([true, true, true])
  })

  it('take numbers between two ends, both included, either way round or open (#13)', () => {
    expect([60, 75, 90].map((oechsle) => inRange(oechsle, '60', '90'))).toEqual([true, true, true])
    expect([59.9, 90.1].map((oechsle) => inRange(oechsle, '60', '90'))).toEqual([false, false])
    expect([-2, 5, 20, 21].map((oechsle) => inRange(oechsle, '20', '-2'))).toEqual([true, true, true, false])
    expect([inRange(5000, '5000', ''), inRange(4999, '5000', ''), inRange(-3, '', '-2')]).toEqual([true, false, true])
    expect([inRange(null, '', '90'), inRange('85', '60', '90')]).toEqual([false, false])
  })

  it('take dates on whole days here, either way round', () => {
    const evening = new Date(2026, 11, 23, 23, 59)
    expect([inRange(evening, '2026-12-23', '2026-12-23'), inRange(evening, '2026-12-24', ''), inRange(evening, '2026-12-31', '2026-12-20')]).toEqual([true, false, true])
    expect(inRange(new Date(Number.NaN), '2026-12-01', '')).toBe(false)
  })

  it('tick a row by any of its values, or none for an empty one', () => {
    expect(passes({ kind: 'choice', values: ['Red'] }, 'Red', 'Red', ['Red'])).toBe(true)
    expect(passes({ kind: 'choice', values: ['Smith'] }, 'Jones, Smith', 'Jones, Smith', ['Jones', 'Smith'])).toBe(true)
    expect(passes({ kind: 'choice', values: ['Red'] }, 'White', 'White', ['White'])).toBe(false)
    expect(passes({ kind: 'choice', values: [''] }, undefined, '', [''])).toBe(true)
  })
})

describe('rows under their parents', () => {
  const key = (row: { id: string }) => row.id
  const parent = (row: { parent?: string }) => row.parent
  it('moves each row after its parent, keeping their order, and leaves one whose parent is not there', () => {
    const rows = [{ id: 'b1', parent: 'b' }, { id: 'a' }, { id: 'x1', parent: 'x' }, { id: 'b' }, { id: 'a1', parent: 'a' }, { id: 'b2', parent: 'b' }]
    expect(underParents(rows, key, parent).map(key)).toEqual(['a', 'a1', 'x1', 'b', 'b1', 'b2'])
  })
})
