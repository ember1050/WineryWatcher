import { localDay } from '../domain/format'
import type { Cell } from '../lib/xlsx'
import { matchesWords, searchWords } from '../lib/search'

/** Thousands separators, which number filters ignore so 5000 finds 5,000 (#21). */
const separators = /[,\s]/g

/** Whether a cell, shown as `text`, has every word of a filter, in any order; close forgives a typo (lib/search.ts). */
export function matchesFilter(value: Cell, text: string, filter: string, close = false) {
  if (matchesWords(text, searchWords(filter), close)) return true
  const digits = filter.replace(separators, '')
  return typeof value === 'number' && digits !== '' && text.replace(separators, '').includes(digits)
}

/**
 * How a column is filtered (#13): `choice` ticks among the values its rows
 * have, `range` takes a from and a to, and `text` finds what's typed.
 */
export type FilterKind = 'text' | 'choice' | 'range'

/** A column's filter: words to find, the values ticked, or a from and a to, either of which may be left blank. */
export type Filter = { kind: 'text'; text: string } | { kind: 'choice'; values: string[] } | { kind: 'range'; from: string; to: string }

/** Whether a filter narrows anything. */
export function narrows(filter: Filter | undefined): filter is Filter {
  if (!filter) return false
  if (filter.kind === 'text') return filter.text.trim() !== ''
  if (filter.kind === 'choice') return filter.values.length > 0
  return filter.from !== '' || filter.to !== ''
}

/** A typed end of a range as a number to compare: a number, or a day's first or last moment here. */
function endOf(typed: string, dates: boolean, last: boolean) {
  if (typed === '') return null
  if (!dates) return Number(typed)
  const day = localDay(typed)
  if (!day) return null
  return last ? new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime() - 1 : day.getTime()
}

/**
 * Whether a number, or a date, lies between a from and a to, both included. A
 * blank end is open, and ends given the wrong way round are read the right way,
 * so 90 to 60 °Oe finds the same wines as 60 to 90.
 */
export function inRange(value: Cell, from: string, to: string) {
  const dates = value instanceof Date
  const at = dates ? value.getTime() : value
  if (typeof at !== 'number' || Number.isNaN(at)) return false
  let low = endOf(from, dates, false)
  let high = endOf(to, dates, true)
  if (low !== null && high !== null && low > high) [low, high] = [endOf(to, dates, false), endOf(from, dates, true)]
  return (low === null || at >= low) && (high === null || at <= high)
}

/**
 * Whether a row passes a column's filter. `text` is its cell as shown; `choices`
 * are the values it can be ticked by, with '' standing for none.
 */
export function passes(filter: Filter, value: Cell, text: string, choices: string[], close = false) {
  if (filter.kind === 'text') return matchesFilter(value, text, filter.text, close)
  if (filter.kind === 'choice') return choices.some((choice) => filter.values.includes(choice))
  return inRange(value, filter.from, filter.to)
}

/**
 * Rows with each one whose parent is among them moved just after it, keeping their order; one whose
 * parent isn't there stays in its place. One level, as work orders' steps are.
 */
export function underParents<Row>(rows: Row[], rowKey: (row: Row) => string, parentKey: (row: Row) => string | undefined) {
  const keys = new Set(rows.map(rowKey))
  const placed = (row: Row) => {
    const parent = parentKey(row)
    return parent !== undefined && keys.has(parent)
  }
  const children = new Map<string, Row[]>()
  for (const row of rows) if (placed(row)) children.set(parentKey(row)!, [...(children.get(parentKey(row)!) ?? []), row])
  return rows.flatMap((row) => (placed(row) ? [] : [row, ...(children.get(rowKey(row)) ?? [])]))
}
