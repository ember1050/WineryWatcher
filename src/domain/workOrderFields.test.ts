import { describe, expect, it } from 'vitest'
import { winerySettings } from './domain'
import { choiceOptions, fieldInUse, fieldTypesFor, formValues, listItemInUse, sourceList, valueFromDraft, wineryFields } from './fields'
import { wineryForms } from './forms'
import type { FieldDefinition, PlannedOperation, WorkOrder } from './types'
import { orderFieldRows, unfinishedFields } from './workOrderFields'
import { sampleWineryState, starterWineryState } from '../storage/wineryData'
import { saveWorkOrderTemplate } from '../systems/definitions'

const step = (id: string, label: string, active = true): FieldDefinition => ({ id, target: 'work-order', label, type: 'step', active })
const minutes: FieldDefinition = { id: 'minutes', target: 'work-order', label: 'Minutes', type: 'number', active: true }
const notes: FieldDefinition = { id: 'notes', target: 'work-order', label: 'Notes', type: 'text', active: true }
const fields = [step('rinse', 'Rinse'), step('sanitize', 'Sanitize'), minutes, notes, step('old', 'Old step', false)]
const settings = { fields }

describe('work-order fields (#15)', () => {
  it('offers checklist steps on work orders only', () => {
    expect(fieldTypesFor('work-order')).toEqual(['step', 'text', 'number', 'choice', 'date', 'yes-no'])
    expect(fieldTypesFor('batch')).not.toContain('step')
    expect(fieldTypesFor('filtration')).not.toContain('step')
  })

  it('counts a step as done only once ticked', () => {
    expect(valueFromDraft(step('rinse', 'Rinse'), 'yes')).toBe(true)
    expect(valueFromDraft(step('rinse', 'Rinse'), 'no')).toBeUndefined()
    expect(valueFromDraft(step('rinse', 'Rinse'), '')).toBeUndefined()
    expect(formValues([{ field: step('rinse', 'Rinse'), required: true }], { rinse: 'no' }).missing).toEqual(['Rinse'])
  })

  it("lists an order's fields in its order, leaving out ones deleted, and ones turned off unless filled in", () => {
    const items = [
      { fieldId: 'notes', required: false },
      { fieldId: 'gone', required: true },
      { fieldId: 'rinse', required: true },
      { fieldId: 'old', required: true },
    ]
    expect(orderFieldRows(items, settings).map((row) => row.field.id)).toEqual(['notes', 'rinse'])
    expect(orderFieldRows(items, settings, { old: true }).map((row) => row.field.id)).toEqual(['notes', 'rinse', 'old'])
  })

  it('says what must be done before an order can be finished: required fields and steps, not optional ones', () => {
    const order: Pick<WorkOrder, 'items' | 'fields'> = {
      items: [
        { fieldId: 'rinse', required: true },
        { fieldId: 'sanitize', required: false },
        { fieldId: 'minutes', required: true },
        { fieldId: 'notes', required: false },
        { fieldId: 'old', required: true },
      ],
      fields: {},
    }
    expect(unfinishedFields(order, settings)).toEqual(['Rinse', 'Minutes'])
    expect(unfinishedFields({ ...order, fields: { rinse: true, minutes: 10 } }, settings)).toEqual([])
    expect(unfinishedFields({ items: undefined, fields: undefined }, settings)).toEqual([])
  })

  it("counts a work order's value as the field being in use", () => {
    expect(fieldInUse('minutes', [], [{ fields: { minutes: 10 } }])).toBe(true)
    expect(fieldInUse('minutes', [], [{ fields: {} }])).toBe(false)
  })

  it("counts a planned move's filtration as its fields and options in use (#16)", () => {
    const settings = { fields: [{ id: 'grade', target: 'filtration', label: 'Filtration grade', type: 'choice', source: 'list:grades', active: true }] satisfies FieldDefinition[] }
    const input = { batchId: 'b', destinationVesselId: 't', lossVolumeL: 0, comment: '', occurredAt: '2026-12-24T09:00:00.000Z', confirmClean: false }
    const operation: PlannedOperation = { kind: 'rack', input: { ...input, filtration: { fields: { grade: 'fine' } } } }
    const planned = [{ fields: undefined, round: undefined, operation }]
    expect(fieldInUse('grade', [], planned)).toBe(true)
    expect(listItemInUse({ id: 'fine', listId: 'grades' }, settings, [], planned)).toBe(true)
    expect(listItemInUse({ id: 'coarse', listId: 'grades' }, settings, [], planned)).toBe(false)
  })
})

