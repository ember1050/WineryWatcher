import { useEffect } from 'react'
import { formatDateTime, workOrderStatus, workOrderStatusLabel } from '../../domain/domain'
import { formatNumber, formatVolume } from '../../domain/format'
import { isLotUsable } from '../../domain/inventory'
import { measurementHeading, roundAmount, roundDose, roundWines } from '../../domain/rounds'
import type { WorkOrder, WorkOrderRound } from '../../domain/types'
import type { WineryState } from '../../storage/wineryData'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { describeOperation } from './describeOperation'
import styles from './PrintOrdersDialog.module.css'

const p = strings.print
const r = strings.workOrders.round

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
        {orders.map((order) => (
          <OrderSheet key={order.id} now={now} order={order} state={state} />
        ))}
      </div>
    </Dialog>
  )
}

function OrderSheet({ now, order, state }: { now: number; order: WorkOrder; state: WineryState }) {
  const productId =
    order.operation?.kind === 'treatment' ? order.operation.input.productId : order.round?.kind === 'treatment' ? order.round.productId : undefined
  const product = productId ? state.treatmentProducts.find((item) => item.id === productId) : undefined
  // A treatment round's lot is chosen when it's booked, so the paper asks which was used.
  const signoff = order.round?.kind === 'treatment' ? [p.doneBy, p.doneAt, r.lot, p.notes] : [p.doneBy, p.doneAt, p.notes]
  const details: Array<[string, string]> = [
    [p.type, order.type],
    [p.target, order.target],
    [p.assignee, order.assignee],
    [p.scheduled, formatDateTime(order.scheduledAt)],
    [p.status, workOrderStatusLabel(workOrderStatus(order, now))],
  ]
  if (order.estimatedMinutes !== undefined) details.push([p.estimate, p.minutes(order.estimatedMinutes)])
  if (order.workedMinutes !== undefined) details.push([p.worked, p.minutes(order.workedMinutes)])
  return (
    <article className={styles.order}>
      <h3 className={styles.title}>{p.heading(order.code, order.name)}</h3>
      <dl className={styles.details}>
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {order.operation && <Section title={strings.workOrders.planned}>{describeOperation(order.operation, state)}</Section>}
      {order.round && <RoundSheet round={order.round} state={state} />}
      {order.comment && <Section title={p.description}>{order.comment}</Section>}
      {product?.procedure && <Section title={product.procedureName || p.procedure}>{product.procedure}</Section>}
      {product?.documents && product.documents.length > 0 && (
        <Section title={p.documents}>
          {product.documents.map((document) => p.document(document.name, document.url)).join('\n')}
        </Section>
      )}
      {order.links && order.links.length > 0 && (
        <Section title={strings.links.title}>{order.links.map((link) => p.document(link.name, link.url)).join('\n')}</Section>
      )}
      <div className={signoff.length > 3 ? `${styles.signoff} ${styles.signoffLot}` : styles.signoff}>
        {signoff.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </article>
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
function RoundSheet({ round, state }: { round: WorkOrderRound; state: WineryState }) {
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

function Section({ children, title }: { children: string; title: string }) {
  return (
    <section className={styles.section}>
      <h4>{title}</h4>
      <p>{children}</p>
    </section>
  )
}
