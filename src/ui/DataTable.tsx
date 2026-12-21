import { formatNumber } from '../domain/format'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatDate } from '../domain/domain'
import { downloadWorkbook } from '../lib/download'
import { usePersistentState } from '../lib/usePersistentState'
import type { Cell } from '../lib/xlsx'
import { strings } from '../strings'
import { Button } from './Button'
import { cx } from './cx'
import styles from './DataTable.module.css'
import { matchesFilter } from './tableFilter'

const t = strings.table

export interface Column<Row> {
  id: string
  label: string
  /** What the column sorts, filters, and exports by. */
  value: (row: Row) => Cell
  /** What the cell shows, when it isn't the value as written. */
  render?: (row: Row) => ReactNode
  /** Starts hidden; people can show it from Columns. */
  hidden?: boolean
}

/** A value as people read it, in cells and filters. */
const asText = (value: Cell) =>
  value instanceof Date
    ? Number.isNaN(value.getTime())
      ? ''
      : formatDate(value.toISOString())
    : typeof value === 'number'
      ? formatNumber(value)
      : (value ?? '')

const isEmpty = (value: Cell) => value === null || value === undefined || value === ''

function compare(left: Cell, right: Cell) {
  if (left instanceof Date && right instanceof Date) return left.getTime() - right.getTime()
  if (typeof left === 'number' && typeof right === 'number') return left - right
  return String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' })
}

/**
 * Records people can sort, filter column by column, choose columns for,
 * select, and export to Excel. Column choices are kept on this device.
 */
