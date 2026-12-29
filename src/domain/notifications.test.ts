import { describe, expect, it } from 'vitest'
import {
  initialBatches,
  initialFermentationPlans,
  initialInventoryLots,
  initialVessels,
  initialWorkOrders,
} from '../storage/sampleData'
import { deriveNotifications } from './notifications'
import type { SanitationRecord, Vessel, WorkOrder } from './types'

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

  it('groups due barrel care by section and kind', () => {
    // Local times, so the dates in each notice read as written in any time zone: the app shows local dates.
    const local = (time: string) => new Date(time).toISOString()
    const barrel = (id: string, section: string): Vessel => ({
      id,
      cellarId: 'c',
      name: id,
      description: section,
      tankType: 'barrel',
      capacityL: 225,
      cleanliness: 'stored',
      lastSanitizedAt: '2026-01-01T00:00:00.000Z',
    })
    const record = (vesselId: string, at: string, kind: SanitationRecord['kind']): SanitationRecord => ({
      id: `${vesselId}-${at}`,
      vesselId,
      at,
      by: 'Maya',
      kind,
    })
    const vessels = [barrel('b1', 'B1'), barrel('b2', 'B1'), barrel('b3', 'B1'), barrel('b4', 'B1'), barrel('b5', 'B2')]
    const records = [
      record('b1', local('2026-03-01T09:00'), 'sulfured'),
      record('b2', local('2026-03-03T09:00'), 'sulfured'),
      record('b3', local('2026-03-20T09:00'), 'sulfured'),
      record('b4', local('2026-03-05T09:00'), 'holding-water'),
      record('b5', local('2026-03-02T09:00'), 'sulfured'),
    ]
    const notices = deriveNotifications({
      ...base,
      vessels,
      batches: [],
      plans: [],
      lots: [],
      workOrders: [],
      now: Date.parse(local('2026-04-02T12:00')),
      barrels: { records, settings: { sulfurEveryWeeks: 4, topUpEveryWeeks: 3 }, placeOf: (vessel) => vessel.description },
    })
    expect(notices.map(({ kind, title, target }) => ({ kind, title, target }))).toEqual(
      expect.arrayContaining([
        { kind: 'sulfur-due', title: 'Sulfur due for 2 barrels in B1', target: { type: 'tanks' } },
        { kind: 'top-up-due', title: 'Top-up due for 1 barrel in B1', target: { type: 'tanks' } },
        { kind: 'sulfur-due', title: 'Sulfur due for 1 barrel in B2', target: { type: 'tanks' } },
      ]),
    )
    expect(notices).toHaveLength(3)
    expect(notices.find((notice) => notice.title.endsWith('in B1') && notice.kind === 'sulfur-due')?.detail).toBe(
      'Sulfur last burned Mar 1, 2026.',
    )
  })
})
