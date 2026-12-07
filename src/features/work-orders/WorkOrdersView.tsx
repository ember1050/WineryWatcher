import { useState } from 'react'
import {
  finalizesOperation,
  formatDateTime,
  isAssignedTo,
  workOrderStatus,
  workOrderStatusLabel,
  type CurrentUser,
} from '../../domain/domain'
import type { WorkOrder, WorkOrderStatus } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/ui'
import type { Permissions } from '../../systems/winery'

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
  const [filter, setFilter] = useState<'all' | WorkOrderStatus>('all')
  const [mineOnly, setMineOnly] = useState(false)
  const statusOf = (order: WorkOrder) => workOrderStatus(order, now)
  const mine = allOrders.filter((order) => isAssignedTo(order, currentUser))
  const orders = mineOnly ? mine : allOrders
  // Cancelled orders have their own view, as in the guide.
  const countFor = (id: 'all' | WorkOrderStatus) =>
    id === 'all'
      ? orders.filter((order) => order.status !== 'cancelled').length
      : orders.filter((order) => statusOf(order) === id).length
  const filtered =
    filter === 'all'
      ? orders.filter((order) => order.status !== 'cancelled')
      : orders.filter((order) => statusOf(order) === filter)

  return (
    <div className="screen-stack">
      <div className="work-order-filters">
        {[
          ['all', 'All'],
          ['open', 'Open'],
          ['due', 'Due today'],
          ['overdue', 'Overdue'],
          ['blocked', 'Cannot proceed'],
          ['done', 'Done'],
          ['cancelled', 'Cancelled'],
        ].map(([id, label]) => (
          <button
            className={filter === id ? 'active' : undefined}
            key={id}
            onClick={() => setFilter(id as typeof filter)}
            type="button"
          >
            {label}
            <span>{countFor(id as 'all' | WorkOrderStatus)}</span>
          </button>
        ))}
        <button
          aria-pressed={mineOnly}
          className={`mine-filter ${mineOnly ? 'active' : ''}`}
          onClick={() => setMineOnly((value) => !value)}
          type="button"
        >
          Assigned to me
          <span>{mine.filter((order) => order.status !== 'done' && order.status !== 'cancelled').length}</span>
        </button>
      </div>
      <section className="panel work-orders-panel">
        <div className="panel-heading list-heading">
          <div>
            <p>ASSIGNED WORK</p>
            <h2>{filtered.length} work orders</h2>
          </div>
          <div className="list-tools">
            <Button
              disabled={filtered.length === 0}
              icon="download"
              onClick={() => onPrint(filtered.map((order) => order.id))}
            >
              {strings.print.list}
            </Button>
            {can.edit && (
              <button className="primary-button" onClick={onCreate} type="button">
                <Icon name="plus" size={17} />
                New work order
              </button>
            )}
          </div>
        </div>
        <div className="work-order-list">
          {filtered.length === 0 && (
            <p className="empty-list">
              {allOrders.length === 0
                ? strings.workOrders.noOrders
                : mineOnly
                  ? strings.workOrders.noneMine
                  : strings.workOrders.noneMatch}
            </p>
          )}
          {filtered.map((order) => {
            const done = order.status === 'done'
            // Orders that plan work open it to carry out, as in the order dialog.
            const finalizes = !done && finalizesOperation(order)
            return (
              <article key={order.id}>
                <span className={`order-type-icon ${statusOf(order)}`}>
                  <Icon
                    name={
                      order.type === 'Analysis'
                        ? 'flask'
                        : order.type === 'Treatment'
                          ? 'treatment'
                          : order.type === 'Cleaning'
                            ? 'spark'
                            : 'activity'
                    }
                    size={19}
                  />
                </span>
                <div className="order-main">
                  <div>
                    <span className={`order-status ${statusOf(order)}`}>
                      {workOrderStatusLabel(statusOf(order))}
                    </span>
                    <small>{order.code}</small>
                    {order.planId && <small className="order-plan-tag">Fermentation plan</small>}
                    {order.estimatedMinutes !== undefined && <small>~{order.estimatedMinutes} min</small>}
                  </div>
                  <button className="order-open" onClick={() => onOpen(order.id)} type="button">
                    {order.name}
                  </button>
                  <p>{order.target}</p>
                  {order.status === 'blocked' && order.blockedReason && (
                    <p className="order-blocked">{order.blockedReason}</p>
                  )}
                  {order.comment && <p className="order-comment">{order.comment}</p>}
                </div>
                <div className="order-assignee">
                  <span>{order.assigneeInitials}</span>
                  <div>
                    <small>Assigned to</small>
                    <strong>{order.assignee}</strong>
                  </div>
                </div>
                <div className="order-date">
                  <small>Scheduled</small>
                  <strong>{formatDateTime(order.scheduledAt)}</strong>
                </div>
                {can.edit && order.status !== 'cancelled' && (
                  <button
                    aria-label={
                      done
                        ? `Reopen ${order.name}`
                        : finalizes
                          ? strings.workOrders.finalize(order.name)
                          : `Complete ${order.name}`
                    }
                    className="work-order-toggle"
                    onClick={() => onToggle(order.id)}
                    type="button"
                  >
                    <Icon name={done ? 'activity' : 'check'} size={16} />
                    {done ? 'Reopen' : finalizes ? strings.workOrders.finalizeAction : 'Done'}
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