export function DataTable<Row>({
  actions,
  columns,
  empty,
  id,
  label,
  onOpen,
  rowKey,
  rowLabel,
  rows,
  tools,
}: {
  /** Buttons at the end of each row; clicks there don't open the row. */
  actions?: (row: Row) => ReactNode
  columns: Column<Row>[]
  /** Shown when there are no rows at all. */
  empty: string
  /** Names the export file and the saved column choice. */
  id: string
  label: string
  onOpen?: (row: Row) => void
  rowKey: (row: Row) => string
  /** Names a row for its checkbox. */
  rowLabel: (row: Row) => string
  rows: Row[]
  /** Buttons beside Export, for the selected rows or, when none are, every row shown. */
  tools?: (rows: Row[], selected: boolean) => ReactNode
}) {
  const [hiddenIds, setHiddenIds] = usePersistentState(
    `winerywatcher.columns.${id}`,
    columns.filter((column) => column.hidden).map((column) => column.id),
  )
  const [sort, setSort] = useState<{ id: string; descending: boolean } | null>(null)
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const allBox = useRef<HTMLInputElement>(null)

  const visible = columns.filter((column) => !hiddenIds.includes(column.id))
  const filtered = rows.filter((row) =>
    visible.every((column) => {
      const filter = filters[column.id]?.trim().toLowerCase()
      if (!filter) return true
      const value = column.value(row)
      return matchesFilter(value, asText(value), filter)
    }),
  )
  const sortColumn = visible.find((column) => column.id === sort?.id)
  const shown = sortColumn
    ? [...filtered].sort((first, second) => {
        const left = sortColumn.value(first)
        const right = sortColumn.value(second)
        // Rows without a value stay at the end either way.
        if (isEmpty(left) || isEmpty(right)) return Number(isEmpty(left)) - Number(isEmpty(right))
        return sort?.descending ? compare(right, left) : compare(left, right)
      })
    : filtered
  const selected = shown.filter((row) => selectedKeys.includes(rowKey(row)))
  const allSelected = shown.length > 0 && selected.length === shown.length
  const filtering = visible.some((column) => filters[column.id]?.trim())
  const span = visible.length + (actions ? 2 : 1)

  useEffect(() => {
    if (allBox.current) allBox.current.indeterminate = selected.length > 0 && !allSelected
  })

  const toggleSort = (columnId: string) =>
    setSort((current) =>
      current?.id !== columnId ? { id: columnId, descending: false } : current.descending ? null : { id: columnId, descending: true },
    )
  const toggleRow = (key: string) =>
    setSelectedKeys((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))
  const toggleColumn = (columnId: string) =>
    setHiddenIds((current) =>
      current.includes(columnId) ? current.filter((item) => item !== columnId) : [...current, columnId],
    )
  const exportRows = () =>
    downloadWorkbook(
      `winerywatcher-${id}.xlsx`,
      label,
      (selected.length > 0 ? selected : shown).map((row) =>
        Object.fromEntries(visible.map((column) => [column.label, column.value(row)])),
      ),
    )

  return (
    <div className={styles.table}>
      <div className={styles.toolbar}>
        <div className={styles.status}>
          {filtering && (
            <>
              <span>{t.showing(shown.length, rows.length)}</span>
              <Button onClick={() => setFilters({})} size="small" variant="ghost">
                {t.clearFilters}
              </Button>
            </>
          )}
          {selected.length > 0 && (
            <>
              <span>{t.selected(selected.length)}</span>
              <Button onClick={() => setSelectedKeys([])} size="small" variant="ghost">
                {t.clearSelection}
              </Button>
            </>
          )}
        </div>
        <details className={styles.columns}>
          <summary>{t.columns}</summary>
          <fieldset>
            <legend>{t.columnsOf(label)}</legend>
            {columns.map((column) => {
              const showing = !hiddenIds.includes(column.id)
              return (
                <label key={column.id}>
                  <input
                    checked={showing}
                    disabled={showing && visible.length === 1}
                    onChange={() => toggleColumn(column.id)}
                    type="checkbox"
                  />
                  {column.label}
                </label>
              )
            })}
          </fieldset>
        </details>
        {tools?.(selected.length > 0 ? selected : shown, selected.length > 0)}
        <Button disabled={shown.length === 0} icon="download" onClick={exportRows} size="small">
          {selected.length > 0 ? t.exportSelected(selected.length) : t.export}
        </Button>
      </div>
      <div className={styles.scroll}>
        <table aria-label={label}>
          <thead>
            <tr>
              <th className={styles.check} scope="col">
                <input
                  aria-label={t.selectAll}
                  checked={allSelected}
                  disabled={shown.length === 0}
                  onChange={() =>
                    setSelectedKeys(allSelected ? [] : shown.map(rowKey))
                  }
                  ref={allBox}
                  type="checkbox"
                />
              </th>
              {visible.map((column) => (
                <th
                  aria-sort={sort?.id === column.id ? (sort.descending ? 'descending' : 'ascending') : undefined}
                  key={column.id}
                  scope="col"
                >
                  <button className={styles.sort} onClick={() => toggleSort(column.id)} type="button">
                    {column.label}
                    <span aria-hidden="true" className={styles.arrow}>
                      {sort?.id === column.id ? (sort.descending ? t.descending : t.ascending) : null}
                    </span>
                  </button>
                </th>
              ))}
              {actions && <th aria-label={t.actions} scope="col" />}
            </tr>
            <tr className={styles.filters}>
              <td />
              {visible.map((column) => (
                <td key={column.id}>
                  <input
                    aria-label={t.filter(column.label)}
                    onChange={(event) => setFilters((current) => ({ ...current, [column.id]: event.target.value }))}
                    placeholder={t.filterPlaceholder}
                    type="search"
                    value={filters[column.id] ?? ''}
                  />
                </td>
              ))}
              {actions && <td />}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => {
              const key = rowKey(row)
              const isSelected = selectedKeys.includes(key)
              return (
                <tr
                  className={cx(onOpen && styles.openable, isSelected && styles.selected)}
                  key={key}
                  onClick={onOpen && (() => onOpen(row))}
                >
                  <td className={styles.check} onClick={(event) => event.stopPropagation()}>
                    <input
                      aria-label={t.select(rowLabel(row))}
                      checked={isSelected}
                      onChange={() => toggleRow(key)}
                      type="checkbox"
                    />
                  </td>
                  {visible.map((column) => (
                    <td key={column.id}>{column.render ? column.render(row) : asText(column.value(row))}</td>
                  ))}
                  {actions && (
                    <td className={styles.actions} onClick={(event) => event.stopPropagation()}>
                      {actions(row)}
                    </td>
                  )}
                </tr>
              )
            })}
            {shown.length === 0 && (
              <tr>
                <td className={styles.empty} colSpan={span}>
                  {rows.length === 0 ? empty : t.noMatch}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
