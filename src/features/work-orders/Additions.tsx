import { useState } from 'react'
import { formatDateTime, vesselLabel } from '../../domain/domain'
import { doseText, measuresIngredient } from '../../domain/dosage'
import { formatNumber } from '../../domain/format'
import { lotLabel } from '../../domain/inventory'
import type { AdditionLine, Batch, InventoryLot, TreatmentProduct, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { Note } from '../../ui/Note'
import styles from './PlannedTreatments.module.css'
import { lotsOf, type PlannedTreatment } from './additionsDraft'

const a = strings.workOrders.additions

/**
 * A new treatment order's planned treatments (Emma 2026-12-30, 3A), by wine: each product's dose, lot and amount,
 * to change in its Treatment dialog or take out; then Add another treatment.
 */
export function PlannedTreatments({
  batches,
  lines,
  lots,
  onAdd,
  onChange,
  onRemove,
  products,
  unstocked = [],
  vessels,
  wines,
}: {
  batches: Batch[]
  lines: PlannedTreatment[]
  lots: InventoryLot[]
  /** Opens the Treatment dialog for a treatment to add. */
  onAdd?: () => void
  /** Opens a planned treatment's dialog again, to change it. */
  onChange?: (line: PlannedTreatment) => void
  onRemove: (key: string) => void
  products: TreatmentProduct[]
  /** A template's products with no lot in stock, planned for no wine (1A). */
  unstocked?: string[]
  vessels: Vessel[]
  /** How many wines the order is for: a treatment added goes to each. */
  wines: number
}) {
  const wineOf = (line: PlannedTreatment) => batches.find((batch) => batch.id === line.batchId)
  const tankName = (line: PlannedTreatment) => {
    const tank = vessels.find((vessel) => vessel.id === wineOf(line)?.vesselId)
    return tank ? vesselLabel(tank) : '—'
  }
  // By tank, in name order; each tank's treatments as planned.
  const groups = [...new Set(lines.map((line) => line.batchId))]
    .map((batchId) => lines.filter((line) => line.batchId === batchId))
    .sort((left, right) => tankName(left[0]).localeCompare(tankName(right[0]), undefined, { numeric: true }))
  if (!products.some((item) => item.active)) return <Note>{a.noProducts}</Note>
  return (
    <section aria-label={a.planned} className="order-round form-stack">
      <div className="order-round-heading">
        <h3>{a.planned}</h3>
      </div>
      {groups.length > 0 && (
        <ol className={styles.wines}>
          {groups.map((group) => (
            <li key={group[0].batchId}>
              <p className={styles.wine}>
                <b>{tankName(group[0])}</b> {wineOf(group[0])?.number ?? '—'}
              </p>
              <ul>
                {group.map((line) => {
                  const product = products.find((item) => item.id === line.productId)
                  const lot = lots.find((item) => item.id === line.lotId)
                  const name = product?.name ?? '—'
                  const said = a.lineLabel(name, wineOf(line)?.number ?? '')
                  return (
                    <li key={line.key}>
                      <strong>{name}</strong>
                      <span className={styles.amount}>
                        {formatNumber(line.quantity)} {lot?.unit ?? product?.inventoryUnit}
                      </span>
                      <span className={styles.dose}>
                        {[doseText(line.dosage, line.dosageUnit, product && measuresIngredient(product) ? product.ingredient : null), lot ? lotLabel(lot) : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      <span className={styles.actions}>
                        {onChange && <Button aria-label={a.change(said)} icon="pencil" onClick={() => onChange(line)} size="small" title={a.change(said)} variant="ghost" />}
                        <Button aria-label={a.remove(said)} icon="close" onClick={() => onRemove(line.key)} size="small" title={a.remove(said)} variant="ghost" />
                      </span>
                    </li>
                  )
                })}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {unstocked.length > 0 && <Note>{a.noStock(unstocked)}</Note>}
      {onAdd && (
        <div className={styles.add}>
          <Button icon="plus" onClick={onAdd} size="small">
            {lines.length > 0 ? a.addAnother : a.add}
          </Button>
          {wines > 1 && <small>{a.toEach(wines)}</small>}
        </div>
      )}
    </section>
  )
}

/**
 * An order's additions to do (Emma 2026-12-28), by tank: each ticked as it's done, which adds it at
 * once, and unticked to take it back. Until then, another lot of the product can be chosen, or it
 * can be left out.
 */
export function AdditionsList({
  additions,
  batches,
  editable,
  lots,
  onBook,
  onChange,
  onTakeBack,
  products,
  vessels,
}: {
  additions: AdditionLine[]
  batches: Batch[]
  editable: boolean
  lots: InventoryLot[]
  onBook: (lineId: string) => string | null
  onChange: (additions: AdditionLine[]) => void
  onTakeBack: (lineId: string) => string | null
  products: TreatmentProduct[]
  vessels: Vessel[]
}) {
  const [error, setError] = useState<string | null>(null)
  const wineOf = (line: AdditionLine) => batches.find((batch) => batch.id === line.batchId)
  const tankOf = (line: AdditionLine) => vessels.find((vessel) => vessel.id === wineOf(line)?.vesselId)
  const tankName = (line: AdditionLine) => {
    const tank = tankOf(line)
    return tank ? vesselLabel(tank) : '—'
  }
  // By tank, in name order; each tank's additions as planned.
  const groups = [...new Set(additions.map((line) => line.batchId))]
    .map((batchId) => additions.filter((line) => line.batchId === batchId))
    .sort((left, right) => tankName(left[0]).localeCompare(tankName(right[0]), undefined, { numeric: true }))
  const change = (lineId: string, changes: Partial<AdditionLine>) =>
    onChange(additions.map((line) => (line.id === lineId ? { ...line, ...changes } : line)))
  const left = additions.filter((line) => !line.done && !line.skipped).length
  return (
    <section aria-label={a.title} className="order-round form-stack">
      <div className="order-round-heading">
        <h3>{a.title}</h3>
      </div>
      <ol className="order-additions">
        {groups.map((group) => (
          <li key={group[0].batchId}>
            <p className="order-additions-wine">
              <b>{tankName(group[0])}</b> {wineOf(group[0])?.number ?? '—'}
            </p>
            <ul>
              {group.map((line) => {
                const product = products.find((item) => item.id === line.productId)
                const lot = lots.find((item) => item.id === line.lotId)
                const name = product?.name ?? '—'
                const choosable = editable && !line.done && !line.skipped
                return (
                  <li className={line.skipped ? 'order-round-out' : undefined} key={line.id}>
                    <label className="order-addition-done">
                      <input
                        aria-label={a.doneLabel(name, tankName(line))}
                        checked={Boolean(line.done)}
                        disabled={!editable || Boolean(line.skipped)}
                        onChange={(event) => setError(event.target.checked ? onBook(line.id) : onTakeBack(line.id))}
                        type="checkbox"
                      />
                      <strong>{name}</strong>
                    </label>
                    <span className="order-addition-amount">
                      {formatNumber(line.quantity)} {lot?.unit ?? product?.inventoryUnit}
                    </span>
                    <span className="order-addition-dose">
                      {doseText(line.dosage, line.dosageUnit, product && measuresIngredient(product) ? product.ingredient : null)}
                    </span>
                    {choosable ? (
                      <select
                        aria-label={`${a.lot}: ${a.doneLabel(name, tankName(line))}`}
                        className="order-addition-lot"
                        onChange={(event) => change(line.id, { lotId: event.target.value })}
                        value={line.lotId}
                      >
                        {lotsOf(lots, line.productId, line.lotId).map((item) => (
                          <option key={item.id} value={item.id}>
                            {lotLabel(item)} · {formatNumber(item.currentQuantity)} {item.unit}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="order-addition-lot">{lot ? lotLabel(lot) : '—'}</span>
                    )}
                    {editable && !line.done && (
                      <Button
                        className="order-addition-action"
                        onClick={() => change(line.id, { skipped: line.skipped ? undefined : true })}
                        size="small"
                        variant="ghost"
                      >
                        {line.skipped ? a.include : a.leaveOut}
                      </Button>
                    )}
                    {(line.done || line.skipped) && (
                      <small className="order-addition-note">{line.done ? a.doneBy(line.done.actor, formatDateTime(line.done.at)) : a.leftOut}</small>
                    )}
                  </li>
                )
              })}
            </ul>
          </li>
        ))}
      </ol>
      {editable && left > 0 && <p className="order-note">{strings.workOrders.fields.missing(a.left(left))}</p>}
      {error && <p className="form-error">{error}</p>}
    </section>
  )
}
