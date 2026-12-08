import { useEffect } from 'react'
import { formatDateTime, workOrderStatus, workOrderStatusLabel } from '../../domain/domain'
import type { WorkOrder } from '../../domain/types'
import type { WineryState } from '../../storage/wineryData'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { describeOperation } from './describeOperation'
import styles from './PrintOrdersDialog.module.css'

const p = strings.print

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
        <Button icon="download" onClick={() => window.print()} variant="primary">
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
  const treatment = order.operation?.kind === 'treatment' ? order.operation.input : undefined
  const product = treatment && state.treatmentProducts.find((item) => item.id === treatment.productId)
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
      <div className={styles.signoff}>
        {[p.doneBy, p.doneAt, p.notes].map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </article>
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
