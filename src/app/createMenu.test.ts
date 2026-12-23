import { describe, expect, it } from 'vitest'
import { createActions, type CreatePlace } from './createMenu'

const owner = (place: Partial<CreatePlace>): CreatePlace => ({ view: 'cellar', canManage: true, cellarHasTanks: true, ...place })

describe('the + menu', () => {
  it("suggests each screen's likeliest action first, and lists it only there", () => {
    const suggested = (place: Partial<CreatePlace>) => createActions(owner(place)).suggested
    expect([
      suggested({ view: 'cellar' }),
      suggested({ view: 'vessels' }),
      suggested({ view: 'batches' }),
      suggested({ view: 'work-orders' }),
      suggested({ view: 'treatments' }),
      suggested({ view: 'settings' }),
    ]).toEqual(['start', 'start', 'start', 'work-order', 'receive-stock', undefined])
    const onWorkOrders = createActions(owner({ view: 'work-orders' }))
    expect(onWorkOrders.fresh).toEqual(['start', 'receive-stock', 'tank'])
  })

  it('suggests adding a tank to a cellar without any, for owners only', () => {
    expect(createActions(owner({ cellarHasTanks: false })).suggested).toBe('tank')
    const worker = createActions(owner({ canManage: false, cellarHasTanks: false }))
    expect(worker.suggested).toBe('start')
    expect(worker.fresh).not.toContain('tank')
  })

  it("acts on an open batch: a reading first, racking only when it's in a tank, nothing for a finished one", () => {
    const inTank = createActions(owner({ view: 'batches', batch: { active: true, inTank: true } }))
    expect(inTank.suggested).toBe('reading')
    expect(inTank.forBatch).toEqual(['treatment', 'rack', 'split', 'blend', 'volume', 'finish'])
    expect(createActions(owner({ view: 'batches', batch: { active: true, inTank: false } })).forBatch).toContain('put-in')
    const finished = createActions(owner({ view: 'batches', batch: { active: false, inTank: false } }))
    expect([finished.suggested, finished.forBatch]).toEqual([undefined, []])
  })
})
