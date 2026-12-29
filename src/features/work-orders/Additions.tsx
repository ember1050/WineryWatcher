import { useState } from 'react'
import { formatDateTime, vesselLabel } from '../../domain/domain'
import { dosageUnitsFor, doseText, measuresIngredient } from '../../domain/dosage'
import { formatNumber } from '../../domain/format'
import { lotLabel } from '../../domain/inventory'
import type { AdditionLine, Batch, DosageUnit, InventoryLot, TreatmentProduct, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { Note } from '../../ui/Note'
import { draftLines, lotsOf, newDraftProduct, type AdditionsDraft, type DraftProduct } from './additionsDraft'

const a = strings.workOrders.additions

/** What a new treatment order adds (Emma 2026-12-28): its products, then each wine's addition, its lot and amount to change. */
export function AdditionsEditor({
  draft,
  onChange,
  onChooseWine,
  products,
  lots,
  vessels,
  wines,
}: {
  draft: AdditionsDraft
  onChange: (draft: AdditionsDraft) => void
  /** With no wine yet, picks one, through its Treatment dialog. */
  onChooseWine?: () => void
  products: TreatmentProduct[]
  lots: InventoryLot[]
  vessels: Vessel[]
  wines: Batch[]
}) {
  const active = products.filter((item) => item.active)
  const catalog = { products, lots }
  const lines = draftLines(wines, draft, catalog)
  const setRow = (key: string, changes: Partial<DraftProduct>) =>
    onChange({ ...draft, products: draft.products.map((row) => (row.key === key ? { ...row, ...changes } : row)) })
  const setLine = (key: string, changes: { lotId?: string; amount?: string }) =>
    onChange({ ...draft, changes: { ...draft.changes, [key]: { ...draft.changes[key], ...changes } } })
  // A product changed starts its wines over, with its lot and dose.
  const forgetRow = (key: string) => Object.fromEntries(Object.entries(draft.changes).filter(([line]) => !line.endsWith(`:${key}`)))
  if (wines.length === 0 && onChooseWine) {
    return (
      <div className="work-order-plan">
        <Button icon="calendar" onClick={onChooseWine} size="small">
          {a.chooseWine}
        </Button>
      </div>
    )
  }
  if (active.length === 0) return <Note>{a.noProducts}</Note>
  return (
    <section aria-label={a.title} className="order-round order-additions-edit form-stack">
      <h3>{a.products}</h3>
      {draft.products.map((row) => {
        const product = products.find((item) => item.id === row.productId)
        const stock = lotsOf(lots, row.productId, row.lotId)
        return (
          <div className="order-addition-product" key={row.key}>
            <label>
              <span>{a.product}</span>
              <select
                onChange={(event) => {
                  const next = products.find((item) => item.id === event.target.value)
                  if (!next) return
                  onChange({
                    products: draft.products.map((item) => (item.key === row.key ? { ...newDraftProduct(next, lots), key: row.key } : item)),
                    changes: forgetRow(row.key),
                  })
                }}
                value={row.productId}
              >
                {active.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{a.lot}</span>
              {stock.length > 0 ? (
                <select onChange={(event) => setRow(row.key, { lotId: event.target.value })} value={row.lotId}>
                  {stock.map((lot) => (
                    <option key={lot.id} value={lot.id}>
                      {lotLabel(lot)} · {formatNumber(lot.currentQuantity)} {lot.unit}
                    </option>
                  ))}
                </select>
              ) : (
                <small>{a.noStock(product?.name ?? '')}</small>
              )}
            </label>
            <label className="order-addition-narrow">
              <span>{a.dose}</span>
              <input
                inputMode="decimal"
                min="0"
                onChange={(event) => onChange({ products: draft.products.map((item) => (item.key === row.key ? { ...item, dosage: event.target.value } : item)), changes: forgetRow(row.key) })}
                required
                step="any"
                type="number"
                value={row.dosage}
              />
            </label>
            <label className="order-addition-narrow">
              <span>{a.doseUnit}</span>
              <select
                onChange={(event) => onChange({ products: draft.products.map((item) => (item.key === row.key ? { ...item, dosageUnit: event.target.value as DosageUnit } : item)), changes: forgetRow(row.key) })}
                value={row.dosageUnit}
              >
                {(product ? dosageUnitsFor(product) : [row.dosageUnit]).map((unit) => (
                  <option key={unit}>{unit}</option>
                ))}
              </select>
            </label>
            <Button
              aria-label={a.removeProduct(product?.name ?? '')}
              icon="close"
              onClick={() => onChange({ products: draft.products.filter((item) => item.key !== row.key), changes: forgetRow(row.key) })}
              size="small"
              title={a.removeProduct(product?.name ?? '')}
              variant="ghost"
            />
          </div>
        )
      })}
      <div>
        <Button icon="plus" onClick={() => onChange({ ...draft, products: [...draft.products, newDraftProduct(active[0], lots)] })} size="small">
          {a.addProduct}
        </Button>
      </div>
      {lines.length > 0 && (
        <div className="order-round-scroll">
          <table aria-label={a.title}>
            <thead>
              <tr>
                <th scope="col">{a.tank}</th>
                <th scope="col">{a.wine}</th>
                <th scope="col">{a.product}</th>
                <th scope="col">{a.lot}</th>
                <th scope="col">{a.amount}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const tank = vessels.find((vessel) => vessel.id === line.wine.vesselId)
                const named = `${line.product?.name ?? ''} · ${line.wine.number}`
                return (
                  <tr key={line.key}>
                    <td>{tank ? vesselLabel(tank) : '—'}</td>
                    <td>{line.wine.number}</td>
                    <td>{line.product?.name ?? '—'}</td>
                    <td>
                      <select aria-label={`${a.lot}: ${named}`} onChange={(event) => setLine(line.key, { lotId: event.target.value })} value={line.lot?.id ?? ''}>
                        {lotsOf(lots, line.row.productId, line.lot?.id).map((lot) => (
                          <option key={lot.id} value={lot.id}>
                            {lotLabel(lot)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="input-suffix">
                        <input
                          aria-label={`${a.amount}: ${named}`}
                          inputMode="decimal"
                          min="0"
                          onChange={(event) => setLine(line.key, { amount: event.target.value })}
                          step="any"
                          type="number"
                          value={line.amount}
                        />
                        <b>{line.lot?.unit ?? line.product?.inventoryUnit}</b>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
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
