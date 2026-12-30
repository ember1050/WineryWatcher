import { useState } from 'react'
import {
  awaitsBooking,
  finalizesOperation,
  formatDateTime,
  isAssignedTo,
  winerySettings,
  workOrderStatus,
  workOrderStatusLabel,
  type CurrentUser,
} from '../../domain/domain'
import { wineryFields, type ChoiceLists } from '../../domain/fields'
import { stepProgress } from '../../domain/workOrderSteps'
import { underParents } from '../../ui/tableFilter'
import { fieldColumn } from '../batches/batchColumns'
import type { WorkOrder, WorkOrderBuiltIn, WorkOrderStatus } from '../../domain/types'
import { phoneLayout, useMediaQuery } from '../../lib/useMediaQuery'
import { strings } from '../../strings'
import { workOrderLabel } from '../../systems/fields'
import { useWinery, type Permissions } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { DataTable, type Column } from '../../ui/DataTable'
import { Icon, type IconName } from '../../ui/ui'
import styles from './WorkOrdersView.module.css'

const w = strings.workOrders.list
const c = strings.workOrders.columns
// Cancelled orders have their own view, as in the guide.
const filters: Array<'all' | WorkOrderStatus> = ['all', 'open', 'due', 'overdue', 'blocked', 'done', 'cancelled']

const typeIcon = ({ type }: WorkOrder): IconName =>
  type === 'Analysis' ? 'flask' : type === 'Treatment' ? 'treatment' : type === 'Cleaning' ? 'spark' : 'activity'

