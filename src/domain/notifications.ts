import { formatNumber } from './format'
import {
  formatDate,
  formatDateTime,
  isAssignedTo,
  workOrderStatus,
  type CurrentUser,
} from './domain'
import { fermentationDay, planProgress } from './fermentation'
import type {
  Batch,
  FermentationPlan,
  InventoryLot,
  Vessel,
  WorkOrder,
} from './types'

export const EXPIRY_WARNING_DAYS = 60
const DAY_MS = 86_400_000

export type NotificationTarget =
  | { type: 'batch'; batchId: string }
  | { type: 'work-orders'; orderId?: string }
  | { type: 'lot'; lotId: string }

export interface AppNotification {
  /** Stable while the condition is unchanged, so read state survives reloads. */
  id: string
  kind:
    | 'behind-plan'
    | 'temperature'
    | 'overdue'
    | 'assigned'
    | 'low-stock'
    | 'expiring'
  severity: 'critical' | 'warning' | 'info'
  title: string
  detail: string
  at?: string
  target: NotificationTarget
}

const severityRank = { critical: 0, warning: 1, info: 2 }

export function deriveNotifications(input: {
  batches: Batch[]
  vessels: Vessel[]
  workOrders: WorkOrder[]
  plans: FermentationPlan[]
  lots: InventoryLot[]
  now: number
  currentUser: CurrentUser
}): AppNotification[] {
  const notifications: AppNotification[] = []

  input.batches
    .filter((batch) => batch.status === 'active')
    .forEach((batch) => {
      const vessel = input.vessels.find((item) => item.id === batch.vesselId)
      const label = vessel ? `Tank ${vessel.name}` : batch.number
      const plan = input.plans.find(
        (item) => item.batchId === batch.id && item.status === 'active',
      )
      if (plan) {
        const progress = planProgress(plan, batch.observations, input.now)
        if (
          progress.state === 'behind' &&
          progress.reading &&
          progress.expected !== null
        ) {
          notifications.push({
            id: `behind-plan:${plan.id}:${progress.reading.id}`,
            kind: 'behind-plan',
            severity: 'critical',
            title: `${label}: fermentation behind plan`,
            detail: `${batch.number} · ${progress.reading.value.toFixed(
              3,
            )} SG on day ${fermentationDay(
              plan.startedAt,
              Date.parse(progress.reading.observedAt),
            )}; plan ${progress.expected.toFixed(3)} SG`,
            at: progress.reading.observedAt,
            target: { type: 'batch', batchId: batch.id },
          })
        }
      }

      const current = batch.currentTemperatureC
      const target = batch.targetTemperatureC
      if (current !== null && target !== null && current > target + 2) {
        const reading = batch.observations
          .filter((observation) => observation.metricId === 'temperature')
          .sort(
            (left, right) =>
              Date.parse(right.observedAt) - Date.parse(left.observedAt),
          )[0]
        notifications.push({
          id: `temperature:${batch.id}:${reading?.id ?? current}`,
          kind: 'temperature',
          severity: 'critical',
          title: `${label}: temperature above target`,
          detail: `${batch.number} · ${current.toFixed(
            1,
          )} °C recorded, target ${target.toFixed(1)} °C`,
          at: reading?.observedAt ?? batch.updatedAt,
          target: { type: 'batch', batchId: batch.id },
        })
      }
    })

  input.workOrders.forEach((order) => {
    const status = workOrderStatus(order, input.now)
    if (status === 'overdue') {
      notifications.push({
        id: `overdue:${order.id}:${order.scheduledAt}`,
        kind: 'overdue',
        severity: 'warning',
        title: `${order.code} is overdue`,
        detail: `${order.name} · ${order.target} · ${order.assignee}`,
        at: order.scheduledAt,
        target: { type: 'work-orders', orderId: order.id },
      })
    } else if (
      (status === 'open' || status === 'due') &&
      isAssignedTo(order, input.currentUser) &&
      order.createdBy !== input.currentUser.name
    ) {
      notifications.push({
        id: `assigned:${order.id}`,
        kind: 'assigned',
        severity: 'info',
        title: `Assigned to you: ${order.code}`,
        detail: `${order.name} · ${order.target} · ${formatDateTime(
          order.scheduledAt,
        )}`,
        at: order.scheduledAt,
        target: { type: 'work-orders', orderId: order.id },
      })
    }
  })

  input.lots.forEach((lot) => {
    if (lot.closedAt) return
    if (lot.currentQuantity <= lot.lowStockAt) {
      notifications.push({
        id: `low-stock:${lot.id}`,
        kind: 'low-stock',
        severity: 'warning',
        title: `${lot.product} lot ${lot.lotNumber} is low`,
        detail: `${formatNumber(lot.currentQuantity)} ${lot.unit} left; reorder level ${formatNumber(lot.lowStockAt)} ${lot.unit}`,
        target: { type: 'lot', lotId: lot.id },
      })
    }
    const expiresAt = Date.parse(lot.expiresAt)
    if (
      lot.currentQuantity > 0 &&
      expiresAt - input.now <= EXPIRY_WARNING_DAYS * DAY_MS
    ) {
      const expired = expiresAt <= input.now
      notifications.push({
        id: `expiring:${lot.id}:${expired ? 'expired' : 'soon'}`,
        kind: 'expiring',
        severity: expired ? 'critical' : 'warning',
        title: expired
          ? `${lot.product} lot ${lot.lotNumber} has expired`
          : `${lot.product} lot ${lot.lotNumber} expires ${formatDate(
              lot.expiresAt,
            )}`,
        detail: `${formatNumber(lot.currentQuantity)} ${lot.unit} in stock`,
        at: lot.expiresAt,
        target: { type: 'lot', lotId: lot.id },
      })
    }
  })

  return notifications.sort(
    (left, right) =>
      severityRank[left.severity] - severityRank[right.severity] ||
      (right.at ? Date.parse(right.at) : 0) - (left.at ? Date.parse(left.at) : 0),
  )
}
