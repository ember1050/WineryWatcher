import { Fragment, useEffect } from 'react'
import { formatDateTime, vesselLabel, winerySettings, workOrderStatus, workOrderStatusLabel } from '../../domain/domain'
import { doseText, measuresIngredient } from '../../domain/dosage'
import { formatNumber, formatVolume } from '../../domain/format'
import { isLotUsable, lotLabel } from '../../domain/inventory'
import { wineryFields } from '../../domain/fields'
import { measurementHeading, roundAmount, roundDose, roundTanks, roundWines, type TanksRound } from '../../domain/rounds'
import type { AdditionLine, FieldDefinition, FieldValue, PlannedOperation, WorkOrder, WorkOrderFieldItem, WorkOrderRound } from '../../domain/types'
import { orderFieldRows } from '../../domain/workOrderFields'
import { stepsOf } from '../../domain/workOrderSteps'
import { fieldValueText, workOrderLabel } from '../../systems/fields'
import type { WineryState } from '../../storage/wineryData'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { describeOperation } from './describeOperation'
import styles from './PrintOrdersDialog.module.css'

const p = strings.print
const r = strings.workOrders.round
const ad = strings.workOrders.additions

type Wine = ReturnType<typeof roundWines>[number]

/** Work orders laid out for paper, one after another, with treatment procedures. */
export function PrintOrdersDialog({ now, onClose, orders }: { now: number; onClose: () => void; orders: WorkOrder[] }) {
  const { state } = useWinery().data
  // Printing shows only this dialog.
  useEffect(() => {
    document.body.classList.add(styles.printing)
    return () => document.body.classList.remove(styles.printing)
  }, [])
  return (
    <Dialog eyebrow={p.eyebrow} onClose={onClose} size="wide" title={p.title(orders.length)}>
      <div className={styles.toolbar} data-print="hide">
        <span>{p.hint}</span>
        <Button icon="print" onClick={() => window.print()} variant="primary">
          {p.button}
        </Button>
      </div>
      <div className={styles.sheet}>
        {/* A step prints with its order (#15) when both are printed. */}
        {orders
          .filter((order) => !orders.some((other) => other.id === order.parentId))
          .map((order) => (
            <OrderSheet key={order.id} now={now} order={order} state={state} />
          ))}
      </div>
    </Dialog>
  )
}