describe('saving a work-order template (#15)', () => {
  const context = { actor: 'Tester', at: '2026-05-01T10:00:00.000Z' }
  const state = sampleWineryState()
  const withFields = { ...state, settings: [{ ...winerySettings(state.settings), fields }] }
  const [template] = state.workOrderTemplates
  const input = { id: template.id, name: template.name, type: template.type, estimate: '', description: template.description }

  it('saves the fields asked for, each once and only work-order fields that exist, and the reading set', () => {
    const items = [
      { fieldId: 'rinse', required: true },
      { fieldId: 'rinse', required: false },
      { fieldId: 'missing', required: true },
      { fieldId: 'notes', required: false },
    ]
    const saved = saveWorkOrderTemplate(withFields, { ...input, items, readingSetId: 'lab-panel' }, context).changes.workOrderTemplates?.find((item) => item.id === template.id)
    expect(saved?.items).toEqual([
      { fieldId: 'rinse', required: true },
      { fieldId: 'notes', required: false },
    ])
    expect(saved?.readingSetId).toBe('lab-panel')
    const cleared = saveWorkOrderTemplate({ ...withFields, workOrderTemplates: [saved!] }, { ...input, readingSetId: '' }, context).changes.workOrderTemplates?.[0]
    expect(cleared?.readingSetId).toBeUndefined()
  })

  it('keeps one order for several tanks only for general work and cleanings', () => {
    const saved = (type: WorkOrder['type']) =>
      saveWorkOrderTemplate(withFields, { ...input, type, severalTanks: true }, context).changes.workOrderTemplates?.find((item) => item.id === template.id)
    expect(saved('Cleaning')?.severalTanks).toBe(true)
    expect(saved('General')?.severalTanks).toBe(true)
    expect(saved('Analysis')?.severalTanks).toBeUndefined()
  })

  it('keeps what it was not given, and what a later version of the app added', () => {
    const later = { ...template, items: [{ fieldId: 'notes', required: true }], readingSetId: 'lab-panel', childTemplates: ['x'] }
    const saved = saveWorkOrderTemplate({ ...withFields, workOrderTemplates: [later] }, { ...input, name: 'Renamed' }, context).changes.workOrderTemplates?.[0]
    expect(saved).toMatchObject({ name: 'Renamed', items: [{ fieldId: 'notes', required: true }], readingSetId: 'lab-panel', childTemplates: ['x'] })
  })
})

describe('the work-order fields a winery starts with (#15)', () => {
  it.each([
    ['the demo', sampleWineryState()],
    ['a new winery', starterWineryState()],
  ])('%s has every field, list, reading set, product, and step template its templates ask for', (_, state) => {
    const settings = winerySettings(state.settings)
    const fieldIds = wineryFields(settings, 'work-order').map((field) => field.id)
    const asked = state.workOrderTemplates.flatMap((template) => (template.items ?? []).map((item) => item.fieldId))
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.filter((id) => !fieldIds.includes(id))).toEqual([])
    const setIds = wineryForms(settings, 'reading').map((set) => set.id)
    const sets = state.workOrderTemplates.flatMap((template) => (template.readingSetId ? [template.readingSetId] : []))
    expect(sets).toEqual(['reading-lab-panel', 'reading-fermentation-check'])
    expect(sets.filter((id) => !setIds.includes(id))).toEqual([])
    // A treatment's products (Emma 2026-12-30, 1A).
    const products = state.workOrderTemplates.flatMap((template) => (template.products ?? []).map((row) => row.productId))
    expect(products).toEqual(['product-fermaid-o'])
    expect(products.filter((id) => !state.treatmentProducts.some((product) => product.id === id && product.active))).toEqual([])
    const steps = state.workOrderTemplates.flatMap((template) => template.stepTemplateIds ?? [])
    expect(steps).toEqual(['template-filtration'])
    expect(steps.filter((id) => !state.workOrderTemplates.some((template) => template.id === id))).toEqual([])
    // Each choice field it starts with, a filtration's too (#16), draws on a list it has, with options.
    for (const field of (settings.fields ?? []).filter((item) => item.type === 'choice')) {
      expect(settings.lists?.map((list) => list.id)).toContain(sourceList(field.source))
      expect(choiceOptions(field.source, state).length).toBeGreaterThan(0)
    }
    const sanitizer = wineryFields(settings, 'work-order').find((field) => field.type === 'choice')
    expect(settings.lists?.map((list) => list.id)).toContain(sourceList(sanitizer?.source))
    expect(choiceOptions(sanitizer?.source, state).map((option) => option.name)).toEqual(['Citric acid', 'Peracetic acid', 'Ozone'])
  })
})
