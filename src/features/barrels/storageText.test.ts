import { describe, expect, it } from 'vitest'
import type { BarrelStorage } from '../../domain/barrels'
import { storageStatus } from './storageText'

// Local midday and evening, so each date reads as written in any time zone: the app shows local dates.
const at = (date: string) => new Date(`${date}T12:00:00`).toISOString()
const now = (date: string) => new Date(`${date}T18:00:00`).getTime()

describe('barrel storage status', () => {
  it('says how long ago sulfur was burned and when the next burn falls', () => {
    const storage: BarrelStorage = { method: 'sulfur', since: at('2026-03-01'), last: at('2026-03-01'), dueAt: at('2026-03-29'), due: false }
    expect(storageStatus(storage, now('2026-03-10'))).toEqual({ tone: 'kept', icon: 'sulfur', title: 'Sulfured 9 days ago', detail: 'Mar 1 · next burn Mar 29' })
  })

  it('says how overdue sulfur is once it is due, and due today on the day', () => {
    const storage: BarrelStorage = { method: 'sulfur', since: at('2026-03-01'), last: at('2026-03-01'), dueAt: at('2026-03-29'), due: true }
    expect(storageStatus(storage, now('2026-04-04'))).toMatchObject({
      tone: 'due',
      title: 'Sulfur due · burned 34 days ago',
      detail: 'Mar 1 · due since Mar 29, 6 days overdue',
    })
    expect(storageStatus(storage, now('2026-03-29')).detail).toBe('Mar 1 · due today')
  })

  it('counts holding water from its fill, with the latest top-up and the next', () => {
    const topped: BarrelStorage = { method: 'water', since: at('2026-03-01'), last: at('2026-03-15'), dueAt: at('2026-04-05'), due: false }
    expect(storageStatus(topped, now('2026-03-31'))).toEqual({
      tone: 'kept',
      icon: 'water',
      title: 'In holding water · 30 days',
      detail: 'Filled Mar 1 · topped up Mar 15 · next top-up Apr 5',
    })
    const filled: BarrelStorage = { ...topped, last: topped.since, dueAt: at('2026-03-22'), due: true }
    expect(storageStatus(filled, now('2026-03-23'))).toMatchObject({
      tone: 'due',
      title: 'Top-up due · in holding water 22 days',
      detail: 'Filled Mar 1 · due since Mar 22, 1 day overdue',
    })
  })

  it('warns when an empty barrel has no storage care, or when how it is kept is unknown', () => {
    expect(storageStatus(null, now('2026-03-10'))).toMatchObject({ tone: 'none', icon: 'alert', title: 'No storage care recorded' })
    const unknown: BarrelStorage = { method: null, since: at('2026-03-01'), last: at('2026-03-01'), dueAt: at('2026-03-29'), due: false }
    expect(storageStatus(unknown, now('2026-03-02'))).toMatchObject({
      tone: 'kept',
      icon: 'alert',
      title: 'In storage · 1 day',
      detail: "How it's kept isn't recorded · next care Mar 29",
    })
  })
})