/** One order on paper, with its steps (#15) as parts of the same sheet; a step is such a part. */
function OrderSheet({ now, order, part = false, state }: { now: number; order: WorkOrder; part?: boolean; state: WineryState }) {
  // Each product the order adds, for its procedure: its plan's, its round's, or its additions'.
  const productIds =
    order.operation?.kind === 'treatment'
      ? [order.operation.input.productId]
      : order.round?.kind === 'treatment'
        ? [order.round.productId]
        : [...new Set((order.additions ?? []).map((line) => line.productId))]
  const products = productIds.flatMap((id) => state.treatmentProducts.filter((item) => item.id === id))
  // With several, each procedure says whose it is.
  const titled = (title: string, name: string) => (products.length > 1 ? p.forProduct(title, name) : title)
  // A treatment round's lot is chosen when it's booked, so the paper asks which was used.
  const signoff = order.round?.kind === 'treatment' ? [p.doneBy, p.doneAt, r.lot, p.notes] : [p.doneBy, p.doneAt, p.notes]
  // What the winery calls the app's fields, where it renamed them (#15).
  const settings = winerySettings(state.settings)
  const details: Array<[string, string]> = [
    [workOrderLabel(settings, 'type', p.type), order.type],
    [workOrderLabel(settings, 'target', p.target), order.target],
    [workOrderLabel(settings, 'assignee', p.assignee), order.assignee],
    [workOrderLabel(settings, 'scheduled', p.scheduled), formatDateTime(order.scheduledAt)],
    [p.status, workOrderStatusLabel(workOrderStatus(order, now))],
  ]
  if (order.estimatedMinutes !== undefined) details.push([workOrderLabel(settings, 'estimate', p.estimate), p.minutes(order.estimatedMinutes)])
  if (order.workedMinutes !== undefined) details.push([workOrderLabel(settings, 'worked', p.worked), p.minutes(order.workedMinutes)])
  const Sheet = part ? 'section' : 'article'
  return (
    <Sheet className={part ? styles.part : styles.order}>
      {part ? (
        <h4 className={styles.partTitle}>{p.stepHeading(order.code, order.name)}</h4>
      ) : (
        <h3 className={styles.title}>{p.heading(order.code, order.name)}</h3>
      )}
      <dl className={styles.details}>
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {order.operation && <Section title={strings.workOrders.planned}>{describeOperation(order.operation, state)}</Section>}
      {order.operation && <FiltrationSheet operation={order.operation} state={state} />}
      {order.round && <RoundSheet items={order.items} round={order.round} state={state} />}
      {order.additions && order.additions.length > 0 && <AdditionsSheet additions={order.additions} state={state} />}
      {/* Over several tanks (#15), the fields are in the table, for each tank. */}
      {order.round?.kind !== 'tanks' && <FieldsSheet order={order} state={state} />}
      {order.comment && <Section title={p.description}>{order.comment}</Section>}
      {products.map((product) => (
        <Fragment key={product.id}>
          {product.procedure && <Section title={titled(product.procedureName || p.procedure, product.name)}>{product.procedure}</Section>}
          {product.documents && product.documents.length > 0 && (
            <Section title={titled(p.documents, product.name)}>
              {product.documents.map((document) => p.document(document.name, document.url)).join('\n')}
            </Section>
          )}
        </Fragment>
      ))}
      {order.links && order.links.length > 0 && (
        <Section title={strings.links.title}>{order.links.map((link) => p.document(link.name, link.url)).join('\n')}</Section>
      )}
      <div className={signoff.length > 3 ? `${styles.signoff} ${styles.signoffLot}` : styles.signoff}>
        {signoff.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      {!part &&
        stepsOf(order.id, state.workOrders)
          .filter((step) => step.status !== 'cancelled')
          .map((step) => <OrderSheet key={step.id} now={now} order={step} part state={state} />)}
    </Sheet>
  )
}

/**
 * What the order asks the worker to fill in (#15): a box for each step, ticked once done, and each
 * field with its value, or a line to write it on.
 */
function FieldsSheet({ order, state }: { order: WorkOrder; state: WineryState }) {
  const rows = orderFieldRows(order.items, winerySettings(state.settings), order.fields)
  if (rows.length === 0) return null
  const f = strings.workOrders.fields
  const steps = rows.filter(({ field }) => field.type === 'step')
  const others = rows.filter(({ field }) => field.type !== 'step')
  return (
    <section className={styles.section}>
      <h4>{f.title}</h4>
      {steps.length > 0 && (
        <ul className={styles.steps}>
          {steps.map(({ field, required }) => (
            <li key={field.id}>
              <span aria-hidden="true" className={styles.box}>
                {order.fields?.[field.id] === true ? '✓' : ''}
              </span>
              {required ? field.label : f.optional(field.label)}
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <dl className={styles.details}>
          <FieldLines fields={others.map(({ field }) => field)} state={state} values={order.fields} />
        </dl>
      )}
    </section>
  )
}

/** A template's fields over several tanks on paper (#15): a row per tank, a box for each step, a line for each field. */
function TanksSheet({ items, round, state }: { items?: WorkOrderFieldItem[]; round: TanksRound; state: WineryState }) {
  const typed = Object.values(round.values ?? {}).reduce<Record<string, FieldValue>>((all, values) => ({ ...all, ...values }), {})
  const rows = orderFieldRows(items, winerySettings(state.settings), typed)
  const tanks = roundTanks(round, state.vessels, state.batches)
  const f = strings.workOrders.fields
  return (
    <section className={styles.section}>
      <h4>{r.title.tanks}</h4>
      <div className={styles.scroll}>
        <table className={styles.round}>
          <thead>
            <tr>
              <th scope="col">{r.tank}</th>
              <th scope="col">{r.wine}</th>
              {rows.map(({ field, required }) => (
                <th key={field.id} scope="col">
                  {field.type === 'step' && !required ? f.optional(field.label) : field.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tanks.map((tank) => (
              <tr key={tank.vesselId}>
                <td>{tank.vessel?.name ?? '—'}</td>
                <td>
                  {tank.batch?.number ?? '—'}
                  {!tank.included && <small>{p.roundSkipped}</small>}
                </td>
                {rows.map(({ field }) => {
                  const value = round.values?.[tank.vesselId]?.[field.id]
                  if (!tank.included) return <td key={field.id}>—</td>
                  return field.type === 'step' ? (
                    <td key={field.id}>
                      <span aria-hidden="true" className={styles.box}>
                        {value === true ? '✓' : ''}
                      </span>
                    </td>
                  ) : (
                    <td className={styles.write} key={field.id}>
                      {value === undefined ? '' : fieldValueText(field, value, state)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Each field with its value; left to write in, a line, a number saying its unit. */
function FieldLines({ fields, state, values }: { fields: FieldDefinition[]; state: WineryState; values?: Record<string, FieldValue> }) {
  return fields.map((field) => {
    const value = values?.[field.id]
    return (
      <div key={field.id}>
        <dt>{value === undefined && field.unit ? strings.batches.columns.withUnit(field.label, field.unit) : field.label}</dt>
        <dd className={value === undefined ? styles.line : undefined}>{value === undefined ? '' : fieldValueText(field, value, state)}</dd>
      </div>
    )
  })
}

/** A planned filtration (#15, #16): the winery's filtration fields and the loss, as planned or a line to write on. */
function FiltrationSheet({ operation, state }: { operation: PlannedOperation; state: WineryState }) {
  const planned = operation.kind === 'rack' || operation.kind === 'blend' ? operation.input : undefined
  if (!planned?.filtration) return null
  const values = planned.filtration.fields
  const fields = wineryFields(winerySettings(state.settings), 'filtration').filter((field) => field.active || values[field.id] !== undefined)
  const loss = planned.lossVolumeL ?? 0
  return (
    <section className={styles.section}>
      <h4>{strings.filtration.filtered}</h4>
      <dl className={styles.details}>
        <FieldLines fields={fields} state={state} values={values} />
        <div>
          <dt>{loss > 0 ? p.loss : strings.batches.columns.withUnit(p.loss, 'L')}</dt>
          <dd className={loss > 0 ? undefined : styles.line}>{loss > 0 ? formatVolume(loss) : ''}</dd>
        </div>
      </dl>
    </section>
  )
}

/** The wine's number, and why it's left out when it can't be booked. */
function WineCell({ wine }: { wine: Wine }) {
  return (
    <td>
      {wine.batch?.number ?? '—'}
      {!wine.bookable && <small>{r.leftOut}</small>}
    </td>
  )
}

/**
 * A round's table on paper. Readings typed so far are filled in and the rest
 * left blank to write in; treatments show each wine's amount with a box to tick.
 */
function RoundSheet({ items, round, state }: { items?: WorkOrderFieldItem[]; round: WorkOrderRound; state: WineryState }) {
  if (round.kind === 'tanks') return <TanksSheet items={items} round={round} state={state} />
  const wines = roundWines(round, state.batches, state.vessels)
  if (round.kind === 'analysis') {
    const definitions = round.metricIds.flatMap((id) => state.analysisDefinitions.filter((item) => item.id === id))
    return (
      <section className={styles.section}>
        <h4>{r.title.analysis}</h4>
        <div className={styles.scroll}>
          <table className={styles.round}>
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
                    <td className={styles.write} key={definition.id}>
                      {wine.bookable ? round.values?.[wine.batchId]?.[definition.id] : '—'}
                    </td>
                  ))}
                  <td className={`${styles.write} ${styles.comment}`}>{wine.bookable ? round.comments?.[wine.batchId] : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )
  }
  const product = state.treatmentProducts.find((item) => item.id === round.productId)
  const unit = state.inventoryLots.find((lot) => lot.productId === round.productId && isLotUsable(lot))?.unit ?? product?.inventoryUnit ?? 'kg'
  const treated = (wine: Wine) => wine.bookable && !round.skipped?.includes(wine.batchId)
  const amount = (wine: Wine) => (product && wine.batch && treated(wine) ? roundAmount(round, wine.batch, product, unit) : undefined)
  return (
    <section className={styles.section}>
      <h4>{r.title.treatment}</h4>
      {product && <p>{roundDose(round, product)}</p>}
      <div className={styles.scroll}>
        <table className={styles.round}>
          <thead>
            <tr>
              <th scope="col">{r.tank}</th>
              <th scope="col">{r.wine}</th>
              <th scope="col">{r.volume}</th>
              <th scope="col">{r.amount(unit)}</th>
              <th scope="col">{p.roundDone}</th>
            </tr>
          </thead>
          <tbody>
            {wines.map((wine) => {
              const value = amount(wine)
              return (
                <tr key={wine.batchId}>
                  <td>{wine.vessel?.name ?? '—'}</td>
                  <WineCell wine={wine} />
                  <td>{wine.batch ? formatVolume(wine.batch.currentVolumeL) : '—'}</td>
                  <td>{value === undefined ? '—' : formatNumber(value)}</td>
                  <td>{treated(wine) ? <span aria-hidden="true" className={styles.box} /> : wine.bookable ? p.roundSkipped : '—'}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>{r.total}</td>
              <td>{formatNumber(wines.reduce((sum, wine) => sum + (amount(wine) ?? 0), 0))}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

/** An order's additions on paper (Emma 2026-12-28), by tank: each with its lot and amount, and a box to tick. */
function AdditionsSheet({ additions, state }: { additions: AdditionLine[]; state: WineryState }) {
  const rows = additions
    .map((line) => {
      const batch = state.batches.find((item) => item.id === line.batchId)
      const vessel = state.vessels.find((item) => item.id === batch?.vesselId)
      return {
        line,
        batch,
        tank: vessel ? vesselLabel(vessel) : '—',
        product: state.treatmentProducts.find((item) => item.id === line.productId),
        lot: state.inventoryLots.find((item) => item.id === line.lotId),
      }
    })
    .sort((left, right) => left.tank.localeCompare(right.tank, undefined, { numeric: true }))
  return (
    <section className={styles.section}>
      <h4>{ad.title}</h4>
      <div className={styles.scroll}>
        <table className={styles.round}>
          <thead>
            <tr>
              <th scope="col">{ad.tank}</th>
              <th scope="col">{ad.wine}</th>
              <th scope="col">{ad.product}</th>
              <th scope="col">{ad.lot}</th>
              <th scope="col">{ad.amount}</th>
              <th scope="col">{ad.dose}</th>
              <th scope="col">{p.roundDone}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ batch, line, lot, product, tank }) => (
              <tr key={line.id}>
                <td className={styles.code}>{tank}</td>
                <td className={styles.code}>{batch?.number ?? '—'}</td>
                <td>{product?.name ?? '—'}</td>
                <td className={styles.code}>{lot ? lotLabel(lot) : '—'}</td>
                <td className={styles.code}>{line.skipped ? '—' : `${formatNumber(line.quantity)} ${lot?.unit ?? product?.inventoryUnit ?? ''}`}</td>
                <td className={styles.code}>{doseText(line.dosage, line.dosageUnit, product && measuresIngredient(product) ? product.ingredient : null)}</td>
                <td>
                  {line.done ? (
                    ad.doneBy(line.done.actor, formatDateTime(line.done.at))
                  ) : line.skipped ? (
                    p.roundSkipped
                  ) : (
                    <span aria-hidden="true" className={styles.box} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Section({ children, title }: { children: string; title: string }) {
  return (
    <section className={styles.section}>
      <h4>{title}</h4>
      <p>{children}</p>
    </section>
  )
}
