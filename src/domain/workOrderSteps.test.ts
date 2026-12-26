import { describe, expect, it } from 'vitest'
import { planFiltration } from './fields'
import type { PlannedOperation, WinerySettings, WorkOrder, WorkOrderTemplate } from './types'
import {
  cancelSteps,
  draftStepTypes,
  filteringPlan,
  fittingSteps,
  openStepsOf,
  ridesOnParent,
  stepProgress,
  stepsOf,
  stepTemplateChoices,
  stepTypes,
  takesSteps,
  templateSteps,
  unfilteredPlan,
} from './workOrderSteps'

const order = (id: string, more: Partial<WorkOrder> = {}): WorkOrder => ({
  id,
  code: id.toUpperCase(),
  type: 'General',
  name: id,
  target: 'Tank A01',
  assignee: 'Maya Chen',
  assigneeInitials: 'MC',
  scheduledAt: '2026-12-24T09:00:00.000Z',
  status: 'open',
  ...more,
})
const rack: PlannedOperation = {
  kind: 'rack',
  input: { batchId: 'b', destinationVesselId: 't', lossVolumeL: 0, comment: '', occurredAt: '2026-12-24T09:00:00.000Z', confirmClean: false },
}
const template = (id: string, type: WorkOrderTemplate['type'], more: Partial<WorkOrderTemplate> = {}): WorkOrderTemplate => ({
  id,
  name: id,
  type,
  description: '',
  active: true,
  ...more,
})

