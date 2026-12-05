import { describe, expect, it } from 'vitest'
import {
  initialBatches,
  initialFermentationPlans,
  initialInventoryLots,
  initialVessels,
  initialWorkOrders,
} from '../storage/sampleData'
import { deriveNotifications } from './notifications'
import type { WorkOrder } from './types'

describe('deriveNotifications', () => {
  const base = {
    batches: initialBatches,
    vessels: initialVessels,
    plans: initialFermentationPlans,
    lots: initialInventoryLots,
    now: Date.now(),
    currentUser: { name: 'Emma Pinnell' },
  }

  it('reports the demo winery conditions that need attention', () => {
    const kinds = deriveNotifications({ ...base, workOrders: initialWorkOrders }).map(
      (notification) => notification.kind,
    )
    expect(kinds).toEqual(
      expect.arrayContaining(['behind-plan', 'temperature', 'overdue', 'low-stock']),
    )
    expect(kinds.indexOf('behind-plan')).toBeLessThan(kinds.indexOf('low-stock'))
  })

  it('leaves closed lots out of stock alerts', () => {
    const closed = initialInventoryLots.map((lot) => ({ ...lot, closedAt: '2026-01-01T00:00:00.000Z' }))
    const kinds = deriveNotifications({ ...base, lots: closed, workOrders: [] }).map((notification) => notification.kind)
    expect(kinds).not.toContain('low-stock')
    expect(kinds).not.toContain('expiring')
  })

  it('reports work assigned by someone else, not self-assigned work', () => {
    const order: WorkOrder = {
      ...initialWorkOrders[0],
      id: 'wo-assigned',
      assignee: 'Emma Pinnell',
      scheduledAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      status: 'open',
      createdBy: 'Luca Moretti',
    }
    const assigned = (createdBy: string) =>
      deriveNotifications({ ...base, workOrders: [{ ...order, createdBy }] }).filter(
        (notification) => notification.kind === 'assigned',
      )
    expect(assigned('Luca Moretti')).toHaveLength(1)
    expect(assigned('Emma Pinnell')).toHaveLength(0)
  })

  it('matches shared-winery assignments by member, not by name', () => {
    const order: WorkOrder = {
      ...initialWorkOrders[0],
      id: 'wo-member',
      assignee: 'Sam',
      assigneeUserId: 'user-sam',
      scheduledAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      status: 'open',
      createdBy: 'Luca Moretti',
    }
    const assignedTo = (currentUser: { name: string; userId: string }) =>
      deriveNotifications({ ...base, currentUser, workOrders: [order] }).filter(
        (notification) => notification.kind === 'assigned',
      )
    expect(assignedTo({ name: 'Samantha Reyes', userId: 'user-sam' })).toHaveLength(1)
    expect(assignedTo({ name: 'Sam', userId: 'user-other' })).toHaveLength(0)
  })
})
