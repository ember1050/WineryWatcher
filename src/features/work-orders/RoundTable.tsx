import { useState, type KeyboardEvent } from 'react'
import { formatDateTime, localDateTimeValue, winerySettings } from '../../domain/domain'
import { choiceOptions, draftFromValue, valueFromDraft, type ChoiceOption, type FieldDraft } from '../../domain/fields'
import { formatNumber, formatVolume } from '../../domain/format'
import { isLotUsable, lotLabel } from '../../domain/inventory'
import {
  measurementHeading,
  roundAmount,
  roundDose,
  roundTanks,
  roundWines,
  type AnalysisRound,
  type TanksRound,
  type TreatmentRound,
} from '../../domain/rounds'
import type { FieldDefinition, FieldValue, InventoryLot, TreatmentProduct, WorkOrderFieldItem, WorkOrderRound } from '../../domain/types'
import { orderFieldRows, stillToDoOf } from '../../domain/workOrderFields'
import { phoneLayout, useMediaQuery } from '../../lib/useMediaQuery'
import { strings } from '../../strings'
import { numberEntry } from '../../systems/fields'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { cx } from '../../ui/cx'

const r = strings.workOrders.round

type Wine = ReturnType<typeof roundWines>[number]

/** Enter moves to the same reading in the next wine's row, as down a paper sheet. */
function nextRow(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return
  event.preventDefault()
  const cell = event.currentTarget.closest('td')
  const row = cell?.closest('tr')
  if (!cell || !row) return
  row.nextElementSibling?.children[[...row.children].indexOf(cell)]?.querySelector('input')?.focus()
}

/**
 * On a phone, Enter or Next goes on to the next reading: across a wine's card, then to the next
 * wine's, leaving comments out (Emma 2026-12-28). After the last, the keyboard closes.
 */
function nextReading(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return
  event.preventDefault()
  const readings = [...(event.currentTarget.closest('ol')?.querySelectorAll<HTMLInputElement>('input[data-reading]:not(:disabled)') ?? [])]
  const next = readings[readings.indexOf(event.currentTarget) + 1]
  if (next) next.focus()
  else event.currentTarget.blur()
}

/** Enter in a phone's comment closes the keyboard rather than sending the order's form. */
function closeOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return
  event.preventDefault()
  event.currentTarget.blur()
}

/** The wine's number, and why it's left out when it can't be booked. */
function WineCell({ wine }: { wine: Wine }) {
  return (
    <td>
      {wine.batch?.number ?? '—'}
      {!wine.bookable && <small className="order-round-left">{r.leftOut}</small>}
    </td>
  )
}

/** A row's value for a field (#15): text, a number, a date, yes or no, or the field's options. */
function FieldCell({
  disabled,
  draft,
  field,
  label,
  onChange,
  options,
}: {
  disabled: boolean
  draft: FieldDraft
  field: FieldDefinition
  label: string
  onChange: (draft: FieldDraft) => void
  options: ChoiceOption[]
}) {
  const chosen = Array.isArray(draft) ? draft : draft ? [draft] : []
  // Options taken out of use stay shown while chosen.
  const offered = options.filter((option) => option.active || chosen.includes(option.id))
  if (field.type === 'choice' && field.multiple) {
    return (
      <fieldset aria-label={label} className="order-round-choices" disabled={disabled}>
        {offered.map((option) => (
          <label key={option.id}>
            <input
              checked={chosen.includes(option.id)}
              onChange={(event) => onChange(event.target.checked ? [...chosen, option.id] : chosen.filter((id) => id !== option.id))}
              type="checkbox"
            />
            {option.name}
          </label>
        ))}
      </fieldset>
    )
  }
  const text = Array.isArray(draft) ? '' : draft
  if (field.type === 'choice' || field.type === 'yes-no') {
    return (
      <select aria-label={label} disabled={disabled} onChange={(event) => onChange(event.target.value)} value={text}>
        <option value="">{strings.batches.start.noChoice}</option>
        {field.type === 'yes-no' ? (
          <>
            <option value="yes">{strings.common.yes}</option>
            <option value="no">{strings.common.no}</option>
          </>
        ) : (
          offered.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))
        )}
      </select>
    )
  }
  // Numbers and dates take their own inputs; text takes one line, as fits a cell.
  const kind = field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : undefined
  return (
    <input
      aria-label={label}
      disabled={disabled}
      {...(kind === 'number' ? numberEntry(field) : {})}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={nextRow}
      type={kind}
      value={text}
    />
  )
}