describe('steps under a work order (#15)', () => {
  const parent = order('parent', { type: 'Racking', operation: rack })
  const later = order('clean', { parentId: 'parent', type: 'Cleaning', scheduledAt: '2026-12-24T11:00:00.000Z', status: 'done' })
  const sooner = order('check', { parentId: 'parent', scheduledAt: '2026-12-24T10:00:00.000Z' })
  const dropped = order('dropped', { parentId: 'parent', status: 'cancelled' })
  const orders = [parent, later, sooner, dropped, order('other')]

  it('lists an order’s steps by schedule, counting those done out of those not cancelled', () => {
    expect(stepsOf('parent', orders).map((step) => step.id)).toEqual(['dropped', 'check', 'clean'])
    expect(stepProgress('parent', orders)).toEqual({ done: 1, total: 2 })
  })

  it('takes steps only on an order that is not a step, done, or cancelled', () => {
    expect(takesSteps(parent)).toBe(true)
    expect(takesSteps(sooner)).toBe(false)
    expect(takesSteps({ ...parent, status: 'done' })).toBe(false)
    expect(takesSteps({ ...parent, status: 'cancelled' })).toBe(false)
  })

  it('offers no step that moves wine, and Filtration only once under a planned rack, split, or blend', () => {
    const moving = ['Racking', 'Splitting', 'Blending']
    expect(stepTypes(parent, orders)).toContain('Filtration')
    expect(stepTypes(parent, orders).filter((type) => moving.includes(type))).toEqual([])
    expect(stepTypes(order('job'), orders)).not.toContain('Filtration')
    expect(stepTypes({ ...parent, type: 'Filtration' }, orders)).not.toContain('Filtration')
    expect(stepTypes(parent, [...orders, order('filter', { parentId: 'parent', type: 'Filtration' })])).not.toContain('Filtration')
  })

  it('offers the same steps while an order is made, its move planned or not, and keeps those that fit a new type', () => {
    expect(draftStepTypes('Racking', [])).toEqual(stepTypes({ ...parent, id: 'new' }, orders))
    expect(draftStepTypes('Racking', [{ type: 'Filtration' }])).not.toContain('Filtration')
    expect(draftStepTypes('General', [])).not.toContain('Filtration')
    const steps = [{ type: 'Filtration' as const, name: 'a' }, { type: 'Cleaning' as const, name: 'b' }, { type: 'Filtration' as const, name: 'c' }]
    expect(fittingSteps('Splitting', steps).map((step) => step.name)).toEqual(['a', 'b'])
    expect(fittingSteps('General', steps).map((step) => step.name)).toEqual(['b'])
  })

  it('lets a template bring templates as steps that bring none themselves, Filtration only under a move', () => {
    const filtration = template('filtration', 'Filtration')
    const clean = template('clean', 'Cleaning')
    const bringing = template('bringing', 'General', { stepTemplateIds: ['clean'] })
    const templates = [filtration, clean, bringing, template('rack', 'Racking')]
    expect(stepTemplateChoices(template('rack', 'Racking'), templates).map((item) => item.id)).toEqual(['filtration', 'clean'])
    expect(stepTemplateChoices(clean, templates).map((item) => item.id)).toEqual([])
    // An order made from one gets them in its order, leaving out any deleted since.
    expect(templateSteps({ stepTemplateIds: ['clean', 'gone', 'filtration'] }, templates)).toEqual([
      { templateId: 'clean', type: 'Cleaning', name: 'clean' },
      { templateId: 'filtration', type: 'Filtration', name: 'filtration' },
    ])
  })

  it('cancels an order’s unfinished steps with it, leaving those done and other orders', () => {
    const blocked = order('blocked', { parentId: 'parent', status: 'blocked', blockedReason: 'Pump' })
    const after = cancelSteps('parent', [...orders, blocked], { at: '2026-12-24T12:00:00.000Z', comment: 'Cancelled with PARENT' })
    expect(after.map((item) => [item.id, item.status])).toEqual([
      ['parent', 'open'],
      ['clean', 'done'],
      ['check', 'cancelled'],
      ['dropped', 'cancelled'],
      ['other', 'open'],
      ['blocked', 'cancelled'],
    ])
    expect(after.find((item) => item.id === 'check')?.history?.at(-1)).toMatchObject({ status: 'cancelled', comment: 'Cancelled with PARENT' })
  })

  it('once an order is done, marks along only open steps with nothing of their own left, naming why the rest stay open', () => {
    const settings: Pick<WinerySettings, 'fields'> = {
      fields: [{ id: 'rinse', target: 'work-order', label: 'Rinse', type: 'step', active: true }],
    }
    const step = (id: string, more: Partial<WorkOrder> = {}) => order(id, { parentId: 'parent', ...more })
    const result = openStepsOf(
      'parent',
      [
        parent,
        step('sweep'),
        step('stuck', { status: 'blocked', blockedReason: 'No caustic' }),
        step('rinse', { items: [{ fieldId: 'rinse', required: true }] }),
        step('rinsed', { items: [{ fieldId: 'rinse', required: true }], fields: { rinse: true } }),
        step('top-up', {
          type: 'Volume change',
          operation: { kind: 'volume', input: { batchId: 'b', newVolumeL: 900, comment: '', occurredAt: '2026-12-24T09:00:00.000Z' } },
        }),
        step('measure', { type: 'Analysis', batchId: 'b' }),
        step('filter', { type: 'Filtration' }),
        step('finished', { status: 'done' }),
        step('dropped', { status: 'cancelled' }),
      ],
      settings,
    )
    expect(result.along.map((item) => item.id)).toEqual(['sweep', 'rinsed'])
    expect(result.staying.map(({ step, hold }) => [step.id, hold])).toEqual([
      ['stuck', { kind: 'blocked', reason: 'No caustic' }],
      ['rinse', { kind: 'fields', missing: ['Rinse'] }],
      ['top-up', { kind: 'finalize' }],
      ['measure', { kind: 'finalize' }],
    ])
  })

  it('ticks Filtered in a move’s plan for a Filtration step, keeping or taking its values, and unticks it', () => {
    const ticked = filteringPlan(rack)
    expect(planFiltration(ticked)).toEqual({ fields: {} })
    const filled = filteringPlan(ticked, { grade: 'K150' })
    expect(planFiltration(filled)).toEqual({ fields: { grade: 'K150' } })
    expect(planFiltration(filteringPlan(filled))).toEqual({ fields: { grade: 'K150' } })
    expect(planFiltration(unfilteredPlan(filled))).toBeUndefined()
    expect(ridesOnParent({ type: 'Filtration', parentId: 'parent' })).toBe(true)
    expect(ridesOnParent({ type: 'Filtration' })).toBe(false)
  })
})