/** Work orders by status: a table to sort, choose, print, and export on a computer, cards on a phone. */
export function WorkOrdersView({
  can,
  currentUser,
  now,
  onCreate,
  onOpen,
  onPrint,
  onToggle,
  orders: allOrders,
}: {
  can: Permissions
  currentUser: CurrentUser
  now: number
  onCreate: () => void
  onOpen: (orderId: string) => void
  onPrint: (orderIds: string[]) => void
  onToggle: (orderId: string) => void
  orders: WorkOrder[]
}) {
  const phone = useMediaQuery(phoneLayout)
  const { state } = useWinery().data
  // What the winery calls the app's work-order fields, where it renamed them (#15).
  const label = (key: WorkOrderBuiltIn, own?: string) => workOrderLabel(winerySettings(state.settings), key, own)
  const lists: ChoiceLists = {
    categories: state.categories,
    varieties: state.varieties,
    qualityGrades: state.qualityGrades,
    cellars: state.cellars,
    treatmentProducts: state.treatmentProducts,
    listItems: state.listItems,
  }
  const [filter, setFilter] = useState<'all' | WorkOrderStatus>('all')
  const [mineOnly, setMineOnly] = useState(false)
  const statusOf = (order: WorkOrder) => workOrderStatus(order, now)
  const mine = allOrders.filter((order) => isAssignedTo(order, currentUser))
  const orders = mineOnly ? mine : allOrders
  const inView = (id: 'all' | WorkOrderStatus) =>
    id === 'all' ? orders.filter((order) => order.status !== 'cancelled') : orders.filter((order) => statusOf(order) === id)
  const filtered = inView(filter)
  const codeOf = new Map(allOrders.map((order) => [order.id, order.code]))
  const s = strings.workOrders.steps
  /** How far an order's steps are (#15), or which order a step is part of. */
  const stepsNote = (order: WorkOrder) => {
    const { done, total } = stepProgress(order.id, allOrders)
    if (total > 0) return <small className={styles.steps}>{s.progress(done, total)}</small>
    const parent = order.parentId && codeOf.get(order.parentId)
    return parent ? <small className={styles.steps}>{s.stepOf(parent)}</small> : null
  }
  // On a phone, steps follow their order too, set in under it.
  const cards = underParents(filtered, (order) => order.id, (order) => order.parentId)
  const shownIds = new Set(filtered.map((order) => order.id))
  const empty = allOrders.length === 0 ? strings.workOrders.noOrders : mineOnly ? strings.workOrders.noneMine : strings.workOrders.noneMatch

  // Done, Finalize, or Reopen, the same in a card or a table row.
  const toggle = (order: WorkOrder) => {
    if (!can.edit || order.status === 'cancelled') return null
    const done = order.status === 'done'
    // Orders that plan work open it to carry out, as in the order dialog; a round to save opens to fill in its table.
    const finalizes = !done && (finalizesOperation(order) || awaitsBooking(order))
    return (
      <button
        aria-label={done ? w.reopenLabel(order.name) : finalizes ? strings.workOrders.finalize(order.name) : w.complete(order.name)}
        className="work-order-toggle"
        onClick={() => onToggle(order.id)}
        type="button"
      >
        <Icon name={done ? 'undo' : 'check'} size={16} />
        {done ? w.reopen : finalizes ? strings.workOrders.finalizeAction : w.done}
      </button>
    )
  }
  const status = (order: WorkOrder) => (
    <span className={`order-status ${statusOf(order)}`}>{workOrderStatusLabel(statusOf(order))}</span>
  )
  const columns: Column<WorkOrder>[] = [
    {
      id: 'status',
      label: c.status,
      value: (order) => workOrderStatusLabel(statusOf(order)),
      render: (order) => (
        <div className={styles.status}>
          {status(order)}
          {order.status === 'blocked' && order.blockedReason && (
            <small className={`order-blocked ${styles.reason}`}>{order.blockedReason}</small>
          )}
        </div>
      ),
      filter: 'choice',
    },
    { id: 'code', label: c.code, value: (order) => order.code },
    {
      id: 'name',
      label: label('name', c.name),
      value: (order) => order.name,
      render: (order) => (
        <div className={styles.name}>
          <button className="table-link order-open" onClick={() => onOpen(order.id)} type="button">
            <strong>{order.name}</strong>
          </button>
          {order.planId && <small className="order-plan-tag">{w.fromPlan}</small>}
          {stepsNote(order)}
        </div>
      ),
    },
    { id: 'type', label: label('type', c.type), value: (order) => order.type, filter: 'choice' },
    { id: 'target', label: label('target', c.target), value: (order) => order.target },
    { id: 'assignee', label: label('assignee', c.assignee), value: (order) => order.assignee, filter: 'choice' },
    {
      id: 'scheduled',
      label: label('scheduled', c.scheduled),
      value: (order) => new Date(order.scheduledAt),
      render: (order) => formatDateTime(order.scheduledAt),
    },
    { id: 'estimate', label: label('estimate', c.estimate), value: (order) => order.estimatedMinutes, hidden: true },
    { id: 'worked', label: label('worked', c.worked), value: (order) => order.workedMinutes, hidden: true },
    { id: 'description', label: label('description', c.description), value: (order) => order.comment, hidden: true },
    // The winery's work-order fields (#15), shown once chosen, each with its filter.
    ...wineryFields(winerySettings(state.settings), 'work-order').map((field) =>
      fieldColumn<WorkOrder>(field, (order) => order.fields?.[field.id], lists, true),
    ),
  ]

  return (
    <div className="screen-stack">
      <div className="work-order-filters">
        {filters.map((id) => (
          <button className={filter === id ? 'active' : undefined} key={id} onClick={() => setFilter(id)} type="button">
            {id === 'all' ? w.all : workOrderStatusLabel(id)}
            <span>{inView(id).length}</span>
          </button>
        ))}
        <button
          aria-pressed={mineOnly}
          className={`mine-filter ${mineOnly ? 'active' : ''}`}
          onClick={() => setMineOnly((value) => !value)}
          type="button"
        >
          {w.mine}
          <span>{mine.filter((order) => order.status !== 'done' && order.status !== 'cancelled').length}</span>
        </button>
      </div>
      <section className="panel work-orders-panel">
        <div className="panel-heading list-heading">
          <div>
            <p>{w.eyebrow}</p>
            <h2>{w.count(filtered.length)}</h2>
          </div>
          <div className="list-tools">
            {phone && (
              <Button disabled={filtered.length === 0} icon="print" onClick={() => onPrint(filtered.map((order) => order.id))}>
                {strings.print.list}
              </Button>
            )}
            {can.edit && (
              <Button icon="plus" onClick={onCreate} variant="primary">
                {w.create}
              </Button>
            )}
          </div>
        </div>
        {phone ? (
          <div className="work-order-list">
            {filtered.length === 0 && <p className="empty-list">{empty}</p>}
            {cards.map((order) => (
              <article className={order.parentId && shownIds.has(order.parentId) ? styles.stepCard : undefined} key={order.id}>
                <span className={`order-type-icon ${statusOf(order)}`}>
                  <Icon name={typeIcon(order)} size={19} />
                </span>
                <div className="order-main">
                  <div>
                    {status(order)}
                    <small>{order.code}</small>
                    {order.planId && <small className="order-plan-tag">{w.fromPlan}</small>}
                    {order.estimatedMinutes !== undefined && <small>{w.minutes(order.estimatedMinutes)}</small>}
                  </div>
                  <button className="order-open" onClick={() => onOpen(order.id)} type="button">
                    {order.name}
                  </button>
                  {stepsNote(order)}
                  {order.target && <p>{order.target}</p>}
                  {order.status === 'blocked' && order.blockedReason && <p className="order-blocked">{order.blockedReason}</p>}
                  {order.comment && <p className="order-comment">{order.comment}</p>}
                </div>
                <div className="order-assignee">
                  <span>{order.assigneeInitials}</span>
                  <div>
                    <small>{label('assignee', w.assignedTo)}</small>
                    <strong>{order.assignee}</strong>
                  </div>
                </div>
                <div className="order-date">
                  <small>{label('scheduled', w.scheduled)}</small>
                  <strong>{formatDateTime(order.scheduledAt)}</strong>
                </div>
                {toggle(order)}
              </article>
            ))}
          </div>
        ) : (
          <DataTable
            actions={can.edit ? toggle : undefined}
            columns={columns}
            empty={empty}
            id="work-orders"
            // Filters and selections belong to one view; switching starts afresh.
            key={`${filter}-${mineOnly}`}
            label={w.label}
            parentKey={(order) => order.parentId}
            rowKey={(order) => order.id}
            rowLabel={(order) => `${order.code} ${order.name}`}
            rows={filtered}
            tools={(rows, selected) => (
              <Button disabled={rows.length === 0} icon="print" onClick={() => onPrint(rows.map((order) => order.id))} size="small">
                {selected ? w.printSelected(rows.length) : strings.print.list}
              </Button>
            )}
          />
        )}
      </section>
    </div>
  )
}
