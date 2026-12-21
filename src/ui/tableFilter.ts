import type { Cell } from '../lib/xlsx'

/** Thousands separators, which number filters ignore so 5000 finds 5,000 (#21). */
const separators = /[,\s]/g

/** Whether a cell, shown as `text`, contains a filter typed in lower case. */
export function matchesFilter(value: Cell, text: string, filter: string) {
  if (text.toLowerCase().includes(filter)) return true
  const digits = filter.replace(separators, '')
  return typeof value === 'number' && digits !== '' && text.replace(separators, '').includes(digits)
}
