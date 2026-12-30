import { formatNumber } from './format'
import { lotName } from './inventory'
import {
  formatDate,
  formatDateTime,
  isAssignedTo,
  isWorkable,
  workOrderStatus,
  type CurrentUser,
} from './domain'
import { barrelStorage } from './barrels'
import { sgWords, type DensityWords } from './density'
import { fermentationDay, planProgress } from './fermentation'
import type {
  Batch,
  FermentationPlan,
  InventoryLot,
  SanitationRecord,
  Vessel,
  WinerySettings,
  WorkOrder,
} from './types'

export const EXPIRY_WARNING_DAYS = 60
const DAY_MS = 86_400_000

export type NotificationTarget =
  | { type: 'batch'; batchId: string }
  | { type: 'work-orders'; orderId?: string }
  | { type: 'lot'; lotId: string }
  | { type: 'tanks' }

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
    | 'sulfur-due'
    | 'top-up-due'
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
  /** Empty barrels' care, and where each barrel stands: its section, or its cellar. */
  barrels?: {
    records: SanitationRecord[]
    settings: Pick<WinerySettings, 'sulfurEveryWeeks' | 'topUpEveryWeeks'>
    placeOf: (vessel: Vessel) => string
  }
  /** How densities read, in the winery's unit (#6). */
  densityWords?: DensityWords
}): AppNotification[] {
  const notifications: AppNotification[] = []
  const words = input.densityWords ?? sgWords

  input.batches
    .filter(isWorkable)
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
            detail: `${batch.number} · ${words.value(progress.reading.value)} on day ${fermentationDay(
              plan.startedAt,
              Date.parse(progress.reading.observedAt),
            )}; plan ${words.value(progress.expected)}`,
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
        detail: [order.name, order.target, order.assignee].filter(Boolean).join(' · '),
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
        detail: [order.name, order.target, formatDateTime(order.scheduledAt)].filter(Boolean).join(' · '),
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
        title: `${lot.product} lot ${lotName(lot)} is low`,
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
          ? `${lot.product} lot ${lotName(lot)} has expired`
          : `${lot.product} lot ${lotName(lot)} expires ${formatDate(
              lot.expiresAt,
            )}`,
        detail: `${formatNumber(lot.currentQuantity)} ${lot.unit} in stock`,
        at: lot.expiresAt,
        target: { type: 'lot', lotId: lot.id },
      })
    }
  })

  // Empty barrels whose sulfur or holding water is due: one notice for each place and kind of care.
  if (input.barrels) {
    const { placeOf, records, settings } = input.barrels
    const groups = new Map<string, { method: 'sulfur' | 'water'; place: string; ids: string[]; last: string; dueAt: string }>()
    for (const vessel of input.vessels) {
      const storage = barrelStorage(vessel, records, settings, input.now)
      if (!storage?.due || !storage.method) continue
      const place = placeOf(vessel)
      const key = `${storage.method}:${place}`
      const group = groups.get(key) ?? { method: storage.method, place, ids: [], last: storage.last, dueAt: storage.dueAt }
      group.ids.push(vessel.id)
      if (Date.parse(storage.last) < Date.parse(group.last)) group.last = storage.last
      if (Date.parse(storage.dueAt) < Date.parse(group.dueAt)) group.dueAt = storage.dueAt
      groups.set(key, group)
    }
    for (const group of groups.values()) {
      const count = group.ids.length === 1 ? '1 barrel' : `${group.ids.length} barrels`
      const sulfur = group.method === 'sulfur'
      notifications.push({
        id: `${sulfur ? 'sulfur-due' : 'top-up-due'}:${group.place}:${[...group.ids].sort().join(',')}:${group.last}`,
        kind: sulfur ? 'sulfur-due' : 'top-up-due',
        severity: 'warning',
        title: `${sulfur ? 'Sulfur' : 'Top-up'} due for ${count} in ${group.place}`,
        detail: sulfur
          ? `Sulfur last burned ${formatDate(group.last)}.`
          : `Holding water last filled or topped up ${formatDate(group.last)}.`,
        at: group.dueAt,
        target: { type: 'tanks' },
      })
    }
  }

  return notifications.sort(
    (left, right) =>
      severityRank[left.severity] - severityRank[right.severity] ||
      (right.at ? Date.parse(right.at) : 0) - (left.at ? Date.parse(left.at) : 0),
  )
}