function AnalysisTable({ editable, name, onChange, round, wines }: { editable: boolean; name: string; onChange: (round: AnalysisRound) => void; round: AnalysisRound; wines: Wine[] }) {
  const { state } = useWinery().data
  const phone = useMediaQuery(phoneLayout)
  // Wines whose comment was opened on a phone; one already typed shows anyway.
  const [commenting, setCommenting] = useState<string[]>([])
  const definitions = round.metricIds.flatMap((id) => state.analysisDefinitions.filter((item) => item.id === id))
  const setReading = (wine: Wine, metricId: string, value: string) =>
    onChange({ ...round, values: { ...round.values, [wine.batchId]: { ...round.values?.[wine.batchId], [metricId]: value } } })
  const setComment = (wine: Wine, value: string) => onChange({ ...round, comments: { ...round.comments, [wine.batchId]: value } })
  if (phone) {
    // A card for each tank, its readings in large fields side by side (Emma 2026-12-28).
    return (
      <ol aria-label={name} className="order-round-cards">
        {wines.map((wine) => {
          const disabled = !editable || !wine.bookable
          const comment = round.comments?.[wine.batchId] ?? ''
          return (
            <li className={cx('order-round-card', !wine.bookable && 'order-round-out')} key={wine.batchId}>
              <p className="order-round-card-name">
                <b>{wine.vessel?.name ?? '—'}</b> {wine.batch?.number ?? '—'}
                {!wine.bookable && <small className="order-round-left">{r.leftOut}</small>}
              </p>
              <div className="order-round-card-readings">
                {definitions.map((definition) => (
                  <label key={definition.id}>
                    <span>{measurementHeading(definition)}</span>
                    <input
                      aria-label={r.reading(definition.name, wine.batch?.number ?? '')}
                      data-reading
                      disabled={disabled}
                      enterKeyHint="next"
                      inputMode="decimal"
                      onChange={(event) => setReading(wine, definition.id, event.target.value)}
                      onKeyDown={nextReading}
                      step="any"
                      type="number"
                      value={round.values?.[wine.batchId]?.[definition.id] ?? ''}
                    />
                  </label>
                ))}
              </div>
              {comment || commenting.includes(wine.batchId) ? (
                <input
                  aria-label={r.reading(strings.common.comment, wine.batch?.number ?? '')}
                  autoFocus={!comment}
                  disabled={disabled}
                  enterKeyHint="done"
                  onChange={(event) => setComment(wine, event.target.value)}
                  onKeyDown={closeOnEnter}
                  placeholder={strings.common.comment}
                  value={comment}
                />
              ) : (
                !disabled && (
                  <Button icon="plus" onClick={() => setCommenting((current) => [...current, wine.batchId])} size="small" variant="ghost">
                    {strings.common.comment}
                  </Button>
                )
              )}
            </li>
          )
        })}
      </ol>
    )
  }
  return (
    <table aria-label={name}>
      <thead>
        <tr>
          <th scope="col">{r.tank}</th>
          <th scope="col">{r.wine}</th>
          {definitions.map((definition) => (
            <th key={definition.id} scope="col">
              {measurementHeading(definition)}
            </th>
          ))}
          <th scope="col">{strings.common.comment}</th>
        </tr>
      </thead>
      <tbody>
        {wines.map((wine) => (
          <tr key={wine.batchId}>
            <td>{wine.vessel?.name ?? '—'}</td>
            <WineCell wine={wine} />
            {definitions.map((definition) => (
              <td key={definition.id}>
                <input
                  aria-label={r.reading(definition.name, wine.batch?.number ?? '')}
                  disabled={!editable || !wine.bookable}
                  inputMode="decimal"
                  onChange={(event) => setReading(wine, definition.id, event.target.value)}
                  onKeyDown={nextRow}
                  step="any"
                  type="number"
                  value={round.values?.[wine.batchId]?.[definition.id] ?? ''}
                />
              </td>
            ))}
            <td className="order-round-comment">
              <input
                aria-label={r.reading(strings.common.comment, wine.batch?.number ?? '')}
                disabled={!editable || !wine.bookable}
                onChange={(event) => setComment(wine, event.target.value)}
                onKeyDown={nextRow}
                value={round.comments?.[wine.batchId] ?? ''}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TreatmentTable({
  editable,
  name,
  onChange,
  product,
  round,
  unit,
  wines,
}: {
  editable: boolean
  name: string
  onChange: (round: TreatmentRound) => void
  product?: TreatmentProduct
  round: TreatmentRound
  unit: InventoryLot['unit']
  wines: Wine[]
}) {
  const treated = (wine: Wine) => wine.bookable && !round.skipped?.includes(wine.batchId)
  const amount = (wine: Wine) => (product && wine.batch && wine.bookable ? roundAmount(round, wine.batch, product, unit) : undefined)
  return (
    <table aria-label={name}>
      <thead>
        <tr>
          <th scope="col">{r.treat}</th>
          <th scope="col">{r.tank}</th>
          <th scope="col">{r.wine}</th>
          <th scope="col">{r.volume}</th>
          <th scope="col">{r.amount(unit)}</th>
        </tr>
      </thead>
      <tbody>
        {wines.map((wine) => {
          const value = amount(wine)
          return (
            <tr key={wine.batchId}>
              <td>
                <input
                  aria-label={r.treatOne(wine.batch?.number ?? '')}
                  checked={treated(wine)}
                  disabled={!editable || !wine.bookable}
                  onChange={(event) =>
                    onChange({
                      ...round,
                      skipped: event.target.checked
                        ? (round.skipped ?? []).filter((id) => id !== wine.batchId)
                        : [...(round.skipped ?? []), wine.batchId],
                    })
                  }
                  type="checkbox"
                />
              </td>
              <td>{wine.vessel?.name ?? '—'}</td>
              <WineCell wine={wine} />
              <td>{wine.batch ? formatVolume(wine.batch.currentVolumeL) : '—'}</td>
              <td>{value === undefined ? '—' : formatNumber(value)}</td>
            </tr>
          )
        })}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={4}>{r.total}</td>
          <td>{formatNumber(wines.filter(treated).reduce((sum, wine) => sum + (amount(wine) ?? 0), 0))}</td>
        </tr>
      </tfoot>
    </table>
  )
}

/**
 * A template's fields for each of several tanks (#15): a row per tank, ticked to include it, with a
 * tick for each step and a cell for each other field, kept as they're typed.
 */
function TanksTable({
  editable,
  items,
  name,
  onChange,
  round,
}: {
  editable: boolean
  items?: WorkOrderFieldItem[]
  name: string
  onChange: (round: TanksRound) => void
  round: TanksRound
}) {
  const { state } = useWinery().data
  // A field turned off since stays while a tank has a value for it.
  const typed = Object.values(round.values ?? {}).reduce<Record<string, FieldValue>>((all, values) => ({ ...all, ...values }), {})
  const rows = orderFieldRows(items, winerySettings(state.settings), typed)
  const tanks = roundTanks(round, state.vessels, state.batches)
  // What's typed, by tank and field, so text keeps its spaces while it's typed; saved once it's a value.
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>({})
  const draftOf = (vesselId: string, field: FieldDefinition) =>
    drafts[`${vesselId}:${field.id}`] ?? draftFromValue(field, round.values?.[vesselId]?.[field.id])
  const change = (vesselId: string, field: FieldDefinition, draft: FieldDraft) => {
    setDrafts((current) => ({ ...current, [`${vesselId}:${field.id}`]: draft }))
    const value = valueFromDraft(field, draft)
    if (value === null) return
    const mine = { ...round.values?.[vesselId] }
    if (value === undefined) delete mine[field.id]
    else mine[field.id] = value
    onChange({ ...round, values: { ...round.values, [vesselId]: mine } })
  }
  const include = (vesselId: string, ticked: boolean) =>
    onChange({ ...round, skipped: ticked ? (round.skipped ?? []).filter((id) => id !== vesselId) : [...(round.skipped ?? []), vesselId] })
  return (
    <table aria-label={name}>
      <thead>
        <tr>
          <th scope="col">{r.tank}</th>
          <th scope="col">{r.wine}</th>
          {rows.map(({ field, required }) => (
            <th key={field.id} scope="col">
              {field.type === 'step' && !required ? strings.workOrders.fields.optional(field.label) : field.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {tanks.map((tank) => {
          const tankName = tank.vessel?.name ?? '—'
          const off = !editable || !tank.included
          return (
            <tr className={tank.included ? undefined : 'order-round-out'} key={tank.vesselId}>
              <td>
                <label className="order-round-tank">
                  <input
                    aria-label={r.includeTank(tankName)}
                    checked={tank.included}
                    disabled={!editable}
                    onChange={(event) => include(tank.vesselId, event.target.checked)}
                    type="checkbox"
                  />
                  {tankName}
                </label>
              </td>
              <td>{tank.batch?.number ?? '—'}</td>
              {rows.map(({ field }) => (
                <td key={field.id}>
                  {field.type === 'step' ? (
                    <input
                      aria-label={r.cellFor(field.label, tankName)}
                      checked={round.values?.[tank.vesselId]?.[field.id] === true}
                      disabled={off}
                      onChange={(event) => change(tank.vesselId, field, event.target.checked ? 'yes' : 'no')}
                      type="checkbox"
                    />
                  ) : (
                    <FieldCell
                      disabled={off}
                      draft={draftOf(tank.vesselId, field)}
                      field={field}
                      label={r.cellFor(field.label, tankName)}
                      onChange={(draft) => change(tank.vesselId, field, draft)}
                      options={choiceOptions(field.source, state)}
                    />
                  )}
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/**
 * A round's table: a row for each wine, or for each tank. An analysis round takes a reading in
 * each column, kept as it's typed; a treatment round shows each wine's amount with a tick.
 * Booking records the rows as at one time and finishes the order. A tanks round (#15) asks a
 * template's fields for each tank ticked, and the order is marked done once they're filled in.
 */
export function RoundTable({
  editable,
  items,
  name,
  onBook,
  onChange,
  onCompare,
  round,
}: {
  /** Open, and the person may record work. */
  editable: boolean
  /** What each tank's row asks for, for a template's fields over several tanks. */
  items?: WorkOrderFieldItem[]
  name: string
  onBook: (booking: { at: string; lotId?: string }) => string | null
  onChange: (round: WorkOrderRound) => void
  onCompare?: () => void
  round: WorkOrderRound
}) {
  const { state } = useWinery().data
  const wines = roundWines(round, state.batches, state.vessels)
  const [at, setAt] = useState(() => localDateTimeValue())
  const product = round.kind === 'treatment' ? state.treatmentProducts.find((item) => item.id === round.productId) : undefined
  const lots = product ? state.inventoryLots.filter((lot) => lot.productId === product.id && isLotUsable(lot)) : []
  const [lotId, setLotId] = useState(lots[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)
  const lot = lots.find((item) => item.id === lotId)
  const book = () => {
    const time = Date.parse(at)
    setError(Number.isFinite(time) ? onBook({ at: new Date(time).toISOString(), lotId: lot?.id }) : r.timeInvalid)
  }
  // What a tanks round still needs before it's done, tank by tank.
  const missing = round.kind === 'tanks' ? stillToDoOf({ items, round }, winerySettings(state.settings), state.vessels) : []
  return (
    <section aria-label={r.title[round.kind]} className="order-round form-stack">
      <div className="order-round-heading">
        <h3>{r.title[round.kind]}</h3>
        {round.kind !== 'tanks' && round.bookedAt && <small className="order-round-left">{r.bookedOn(formatDateTime(round.bookedAt))}</small>}
        {onCompare && (
          <Button icon="activity" onClick={onCompare} size="small">
            {r.compare}
          </Button>
        )}
      </div>
      {round.kind === 'treatment' && product && <p className="order-round-dose">{roundDose(round, product)}</p>}
      <div className="order-round-scroll">
        {round.kind === 'analysis' ? (
          <AnalysisTable editable={editable} name={name} onChange={onChange} round={round} wines={wines} />
        ) : round.kind === 'tanks' ? (
          <TanksTable editable={editable} items={items} name={name} onChange={onChange} round={round} />
        ) : (
          <TreatmentTable
            editable={editable}
            name={name}
            onChange={onChange}
            product={product}
            round={round}
            unit={lot?.unit ?? product?.inventoryUnit ?? 'kg'}
            wines={wines}
          />
        )}
      </div>
      {editable && missing.length > 0 && <p className="order-note">{strings.workOrders.fields.missing(missing.join(', '))}</p>}
      {editable && round.kind !== 'tanks' && (
        <div className="order-round-book">
          <label>
            <span>{r.at[round.kind]}</span>
            <input onChange={(event) => setAt(event.target.value)} required type="datetime-local" value={at} />
          </label>
          {round.kind === 'treatment' &&
            (lots.length > 0 ? (
              <label>
                <span>{r.lot}</span>
                <select onChange={(event) => setLotId(event.target.value)} value={lotId}>
                  {lots.map((item) => (
                    <option key={item.id} value={item.id}>
                      {lotLabel(item)} · {formatNumber(item.currentQuantity)} {item.unit}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <small>{r.noLots}</small>
            ))}
          <Button disabled={round.kind === 'treatment' && !lot} icon="check" onClick={book} variant="primary">
            {r.book[round.kind]}
          </Button>
          <small>{r.bookHint[round.kind]}</small>
        </div>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  )
}
