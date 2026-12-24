import { formatNumber, localDay } from '../domain/format'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatDate } from '../domain/domain'
import { downloadWorkbook } from '../lib/download'
import { usePersistentState } from '../lib/usePersistentState'
import type { Cell } from '../lib/xlsx'
import { strings } from '../strings'
import { Button } from './Button'
import { cx } from './cx'
import styles from './DataTable.module.css'
import { Popup } from './Menu'
import { type Filter, type FilterKind, narrows, passes, underParents } from './tableFilter'
import { canBeClose, searchWords } from '../lib/search'
import { Icon } from './ui'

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
  /** How it's filtered (#13). Numbers and dates take a range unless it says otherwise; anything else is searched as text. */
  filter?: FilterKind
  /** A choice column's values for a row that can hold several, such as a field allowing several options. */
  choices?: (row: Row) => string[]
}

/** Which columns someone hid, and every column there was when they chose, so columns added since start as they're meant to. */
type ColumnChoice = { hidden: string[]; known: string[] }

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

/** A filter's button in a column's filter cell: what it's set to, opening where it's changed. */
function FilterButton({ children, label, on, summary }: { children: ReactNode; label: string; on: boolean; summary: string }) {
  return (
    <Popup
      kind="dialog"
      label={label}
      trigger={(props) => (
        <button {...props} aria-label={label} className={cx(styles.filterButton, on && styles.on)} type="button">
          <span>{summary}</span>
          <Icon name="chevron-down" size={10} />
        </button>
      )}
    >
      {() => <fieldset className={styles.filterPanel}>{children}</fieldset>}
    </Popup>
  )
}

/** Ticks among the values a column's rows have; none ticked shows every row. */
function ChoiceFilter({ label, onChange, options, values }: { label: string; onChange: (values: string[]) => void; options: string[]; values: string[] }) {
  const named = (option: string) => (option === '' ? t.none : option)
  return (
    <FilterButton label={t.filter(label)} on={values.length > 0} summary={values.length === 0 ? t.all : values.length === 1 ? named(values[0]) : t.chosen(values.length)}>
      <legend>{label}</legend>
      <div className={styles.choices}>
        {options.map((option) => (
          <label key={option}>
            <input
              checked={values.includes(option)}
              onChange={() => onChange(values.includes(option) ? values.filter((value) => value !== option) : [...values, option])}
              type="checkbox"
            />
            {named(option)}
          </label>
        ))}
      </div>
      <Button disabled={values.length === 0} onClick={() => onChange([])} size="small" variant="ghost">
        {t.clear}
      </Button>
    </FilterButton>
  )
}

