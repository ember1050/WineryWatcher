import { describe, expect, it } from 'vitest'
import { winerySettings } from '../domain/domain'
import type { TreatmentProduct, WorkOrderTemplate } from '../domain/types'
import { emptyWineryState, sampleWineryState, starterWineryState, type WineryState } from '../storage/wineryData'
import { copySetup, setupStart } from './setupCopy'

/** Ids made for copies whose own are taken here, numbered so tests can name them. */
const counter = () => {
  let next = 0
  return (name: string) => `new-${name}-${(next += 1)}`
}
const product = (id: string, name: string, more: Partial<TreatmentProduct> = {}): TreatmentProduct => ({
  id,
  name,
  type: 'Sulfur addition',
  producer: 'Laffort',
  standardDosage: 3,
  dosageUnit: 'g/hL',
  inventoryUnit: 'L',
  active: true,
  ...more,
})
const settingsOf = (state: Partial<WineryState>) => winerySettings(state.settings ?? [])

describe('copying setup from another winery (Emma 2026-12-29, 4B)', () => {
  it('copies products new here, skips those already here by name, and gives a taken id a new one', () => {
    const source = sampleWineryState()
    // The starter's metabisulfite, made a 15% bisulfite there, and a product of the source's own.
    source.treatmentProducts = source.treatmentProducts.map((item) =>
      item.id === 'product-kmeta' ? product('product-kmeta', 'Bisulfite 15', { ingredient: 'SO2', strength: 15 }) : item,
    )
    source.treatmentProducts.push(product('product-tannin', 'Tannin X', { inventoryUnit: 'kg', standardDosage: 10 }))
    const target = starterWineryState()
    const copy = copySetup(source, target, ['products'], counter())
    expect(copy.copied.products).toEqual(['Bisulfite 15', 'Tannin X'])
    expect(copy.skipped.products).toEqual(['Fermaid O', 'Go-Ferm Protect', 'Bentonite Plus'])
    const added = copy.changes.treatmentProducts?.slice(target.treatmentProducts.length)
    expect(added?.map((item) => [item.id, item.name, item.strength])).toEqual([
      ['new-Bisulfite 15-1', 'Bisulfite 15', 15],
      ['product-tannin', 'Tannin X', undefined],
    ])
    expect(copy.changes.treatmentProducts?.find((item) => item.id === 'product-kmeta')?.name).toBe('Potassium metabisulfite')
  })

  it("brings a plan's products along, pointing those already here at this winery's", () => {
    const source = sampleWineryState()
    source.treatmentProducts.push(product('product-tannin', 'Tannin X'))
    source.planTemplates[0].stages[0].additions = [
      { productId: 'product-fermaid-o', dosage: 25 },
      { productId: 'product-tannin', dosage: 10 },
    ]
    const target = emptyWineryState()
    target.treatmentProducts = [product('fermaid-here', 'Fermaid O', { inventoryUnit: 'kg' })]
    const copy = copySetup(source, target, ['plans'], counter())
    const plan = copy.changes.planTemplates?.find((item) => item.name === source.planTemplates[0].name)
    expect(plan?.stages[0].additions.map((addition) => addition.productId)).toEqual(['fermaid-here', 'product-tannin'])
    // The sample's plans also add Go-Ferm, which comes along too; Fermaid O is this winery's.
    expect(copy.copied.products).toEqual(['Tannin X', 'Go-Ferm Protect'])
    expect(copy.skipped.products).toEqual(['Fermaid O'])
    expect(copy.changes.treatmentProducts?.map((item) => item.name)).toEqual(['Fermaid O', 'Tannin X', 'Go-Ferm Protect'])
  })

  it('brings a template its fields, the list a choice takes its options from, and its steps', () => {
    const source = sampleWineryState()
    const step: WorkOrderTemplate = { id: 'template-sanitize', name: 'Sanitize', type: 'Cleaning', description: '', active: true, items: [{ fieldId: 'field-sanitizer', required: true }] }
    source.workOrderTemplates = [
      { id: 'template-main', name: 'Clean and sanitize', type: 'Cleaning', description: '', active: true, items: [{ fieldId: 'field-rinse', required: true }], stepTemplateIds: ['template-sanitize'] },
      step,
    ]
    const target = emptyWineryState()
    const copy = copySetup(source, target, ['templates'], counter())
    const settings = settingsOf(copy.changes)
    expect(copy.copied.templates).toEqual(['Clean and sanitize', 'Sanitize'])
    expect(copy.changes.workOrderTemplates?.find((item) => item.id === 'template-main')?.stepTemplateIds).toEqual(['template-sanitize'])
    expect(settings.fields?.map((field) => [field.id, field.source ?? null])).toEqual([
      ['field-rinse', null],
      ['field-sanitizer', 'list:list-sanitizer'],
    ])
    expect(settings.lists).toEqual([{ id: 'list-sanitizer', name: 'Sanitizer' }])
    expect(copy.changes.listItems?.map((item) => [item.listId, item.name])).toEqual([
      ['list-sanitizer', 'Citric acid'],
      ['list-sanitizer', 'Peracetic acid'],
      ['list-sanitizer', 'Ozone'],
    ])
  })

  it("points a treatment template's products at this winery's of those names (Emma 2026-12-30, 1A)", () => {
    const source = sampleWineryState()
    source.workOrderTemplates = source.workOrderTemplates.filter((item) => item.id === 'template-add-nutrients')
    const target = emptyWineryState()
    target.treatmentProducts = [product('fermaid-here', 'Fermaid O', { inventoryUnit: 'kg' })]
    const copy = copySetup(source, target, ['templates'], counter())
    expect(copy.changes.workOrderTemplates?.[0]?.products).toEqual([{ productId: 'fermaid-here', dosage: 25, dosageUnit: 'g/hL' }])
  })

  it("leaves out the app's own forms when both have them unchanged, and copies one deleted here as this winery's", () => {
    const source = sampleWineryState()
    const kept = copySetup(source, starterWineryState(), ['forms'], counter())
    expect(kept.copied.forms).toEqual([])
    // Fields, then lists: Sanitizer and Filter sheets are each both.
    expect(kept.skipped.forms).toEqual([
      'Pump over', 'Pumping time', 'Rinse', 'Clean with caustic', 'Rinse again', 'Sanitize', 'Drain', 'Sanitizer',
      'Filtration grade', 'Filter sheets', 'Number of sheets', 'Sanitizer', 'Filtration grades', 'Filter sheets',
    ])
    const target = starterWineryState()
    target.settings = [{ ...settingsOf(target), removedForms: ['reading-lab-panel'] }]
    const copy = copySetup(source, target, ['forms'], counter())
    const forms = settingsOf(copy.changes).forms
    expect(forms?.map((form) => [form.id, form.name])).toEqual([['new-Lab panel-1', 'Lab panel']])
    expect(settingsOf(copy.changes).removedForms).toEqual(['reading-lab-panel'])
  })

  it('takes renamed app fields only where this winery kept the name, and density whatever it is called', () => {
    const source = sampleWineryState()
    source.settings = [{ ...settingsOf(source), batchLabels: { designation: 'Weinname', grade: 'Qualität' } }]
    source.analysisDefinitions = source.analysisDefinitions.map((item) => (item.id === 'density' ? { ...item, name: 'Dichte' } : item))
    const target = starterWineryState()
    target.settings = [{ ...settingsOf(target), batchLabels: { grade: 'Grade here' } }]
    const copy = copySetup(source, target, ['forms', 'measurements'], counter())
    expect(settingsOf(copy.changes).batchLabels).toEqual({ grade: 'Grade here', designation: 'Weinname' })
    expect(copy.copied.measurements).toEqual([])
    expect(copy.skipped.measurements).toContain('Dichte')
  })

  it('starts a new winery from all of the other\'s setup, under the same ids, with no tanks, wine, or stock', () => {
    const source = sampleWineryState()
    const start = setupStart(source)
    expect(start.cellars.map((cellar) => cellar.name)).toEqual(['Main cellar'])
    expect([start.vessels, start.batches, start.inventoryLots, start.workOrders].map((items) => items.length)).toEqual([0, 0, 0, 0])
    expect(start.treatmentProducts.map((item) => item.id)).toEqual(source.treatmentProducts.map((item) => item.id))
    expect(start.workOrderTemplates.map((item) => item.id)).toEqual(source.workOrderTemplates.map((item) => item.id))
    expect(settingsOf(start).fields?.map((field) => field.id)).toEqual(settingsOf(source).fields?.map((field) => field.id))
    expect(start.listItems.map((item) => item.id)).toEqual(source.listItems.map((item) => item.id))
  })
})