/** A from and a to for numbers or days, both included; either can be left open. */
function RangeFilter({ dates, from, label, onChange, to }: { dates: boolean; from: string; label: string; onChange: (from: string, to: string) => void; to: string }) {
  const shown = (typed: string) => {
    const day = dates ? localDay(typed) : null
    return day ? formatDate(day.toISOString()) : typed
  }
  const summary = from && to ? t.between(shown(from), shown(to)) : from ? t.atLeast(shown(from)) : to ? t.atMost(shown(to)) : t.any
  const end = (text: string, value: string, change: (value: string) => void) => (
    <label>
      <span>{text}</span>
      <input onChange={(event) => change(event.target.value)} step="any" type={dates ? 'date' : 'number'} value={value} />
    </label>
  )
  return (
    <FilterButton label={t.filter(label)} on={from !== '' || to !== ''} summary={summary}>
      <legend>{label}</legend>
      <div className={styles.range}>
        {end(t.from, from, (value) => onChange(value, to))}
        {end(t.to, to, (value) => onChange(from, value))}
      </div>
      <Button disabled={from === '' && to === ''} onClick={() => onChange('', '')} size="small" variant="ghost">
        {t.clear}
      </Button>
    </FilterButton>
  )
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
  parentKey,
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
  /** The row a row belongs under, such as a work order's step under its order: shown after it, indented. */
  parentKey?: (row: Row) => string | undefined
  rowKey: (row: Row) => string
  /** Names a row for its checkbox. */
  rowLabel: (row: Row) => string
  rows: Row[]
  /** Buttons beside Export, for the selected rows or, when none are, every row shown. */
  tools?: (rows: Row[], selected: boolean) => ReactNode
}) {
  const [choice, setChoice] = usePersistentState<ColumnChoice>(`winerywatcher.table.${id}`, () => {
    // A choice saved before new columns were told apart lists the hidden columns of its day. Columns hidden
    // by default but missing from it may be new, so they start hidden as they're meant to.
    try {
      const before = window.localStorage.getItem(`winerywatcher.columns.${id}`)
      if (before) {
        const hidden = JSON.parse(before) as string[]
        return { hidden, known: [...hidden, ...columns.filter((column) => !column.hidden).map((column) => column.id)] }
      }
    } catch {
      // Unreadable: start afresh.
    }
    return { hidden: [], known: [] }
  })
  const hiddenIds = columns
    .filter((column) => (choice.known.includes(column.id) ? choice.hidden.includes(column.id) : column.hidden))
    .map((column) => column.id)
  const [sort, setSort] = useState<{ id: string; descending: boolean } | null>(null)
  const [filters, setFilters] = useState<Record<string, Filter>>({})
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const allBox = useRef<HTMLInputElement>(null)

  const visible = columns.filter((column) => !hiddenIds.includes(column.id))
  const firstValue = (column: Column<Row>) => rows.map(column.value).find((value) => !isEmpty(value))
  const kindOf = (column: Column<Row>): FilterKind => {
    if (column.filter) return column.filter
    const first = firstValue(column)
    return first instanceof Date || typeof first === 'number' ? 'range' : 'text'
  }
  // The values a row can be ticked by, '' standing for none.
  const choicesOf = (column: Column<Row>, row: Row) => {
    const values = column.choices ? column.choices(row) : [asText(column.value(row))]
    return values.length > 0 ? values : ['']
  }
  /** A column's filter, if it's of the kind the column now takes. */
  const filterOf = (column: Column<Row>) => {
    const filter = filters[column.id]
    return filter?.kind === kindOf(column) ? filter : undefined
  }
  const setFilter = (columnId: string, filter: Filter) => setFilters((current) => ({ ...current, [columnId]: filter }))
  const passing = (close: boolean) =>
    rows.filter((row) =>
      visible.every((column) => {
        const filter = filterOf(column)
        if (!narrows(filter)) return true
        const value = column.value(row)
        return passes(filter, value, asText(value), filter.kind === 'choice' ? choicesOf(column, row) : [], close)
      }),
    )
  const exact = passing(false)
  // Typed filters a letter off still find rows, but only when nothing matches exactly (lib/search.ts).
  const typed = visible.flatMap((column) => {
    const filter = filterOf(column)
    return filter?.kind === 'text' ? searchWords(filter.text) : []
  })
  const closeRows = exact.length === 0 && canBeClose(typed) ? passing(true) : []
  const close = closeRows.length > 0
  const filtered = close ? closeRows : exact
  const sortColumn = visible.find((column) => column.id === sort?.id)
  const sorted = sortColumn
    ? [...filtered].sort((first, second) => {
        const left = sortColumn.value(first)
        const right = sortColumn.value(second)
        // Rows without a value stay at the end either way.
        if (isEmpty(left) || isEmpty(right)) return Number(isEmpty(left)) - Number(isEmpty(right))
        return sort?.descending ? compare(right, left) : compare(left, right)
      })
    : filtered
  const shown = parentKey ? underParents(sorted, rowKey, parentKey) : sorted
  const keysShown = new Set(shown.map(rowKey))
  const selected = shown.filter((row) => selectedKeys.includes(rowKey(row)))
  const allSelected = shown.length > 0 && selected.length === shown.length
  const filtering = visible.some((column) => narrows(filterOf(column)))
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
    setChoice((current) => ({
      hidden: [
        // Columns not here now, such as finished batches' while active ones show, keep their choice.
        ...current.hidden.filter((item) => !columns.some((column) => column.id === item)),
        ...(hiddenIds.includes(columnId) ? hiddenIds.filter((item) => item !== columnId) : [...hiddenIds, columnId]),
      ],
      known: [...new Set([...current.known, ...columns.map((column) => column.id)])],
    }))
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
              {visible.map((column) => {
                const kind = kindOf(column)
                const filter = filterOf(column)
                return (
                  <td key={column.id}>
                    {kind === 'choice' ? (
                      <ChoiceFilter
                        label={column.label}
                        onChange={(values) => setFilter(column.id, { kind: 'choice', values })}
                        options={[...new Set(rows.flatMap((row) => choicesOf(column, row)))].sort((left, right) =>
                          // None comes last.
                          left === '' || right === '' ? Number(left === '') - Number(right === '') : compare(left, right),
                        )}
                        values={filter?.kind === 'choice' ? filter.values : []}
                      />
                    ) : kind === 'range' ? (
                      <RangeFilter
                        dates={firstValue(column) instanceof Date}
                        from={filter?.kind === 'range' ? filter.from : ''}
                        label={column.label}
                        onChange={(from, to) => setFilter(column.id, { kind: 'range', from, to })}
                        to={filter?.kind === 'range' ? filter.to : ''}
                      />
                    ) : (
                      <input
                        aria-label={t.filter(column.label)}
                        onChange={(event) => setFilter(column.id, { kind: 'text', text: event.target.value })}
                        placeholder={t.filterPlaceholder}
                        type="search"
                        value={filter?.kind === 'text' ? filter.text : ''}
                      />
                    )}
                  </td>
                )
              })}
              {actions && <td />}
            </tr>
          </thead>
          <tbody>
            {close && (
              <tr>
                <td className={styles.empty} colSpan={span} role="status">
                  {strings.common.closeMatches}
                </td>
              </tr>
            )}
            {shown.map((row) => {
              const key = rowKey(row)
              const isSelected = selectedKeys.includes(key)
              return (
                <tr
                  className={cx(
                    onOpen && styles.openable,
                    isSelected && styles.selected,
                    keysShown.has(parentKey?.(row) ?? '') && styles.child,
                  )}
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
