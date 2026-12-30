import { describe, expect, it } from 'vitest'
import { winerySettings } from '../domain/domain'
import { batchFormItems, batchFormRows, wineryForms } from '../domain/forms'
import { formatDate } from '../domain/format'
import { roomSize, toMeters } from '../domain/layout'
import type { BatchFormItem, FieldDefinition, FormItem, PlannedAddition, TreatmentProduct } from '../domain/types'
import { sampleWineryState, type WineryState } from '../storage/wineryData'
import {
  canDeleteItem,
  deleteAnalysisDefinition,
  deleteBatchForm,
  deleteCellar,
  deleteField,
  deleteList,
  deleteReadingSet,
  deleteSetupItem,
  moveItems,
  restoreBatchForms,
  restoreReadingSets,
  saveAnalysisDefinition,
  saveBarrelCare,
  saveBatchForm,
  saveBatchLabel,
  saveCellar,
  saveCurrency,
  saveFermentationChecks,
  saveField,
  saveLengthUnit,
  saveListItem,
  saveNumbering,
  saveProduct,
  saveReadingSet,
  saveRoom,
  saveVariety,
  toggleActive,
  toggleField,
  type FieldInput,
  type ProductInput,
  type ReadingSetInput,
  saveWorkOrderLabel,
  saveWorkOrderTemplate,
} from './definitions'
import { batchLabel, fieldValueText, workOrderLabel } from './fields'
import { CommandError, type CommandContext } from './winery'

// The commands are tried on a winery with no fields or lists of its own, not the starter work-order fields (#15).
const state: WineryState = { ...sampleWineryState(), settings: [], listItems: [] }
const context: CommandContext = { actor: 'Tester', at: '2026-05-01T10:00:00.000Z' }

describe('putting setup lists in order', () => {
  it('moves items into the order given, which an edit keeps', () => {
    const [first, second, third, ...rest] = state.varieties
    const ids = [third.id, first.id, second.id, ...rest.map((item) => item.id)]
    const moved = moveItems(state, { collection: 'varieties', ids }, context).changes.varieties ?? []
    expect(moved.map((item) => [item.id, item.position])).toEqual(ids.map((id, index) => [id, index + 1]))
    const edited = saveVariety({ ...state, varieties: moved }, { id: third.id, name: 'Renamed', abbreviation: '', categoryId: third.categoryId }, context)
    expect(edited.changes.varieties?.[0]).toMatchObject({ id: third.id, name: 'Renamed', position: 1 })
  })

  it("moves one list's options among another's, and refuses an item that's gone", () => {
    const listItems = [
      { id: 'a1', listId: 'a', name: 'A1', active: true },
      { id: 'b1', listId: 'b', name: 'B1', active: true },
      { id: 'a2', listId: 'a', name: 'A2', active: true },
    ]
    const moved = moveItems({ ...state, listItems }, { collection: 'listItems', ids: ['a2', 'a1'] }, context).changes.listItems
    expect(moved?.map((item) => [item.id, item.position])).toEqual([['a2', 1], ['b1', undefined], ['a1', 2]])
    expect(() => moveItems({ ...state, listItems }, { collection: 'listItems', ids: ['a2', 'gone'] }, context)).toThrow(CommandError)
  })
})

const newProduct: ProductInput = {
  name: 'Tannin X',
  type: '',
  producer: '',
  standardDosage: '5',
  dosageUnit: 'g/hL',
  inventoryUnit: 'kg',
  ingredient: '',
  strength: '',
  packSize: '',
  packUnit: 'kg',
  procedureName: '',
  procedure: '',
  documents: [],
}

const editOf = (product: TreatmentProduct) => ({
  ...newProduct,
  ...product,
  standardDosage: String(product.standardDosage),
  ingredient: product.ingredient ?? '',
  strength: product.strength ? String(product.strength) : '',
  packSize: product.packSize ? String(product.packSize) : '',
  packUnit: product.packUnit ?? product.inventoryUnit,
  procedureName: product.procedureName ?? '',
  procedure: product.procedure ?? '',
  documents: product.documents ?? [],
})

describe('definition commands', () => {
  it('refuses a blank name and one already used, ignoring case', () => {
    expect(() => saveCellar(state, { name: '  ', description: '' }, context)).toThrow(CommandError)
    const taken = state.cellars[0].name.toUpperCase()
    expect(() => saveCellar(state, { name: taken, description: '' }, context)).toThrow('already exists')
  })

  it('edits an item in place, keeping its id and the rest of it, and confirms the save', () => {
    const cellar = state.cellars[0]
    const { changes, notice } = saveCellar(state, { id: cellar.id, name: ' Barrel hall ', description: '' }, context)
    expect(changes.cellars?.[0]).toEqual({ ...cellar, name: 'Barrel hall', description: '' })
    expect(changes.cellars?.[0].widthM).toBe(26)
    expect(changes.cellars).toHaveLength(state.cellars.length)
    expect(notice).toBe('Barrel hall saved.')
  })

  it('keeps a disabled variety disabled when it is edited', () => {
    const variety = { ...state.varieties[0], active: false }
    const disabled = { ...state, varieties: [variety, ...state.varieties.slice(1)] }
    const { changes } = saveVariety(disabled, { ...variety, abbreviation: '' }, context)
    expect(changes.varieties?.[0]).toMatchObject({ active: false, abbreviation: variety.name.slice(0, 3).toUpperCase() })
  })

  it('switches only the chosen item on or off', () => {
    const [first, second] = state.categories
    const { changes } = toggleActive(state, { collection: 'categories', id: first.id }, context)
    expect(changes.categories?.[0].active).toBe(!first.active)
    expect(changes.categories?.[1]).toBe(second)
  })

  it('gives every batch an empty result for a new analysis', () => {
    const { changes } = saveAnalysisDefinition(state, {
      name: 'Copper',
      abbreviation: '',
      unit: 'mg/L',
      group: 'analysis',
      decimals: '1.7',
      defaultValue: '',
      min: '',
      max: '',
    }, context)
    const definition = changes.analysisDefinitions?.at(-1)
    expect(definition).toMatchObject({ name: 'Copper', abbreviation: 'Copp', decimals: 1, defaultValue: null })
    for (const batch of changes.batches ?? []) {
      expect(batch.analyses.at(-1)).toMatchObject({ id: definition?.id, label: 'Copper', value: null })
    }
  })

  it('relabels batch results when an analysis is edited, keeping values and the hidden flag', () => {
    const definition = { ...state.analysisDefinitions.find((item) => item.id === 'ph')!, hidden: true }
    const hidden = { ...state, analysisDefinitions: state.analysisDefinitions.map((item) => (item.id === 'ph' ? definition : item)) }
    const { changes, notice } = saveAnalysisDefinition(hidden, {
      id: 'ph',
      name: 'pH value',
      abbreviation: 'pH',
      unit: '',
      group: 'analysis',
      decimals: '2',
      defaultValue: '',
      min: '2.8',
      max: '4',
    }, context)
    expect(changes.analysisDefinitions?.find((item) => item.id === 'ph')).toMatchObject({ name: 'pH value', hidden: true, min: 2.8, max: 4 })
    expect(changes.analysisDefinitions).toHaveLength(state.analysisDefinitions.length)
    const before = state.batches[0].analyses.find((item) => item.id === 'ph')
    expect(changes.batches?.[0].analyses.find((item) => item.id === 'ph')).toEqual({ ...before, label: 'pH value', unit: '' })
    expect(notice).toBe('pH value saved.')
  })

  it('deletes an analysis no reading uses, with its empty batch results', () => {
    const added = saveAnalysisDefinition(state, { name: 'Copper', abbreviation: '', unit: '', group: 'analysis', decimals: '1', defaultValue: '', min: '', max: '' }, context)
    const withCopper = { ...state, ...added.changes }
    const id = withCopper.analysisDefinitions.at(-1)!.id
    const { changes, notice } = deleteAnalysisDefinition(withCopper, id, context)
    expect(changes.analysisDefinitions).toEqual(state.analysisDefinitions)
    expect(changes.batches?.every((batch) => !batch.analyses.some((result) => result.id === id))).toBe(true)
    expect(notice).toBe('Copper deleted.')
    const used = state.batches.flatMap((batch) => batch.observations).find((reading) => reading.metricId !== 'density')!.metricId
    expect(() => deleteAnalysisDefinition(state, used, context)).toThrow('can only be hidden')
    expect(() => deleteAnalysisDefinition({ ...state, batches: [] }, 'density', context)).toThrow('can only be hidden')
  })

  it('refuses an allowed range that is upside down', () => {
    const input = { name: 'Copper', abbreviation: '', unit: 'mg/L', group: 'analysis', decimals: '1', defaultValue: '', min: '5', max: '1' } as const
    expect(() => saveAnalysisDefinition(state, input, context)).toThrow('below the highest')
    expect(saveAnalysisDefinition(state, { ...input, max: '' }, context).changes.analysisDefinitions?.at(-1)).toMatchObject({ min: 5, max: null })
  })

  it('refuses a product without a standard dosage', () => {
    expect(() => saveProduct(state, { ...newProduct, standardDosage: '' }, context)).toThrow('dosage')
    expect(saveProduct(state, newProduct, context).changes.treatmentProducts?.at(-1)).toMatchObject({
      name: 'Tannin X',
      standardDosage: 5,
    })
  })

  it('keeps a product\'s type, pack, and procedure, and refuses an empty pack', () => {
    const input = { ...newProduct, type: 'Tannin', packSize: '2.5', procedureName: 'Dissolve', procedure: 'Mix in water.\nAdd slowly.' }
    expect(saveProduct(state, input, context).changes.treatmentProducts?.at(-1)).toMatchObject({
      type: 'Tannin',
      packSize: 2.5,
      packUnit: 'kg',
      procedureName: 'Dissolve',
      procedure: 'Mix in water.\nAdd slowly.',
    })
    expect(saveProduct(state, newProduct, context).changes.treatmentProducts?.at(-1)?.packSize).toBeNull()
    expect(() => saveProduct(state, { ...input, packSize: '0' }, context)).toThrow('pack size')
  })

  it('keeps document links, drops empty rows, and refuses anything but a web address', () => {
    const link = (id: string, name: string, url: string) => ({ id, name, url })
    const documents = [link('a', ' SDS ', ' https://example.com/sds.pdf '), link('b', '', ''), link('c', '', 'http://example.com/tds')]
    expect(saveProduct(state, { ...newProduct, documents }, context).changes.treatmentProducts?.at(-1)?.documents).toEqual([
      link('a', 'SDS', 'https://example.com/sds.pdf'),
      link('c', 'http://example.com/tds', 'http://example.com/tds'),
    ])
    expect(() => saveProduct(state, { ...newProduct, documents: [link('x', 'Bad', 'javascript:alert(1)')] }, context)).toThrow('Bad')
    expect(() => saveProduct(state, { ...newProduct, documents: [link('y', 'Typo', 'example.com/sds')] }, context)).toThrow('https://')
  })

  it('renames a product on its lots, but keeps its stock unit once lots exist', () => {
    const lot = state.inventoryLots[0]
    const product = state.treatmentProducts.find((item) => item.id === lot.productId)!
    const input = { ...editOf(product), name: 'Renamed', producer: 'Maker' }
    const { changes } = saveProduct(state, input, context)
    expect(changes.inventoryLots?.find((item) => item.id === lot.id)).toMatchObject({ product: 'Renamed', producer: 'Maker' })
    expect(changes.treatmentProducts?.find((item) => item.id === product.id)).toMatchObject({ type: product.type, active: product.active })
    const otherUnit = product.inventoryUnit === 'kg' ? 'L' : 'kg'
    expect(() => saveProduct(state, { ...input, inventoryUnit: otherUnit }, context)).toThrow('stock unit')
  })

  it('doses a product by an ingredient at a strength, in a unit that suits it', () => {
    const solution = { ...newProduct, name: 'Sulfur solution', inventoryUnit: 'L', dosageUnit: 'mg/L', standardDosage: '30', ingredient: ' SO2 ', strength: '15' } as const
    expect(saveProduct(state, solution, context).changes.treatmentProducts?.at(-1)).toMatchObject({ ingredient: 'SO2', strength: 15, dosageUnit: 'mg/L' })
    expect(() => saveProduct(state, { ...solution, strength: '' }, context)).toThrow('how strong')
    expect(() => saveProduct(state, { ...solution, strength: '120' }, context)).toThrow('how strong')
    expect(() => saveProduct(state, { ...solution, ingredient: '' }, context)).toThrow('Name the ingredient')
    expect(() => saveProduct(state, { ...solution, ingredient: '', strength: '' }, context)).toThrow("mg/L doesn't suit")
    expect(
      saveProduct(state, { ...solution, ingredient: '', strength: '', dosageUnit: 'mL/hL' }, context).changes.treatmentProducts?.at(-1),
    ).toMatchObject({ ingredient: null, strength: null, dosageUnit: 'mL/hL' })
  })

  it('keeps what plans and planned orders dose when a product changes its unit', () => {
    const product = state.treatmentProducts.find((item) => item.id === 'product-fermaid-o')!
    const input = { batchId: 'batch-riesling', productId: product.id, lotId: '', dosage: 25, quantity: 2, appliedAt: context.at, comment: '' }
    const order = { ...state.workOrders[0], id: 'wo-planned', operation: { kind: 'treatment' as const, input } }
    const planned = { ...state, workOrders: [...state.workOrders, order] }
    const { changes } = saveProduct(planned, { ...editOf(product), dosageUnit: 'mg/L', standardDosage: '250' }, context)
    const additions = (plans: Array<{ stages: Array<{ additions: PlannedAddition[] }> }> = []) =>
      plans.flatMap((plan) => plan.stages.flatMap((stage) => stage.additions))
    // Doses made in the old unit say so; other products' are left as they were.
    expect(additions(changes.planTemplates).filter((addition) => addition.productId === product.id)).toEqual([
      { productId: product.id, dosage: 25, dosageUnit: 'g/hL' },
      { productId: product.id, dosage: 25, dosageUnit: 'g/hL' },
    ])
    expect(additions(changes.planTemplates).some((addition) => addition.productId !== product.id && addition.dosageUnit)).toBe(false)
    expect(additions(changes.fermentationPlans).find((addition) => addition.productId === product.id)).toEqual({
      productId: product.id,
      dosage: 25,
      dosageUnit: 'g/hL',
    })
    expect(changes.workOrders?.find((item) => item.id === 'wo-planned')?.operation).toEqual({
      kind: 'treatment',
      input: { ...input, dosageUnit: 'g/hL' },
    })
    // A product saved with its unit unchanged leaves plans alone.
    expect(saveProduct(planned, { ...editOf(product), name: 'Fermaid O2' }, context).changes.planTemplates).toBeUndefined()
  })

  it("restates a planned dose in the product's new unit when it moves to dosing by an ingredient", () => {
    const product: TreatmentProduct = {
      id: 'liquid-so2',
      name: 'Liquid SO2',
      type: '',
      producer: 'Maker',
      standardDosage: 20,
      dosageUnit: 'mL/hL',
      inventoryUnit: 'L',
      active: true,
    }
    const stage = { ...state.planTemplates[0].stages[0], additions: [{ productId: product.id, dosage: 20 }] }
    const round = { ...state.workOrders[0], id: 'wo-round', operation: undefined, round: { kind: 'treatment' as const, batchIds: ['batch-riesling'], productId: product.id, dosage: 20, dosageUnit: 'mL/hL' as const } }
    const withProduct = {
      ...state,
      treatmentProducts: [...state.treatmentProducts, product],
      planTemplates: [{ ...state.planTemplates[0], stages: [stage] }],
      workOrders: [...state.workOrders, round],
    }
    const bySulfur = { ...editOf(product), ingredient: 'SO2', strength: '15', dosageUnit: 'mg/L', standardDosage: '30' } as const
    const { changes } = saveProduct(withProduct, bySulfur, context)
    // 20 mL/hL of a 15% solution holds 30 mg/L of SO2.
    expect(changes.planTemplates?.[0].stages[0].additions).toEqual([{ productId: product.id, dosage: 30, dosageUnit: 'mg/L' }])
    expect(changes.workOrders?.find((item) => item.id === 'wo-round')?.round).toMatchObject({ dosage: 30, dosageUnit: 'mg/L' })
  })

  it('accepts a known currency in any case and refuses others', () => {
    expect(saveCurrency(state, ' eur ', context).changes.settings?.[0]).toMatchObject({ currency: 'EUR' })
    expect(() => saveCurrency(state, 'XYZ', context)).toThrow('currency code')
  })

  it('saves a room size checked in the winery unit, both sides or neither', () => {
    const room = (input: { widthM?: number; lengthM?: number }, unit: 'm' | 'ft' = 'm') =>
      saveRoom(
        { ...state, settings: saveLengthUnit(state, unit, context).changes.settings ?? [] },
        { cellarId: 'cellar-north', north: 'left', ...input },
        context,
      ).changes.cellars?.[0]
    expect(room({ widthM: 40, lengthM: 5 })).toMatchObject({ name: 'North Hall', widthM: 40, lengthM: 5, north: 'left' })
    expect(room({ widthM: toMeters(16, 'ft'), lengthM: toMeters(1000, 'ft') }, 'ft')).toMatchObject({ lengthM: 304.8 })
    expect(() => room({ widthM: 4.9, lengthM: 20 })).toThrow('from 5 to 300 m')
    expect(() => room({ widthM: toMeters(15, 'ft'), lengthM: 20 }, 'ft')).toThrow('from 16 to 1000 ft')
    expect(() => room({ widthM: 20 })).toThrow('both the width and the length')
    expect(roomSize(room({}))).toBeUndefined()
  })

  it('refuses a batch number format without exactly one running number', () => {
    expect(() => saveNumbering(state, { batchNumberFormat: '{YYYY}-WW', autoBatchNumbers: true }, context)).toThrow(
      'running number',
    )
    expect(saveNumbering(state, { batchNumberFormat: ' WW-{NN} ', autoBatchNumbers: false }, context).changes.settings).toEqual([
      {
        id: 'winery',
        batchNumberFormat: 'WW-{NN}',
        autoBatchNumbers: false,
        currency: 'USD',
        lengthUnit: 'm',
        dateStyle: 'month-first',
        workerAdds: [],
        sulfurEveryWeeks: 4,
        topUpEveryWeeks: 3,
        checkEveryHours: 24,
        dryAtSg: 0.996,
      },
    ])
  })

  it('saves barrel care in whole weeks from 1 to 26', () => {
    expect(saveBarrelCare(state, { sulfurEveryWeeks: '6', topUpEveryWeeks: '2' }, context).changes.settings).toEqual([
      expect.objectContaining({ sulfurEveryWeeks: 6, topUpEveryWeeks: 2 }),
    ])
    for (const weeks of ['0', '27', '2.5', '']) {
      expect(() => saveBarrelCare(state, { sulfurEveryWeeks: weeks, topUpEveryWeeks: '3' }, context)).toThrow(
        'whole weeks',
      )
    }
  })

  it('saves fermentation checks in whole hours from 1 to 168, and a dry density in a plausible range', () => {
    expect(saveFermentationChecks(state, { checkEveryHours: '12', dryAtSg: 0.995 }, context).changes.settings).toEqual([
      expect.objectContaining({ checkEveryHours: 12, dryAtSg: 0.995 }),
    ])
    for (const hours of ['0', '169', '1.5', '']) {
      expect(() => saveFermentationChecks(state, { checkEveryHours: hours, dryAtSg: 0.996 }, context)).toThrow('whole hours')
    }
    for (const dryAtSg of [1.05, 0.95, Number.NaN]) {
      expect(() => saveFermentationChecks(state, { checkEveryHours: '24', dryAtSg }, context)).toThrow('Enter a density from 0.980 SG to 1.010 SG.')
    }
  })
})

describe('work-order templates', () => {
  const save = (input: Partial<Parameters<typeof saveWorkOrderTemplate>[1]>, from = state) =>
    saveWorkOrderTemplate(from, { name: 'Top up barrels', type: 'General', estimate: '30', description: ' Fill to the bung. ', ...input }, context)

  it('saves a template with its type, estimate, and description', () => {
    const templates = save({}).changes.workOrderTemplates!
    expect(templates.at(-1)).toMatchObject({ name: 'Top up barrels', type: 'General', estimatedMinutes: 30, description: 'Fill to the bung.', active: true })
    expect(save({ estimate: '' }).changes.workOrderTemplates!.at(-1)!.estimatedMinutes).toBeUndefined()
  })

  it('keeps an edited template switched off, and refuses a bad estimate or a name in use', () => {
    const [first] = state.workOrderTemplates
    const off = { ...state, workOrderTemplates: state.workOrderTemplates.map((item) => (item.id === first.id ? { ...item, active: false } : item)) }
    expect(save({ id: first.id, name: first.name }, off).changes.workOrderTemplates![0].active).toBe(false)
    expect(() => save({ estimate: '12.5' })).toThrow(CommandError)
    expect(() => save({ name: first.name.toUpperCase() })).toThrow('That template name already exists.')
  })

  it('brings as steps only templates its orders may have, each once (#15)', () => {
    const steps = ['template-filtration', 'template-clean-tank', 'template-clean-tank', 'template-racking', 'gone']
    const withRack = { ...state, workOrderTemplates: [...state.workOrderTemplates, { id: 'template-racking', name: 'Rack', type: 'Racking' as const, description: '', active: true }] }
    const rack = save({ name: 'Rack and clean', type: 'Racking', stepTemplateIds: steps }, withRack).changes.workOrderTemplates!.at(-1)
    expect(rack?.stepTemplateIds).toEqual(['template-filtration', 'template-clean-tank'])
    const general = save({ stepTemplateIds: steps }, withRack).changes.workOrderTemplates!.at(-1)
    expect(general?.stepTemplateIds).toEqual(['template-clean-tank'])
    expect(save({ stepTemplateIds: [] }, withRack).changes.workOrderTemplates!.at(-1)?.stepTemplateIds).toBeUndefined()
  })

  it("makes a checklist step typed in one of the winery's when saved, once (Emma 2026-12-30, 1A)", () => {
    const typed = save({ items: [{ newStep: 'Check the bung', required: true }, { newStep: 'check the bung', required: false }] })
    const fields = winerySettings(typed.changes.settings ?? []).fields ?? []
    expect(fields.map((field) => [field.label, field.type, field.target])).toEqual([['Check the bung', 'step', 'work-order']])
    expect(typed.changes.workOrderTemplates!.at(-1)?.items).toEqual([{ fieldId: fields[0].id, required: true }])
    // Typed again later, the step of that name is the same field.
    const again = save({ name: 'Top up again', items: [{ newStep: 'CHECK THE BUNG', required: true }] }, { ...state, ...typed.changes })
    expect(again.changes.settings).toBeUndefined()
    expect(again.changes.workOrderTemplates!.at(-1)?.items).toEqual([{ fieldId: fields[0].id, required: true }])
    // Another kind of field of that name can't be one.
    expect(() => save({ items: [{ newStep: 'pumping time', required: true }] }, { ...state, settings: sampleWineryState().settings })).toThrow(
      'A work-order field is already called Pumping time.',
    )
  })

  it("keeps a treatment's products, each at a dose above zero (Emma 2026-12-30, 1A)", () => {
    const treatment = save({ type: 'Treatment', products: [{ productId: 'product-fermaid-o', dosage: '25', dosageUnit: 'g/hL' }] })
    expect(treatment.changes.workOrderTemplates!.at(-1)?.products).toEqual([{ productId: 'product-fermaid-o', dosage: 25, dosageUnit: 'g/hL' }])
    expect(save({ products: [{ productId: 'product-fermaid-o', dosage: '25', dosageUnit: 'g/hL' }] }).changes.workOrderTemplates!.at(-1)?.products).toBeUndefined()
    expect(() => save({ type: 'Treatment', products: [{ productId: 'product-fermaid-o', dosage: '0', dosageUnit: 'g/hL' }] })).toThrow('Enter a dose above zero')
    expect(() => save({ type: 'Treatment', products: [{ productId: 'gone', dosage: '25', dosageUnit: 'g/hL' }] })).toThrow('This product no longer exists.')
  })
})

describe('reading sets (#8)', () => {
  const apply = (changes: Partial<WineryState>, from: WineryState) => ({ ...from, ...changes })
  const sets = (from = state) => wineryForms(winerySettings(from.settings), 'reading')
  const names = (from = state) => sets(from).map((set) => set.name)
  const save = (input: Partial<ReadingSetInput>, from = state) =>
    apply(saveReadingSet(from, { name: 'Malo check', items: [{ metricId: 'ph' }, { metricId: 'ta' }], ...input }, context).changes, from)

  it('offers the provided sets until an owner changes one, which keeps its place as the winery\'s copy', () => {
    expect(names()).toEqual(['Fermentation check', 'Lab panel'])
    const edited = save({ id: 'reading-lab-panel', name: 'Lab', items: [{ metricId: 'ph' }, { metricId: 'missing' }, { metricId: 'ph' }] })
    expect(sets(edited).map((set) => [set.name, set.items.map((item) => item.metricId)])).toEqual([
      ['Fermentation check', ['density', 'temperature']],
      ['Lab', ['ph']],
    ])
  })

  it("adds the winery's own after them, refusing a name in use or no measurements", () => {
    expect(sets(save({})).at(-1)).toMatchObject({ name: 'Malo check', items: [{ metricId: 'ph' }, { metricId: 'ta' }] })
    expect(() => save({ name: 'lab panel' })).toThrow('That reading set name already exists.')
    expect(() => save({ items: [{ metricId: 'missing' }] })).toThrow('Choose at least one measurement.')
  })

  it('drops the rows an older version kept for reading fields, keeping the measurements', () => {
    // A reading field, and a set row asking for it, as an older version saved them (#8).
    const sampleFrom = { id: 'sample-from', target: 'reading', label: 'Sample from', type: 'text', active: true } as unknown as FieldDefinition
    const older = { ...state, settings: [{ ...winerySettings(state.settings), fields: [sampleFrom] }] }
    const items = [{ fieldId: 'sample-from', required: true }, { metricId: 'ph' }] as unknown as FormItem[]
    expect(sets(save({ items }, older)).at(-1)!.items).toEqual([{ metricId: 'ph' }])
    expect(() => save({ items: items.slice(0, 1) }, older)).toThrow('Choose at least one measurement.')
  })

  it("deletes a provided set until it's restored, and the winery's own for good", () => {
    const own = save({})
    const ownId = sets(own).at(-1)!.id
    const withoutProvided = apply(deleteReadingSet(own, 'reading-lab-panel', context).changes, own)
    const withoutBoth = apply(deleteReadingSet(withoutProvided, ownId, context).changes, withoutProvided)
    expect(names(withoutBoth)).toEqual(['Fermentation check'])
    const restored = apply(restoreReadingSets(withoutBoth, undefined, context).changes, withoutBoth)
    expect(names(restored)).toEqual(['Fermentation check', 'Lab panel'])
  })
})

describe('batch fields and lists (#9)', () => {
  const apply = (changes: Partial<WineryState>, from: WineryState) => ({ ...from, ...changes })
  const settingsOf = (from: WineryState) => winerySettings(from.settings)
  const field = (input: Partial<FieldInput>, from = state) =>
    apply(
      saveField(
        from,
        { target: 'batch', label: 'Grower', type: 'choice', long: false, unit: '', decimals: '', source: 'new', options: '', multiple: false, ...input },
        context,
      ).changes,
      from,
    )
  const withGrower = field({ options: 'Müller\nSchmidt\n müller \n' })
  const grower = settingsOf(withGrower).fields![0]
  const [muller, schmidt] = withGrower.listItems

  it('adds a choice field with a list of its own options, named after it and each option once', () => {
    const [list] = settingsOf(withGrower).lists!
    expect(list.name).toBe('Grower')
    expect(grower).toMatchObject({ label: 'Grower', type: 'choice', source: `list:${list.id}`, multiple: false, active: true })
    expect(withGrower.listItems.map((item) => [item.name, item.listId])).toEqual([
      ['Müller', list.id],
      ['Schmidt', list.id],
    ])
    expect(() => field({ options: ' \n ' })).toThrow('Enter at least one option.')
    expect(() => field({ source: '' })).toThrow('Choose where its options come from.')
    expect(() => field({ type: 'number', decimals: '1.5' })).toThrow('Decimals must be a whole number from 0 to 6.')
    // A field's name is never another's, built in or not.
    expect(() => field({ label: 'grower' }, withGrower)).toThrow('That field name already exists.')
    expect(() => field({ label: 'Designation', type: 'text' })).toThrow('That field name already exists.')
  })

  it("renames the app's fields for the winery, and an empty name gives back the app's", () => {
    const save = (label: string, from = state) => apply(saveBatchLabel(from, { key: 'designation', label }, context).changes, from)
    const renamed = save(' Weinname ')
    expect(batchLabel(settingsOf(renamed), 'designation')).toBe('Weinname')
    expect(() => field({ label: 'weinname', type: 'text' }, renamed)).toThrow('That field name already exists.')
    expect(() => save('Variety')).toThrow('That field name already exists.')
    expect(settingsOf(save('', renamed)).batchLabels).toEqual({})
  })

  it("renames the app's work-order fields too (#15), each place keeping its own word until then", () => {
    const save = (label: string, from = state) => apply(saveWorkOrderLabel(from, { key: 'worked', label }, context).changes, from)
    const renamed = save(' Arbeitszeit ')
    expect(workOrderLabel(settingsOf(renamed), 'worked', 'Time worked')).toBe('Arbeitszeit')
    expect(workOrderLabel(settingsOf(state), 'worked', 'Time worked')).toBe('Time worked')
    expect(() => field({ target: 'work-order', label: 'arbeitszeit', type: 'text' }, renamed)).toThrow('That field name already exists.')
    expect(() => save('Assigned to')).toThrow('That field name already exists.')
    expect(settingsOf(save('', renamed)).workOrderLabels).toEqual({})
  })

  it("keeps a field's type and options once a batch has a value, and then only turns it off", () => {
    const [first, ...rest] = withGrower.batches
    const valued = { ...withGrower, batches: [{ ...first, fields: { [grower.id]: muller.id } }, ...rest] }
    expect(() => field({ id: grower.id, type: 'text' }, valued)).toThrow("Batches have values for Grower, so its type and options can't change.")
    expect(() => field({ id: grower.id, source: grower.source, multiple: true }, valued)).toThrow(CommandError)
    expect(settingsOf(field({ id: grower.id, label: 'Winzer', source: grower.source }, valued)).fields![0].label).toBe('Winzer')
    expect(() => deleteField(valued, grower.id, context)).toThrow('Batches have values for Grower, so it can only be turned off.')
    expect(settingsOf(apply(toggleField(valued, grower.id, context).changes, valued)).fields![0].active).toBe(false)
    // The option chosen stays; the other can go.
    expect(canDeleteItem(valued, 'listItems', muller.id)).toBe(false)
    expect(canDeleteItem(valued, 'listItems', schmidt.id)).toBe(true)
    const listId = settingsOf(valued).lists![0].id
    expect(() => deleteList(valued, listId, context)).toThrow("Grower takes options from Grower, so it can't be deleted.")
  })

  it("counts a filtration's values kept on a move's timeline entry as in use (#16)", () => {
    const withGrade = field({ target: 'filtration', label: 'Grade', options: 'Fine\nCoarse' })
    const grade = settingsOf(withGrade).fields![0]
    const [fine, coarse] = withGrade.listItems
    const [first, ...rest] = withGrade.batches
    const racked = { ...withGrade, batches: [{ ...first, events: [{ ...first.events[0], fields: { [grade.id]: fine.id } }, ...first.events.slice(1)] }, ...rest] }
    expect(() => deleteField(racked, grade.id, context)).toThrow('Batches have values for Grade, so it can only be turned off.')
    expect([canDeleteItem(racked, 'listItems', fine.id), canDeleteItem(racked, 'listItems', coarse.id)]).toEqual([false, true])
  })

  it('deletes a field no batch has a value for, taking it off the forms that ask for it', () => {
    const form = apply(saveBatchForm(withGrower, { name: 'Harvest intake', items: [{ fieldId: grower.id }] }, context).changes, withGrower)
    const deleted = apply(deleteField(form, grower.id, context).changes, form)
    expect(settingsOf(deleted).fields).toEqual([])
    expect(wineryForms(settingsOf(deleted), 'batch')[1].items.some((item) => 'fieldId' in item)).toBe(false)
    // Its list stays, until deleted with its options.
    const listId = settingsOf(deleted).lists![0].id
    const withoutList = apply(deleteList(deleted, listId, context).changes, deleted)
    expect([settingsOf(withoutList).lists, withoutList.listItems]).toEqual([[], []])
  })

  it('adds options to a list once each, with the id a form asks for', () => {
    const listId = settingsOf(withGrower).lists![0].id
    const added = apply(saveListItem(withGrower, { listId, name: ' Weber ', newId: 'option-weber' }, context).changes, withGrower)
    expect(added.listItems.at(-1)).toEqual({ id: 'option-weber', listId, name: 'Weber', active: true })
    expect(() => saveListItem(added, { listId, name: 'SCHMIDT' }, context)).toThrow('That option already exists.')
    expect(() => saveListItem(added, { listId: 'missing', name: 'Neu' }, context)).toThrow('That list no longer exists.')
  })

  it('shows a value as the winery reads it: options by name, a date on its own day, a number with its unit', () => {
    expect(fieldValueText(grower, [muller.id, schmidt.id], withGrower)).toBe('Müller, Schmidt')
    const date = { ...grower, type: 'date' as const }
    expect(fieldValueText(date, '2026-09-14', withGrower)).toBe(formatDate(new Date(2026, 8, 14)))
    const weight = { ...grower, type: 'number' as const, unit: 'kg', decimals: 1 }
    expect(fieldValueText(weight, 1820.25, withGrower)).toBe('1,820.3 kg')
    expect(fieldValueText({ ...grower, type: 'yes-no' }, true, withGrower)).toBe('Yes')
  })
})

describe('batch forms (#9)', () => {
  const apply = (changes: Partial<WineryState>, from: WineryState) => ({ ...from, ...changes })
  const forms = (from = state) => wineryForms(winerySettings(from.settings), 'batch')

  it("offers the provided Standard form, asking what New batch always has", () => {
    const [standard] = forms()
    expect(forms()).toHaveLength(1)
    expect(batchFormRows(standard, []).map((row) => ('builtIn' in row ? [row.builtIn, row.required] : []))).toEqual([
      ['category', true],
      ['variety', true],
      ['started', true],
      ['number', true],
      ['volume', true],
      ['grade', false],
      ['sugar', false],
    ])
  })

  it('saves each row once, without unknown fields, requiring only what can be empty, with every field a batch needs', () => {
    const items: BatchFormItem[] = [
      { builtIn: 'designation', required: true },
      { fieldId: 'missing' },
      { builtIn: 'grade', required: true },
      { builtIn: 'designation' },
      { builtIn: 'volume' },
    ]
    const saved = apply(saveBatchForm(state, { name: 'Harvest intake', items }, context).changes, state)
    expect(forms(saved)[1].items).toEqual([
      { builtIn: 'designation', required: true },
      { builtIn: 'grade' },
      { builtIn: 'volume' },
      { builtIn: 'category' },
      { builtIn: 'variety' },
      { builtIn: 'started' },
      { builtIn: 'number' },
    ])
    expect(() => saveBatchForm(saved, { name: 'standard', items }, context)).toThrow('That batch form name already exists.')
  })

  it("leaves fields that are off off New batch, and keeps them on the form", () => {
    const grower = { id: 'grower', target: 'batch' as const, label: 'Grower', type: 'text' as const, active: false }
    const form = { id: 'own', kind: 'batch' as const, name: 'Own', items: [{ fieldId: 'grower', required: true }] }
    expect(batchFormItems(form, [grower])[0]).toEqual({ fieldId: 'grower', required: true })
    expect(batchFormRows(form, [grower]).some((row) => 'field' in row)).toBe(false)
    expect(batchFormRows(form, [{ ...grower, active: true }])[0]).toEqual({ field: { ...grower, active: true }, required: true })
  })

  it('keeps one batch form, and brings back the provided one once deleted', () => {
    expect(() => deleteBatchForm(state, 'batch-standard', context)).toThrow('New batch needs a form. Change this one instead.')
    const own = apply(saveBatchForm(state, { name: 'Bought-in wine', items: [] }, context).changes, state)
    const deleted = apply(deleteBatchForm(own, 'batch-standard', context).changes, own)
    expect(forms(deleted).map((form) => form.name)).toEqual(['Bought-in wine'])
    const restored = apply(restoreBatchForms(deleted, undefined, context).changes, deleted)
    expect(forms(restored).map((form) => form.name)).toEqual(['Standard', 'Bought-in wine'])
  })
})

describe('deleting cellars', () => {
  const north = state.cellars.find((cellar) => cellar.name === 'North Hall')!
  const barrelRoom = state.cellars.find((cellar) => cellar.name === 'Barrel room')!

  it('deletes a cellar once no tank in use stands in it, with the sections drawn on its map', () => {
    const inNorth = state.vessels.filter((vessel) => vessel.cellarId === north.id).length
    expect(() => deleteCellar(state, north.id, context)).toThrow(`Move or remove the ${inNorth} tanks in it first.`)
    // Its barrels archived, the barrel room can go; the barrels stay, for their history.
    const archived = {
      ...state,
      vessels: state.vessels.map((vessel) => (vessel.cellarId === barrelRoom.id ? { ...vessel, archivedAt: context.at } : vessel)),
    }
    const { changes, notice } = deleteCellar(archived, barrelRoom.id, context)
    expect(changes.cellars).toEqual([north])
    expect(changes.cellarSections).toEqual(state.cellarSections.filter((section) => section.cellarId !== barrelRoom.id))
    expect(changes.vessels).toBeUndefined()
    expect(notice).toBe('Barrel room deleted.')
    expect(() => deleteCellar({ ...state, cellars: [north], vessels: [] }, north.id, context)).toThrow(
      'A winery needs a cellar. Rename this one instead.',
    )
  })
})

describe('deleting setup items', () => {
  it('deletes a category, variety, or grade only while no record carries it', () => {
    const orange = { ...state.categories[0], id: 'category-orange', name: 'Orange' }
    const skin = { ...state.varieties[0], id: 'variety-skin', name: 'Skin contact', categoryId: orange.id }
    const grade = { ...state.qualityGrades[0], id: 'grade-late', name: 'Late harvest' }
    const added = {
      ...state,
      categories: [...state.categories, orange],
      varieties: [...state.varieties, skin],
      qualityGrades: [...state.qualityGrades, grade],
    }
    // A category goes after its varieties.
    expect(canDeleteItem(added, 'categories', orange.id)).toBe(false)
    expect(canDeleteItem(added, 'qualityGrades', grade.id)).toBe(true)
    const { changes, notice } = deleteSetupItem(added, { collection: 'varieties', id: skin.id }, context)
    expect(changes.varieties).toEqual(state.varieties)
    expect(notice).toBe('Skin contact deleted.')
    expect(canDeleteItem({ ...added, varieties: state.varieties }, 'categories', orange.id)).toBe(true)
    // Batches keep these as text, which counts however it's written.
    const [first, ...rest] = state.batches
    const carried = { ...added, batches: [{ ...first, category: ' orange', variety: 'SKIN CONTACT', qualityGrade: 'late harvest ' }, ...rest] }
    expect(canDeleteItem({ ...carried, varieties: state.varieties }, 'categories', orange.id)).toBe(false)
    expect(canDeleteItem(carried, 'varieties', skin.id)).toBe(false)
    expect(() => deleteSetupItem(carried, { collection: 'qualityGrades', id: grade.id }, context)).toThrow(
      'Records use Late harvest, so it can only be hidden.',
    )
  })

  it('deletes a product until stock, a plan, a work-order template, or a work order or round uses it', () => {
    const product = { ...state.treatmentProducts[0], id: 'product-new', name: 'Tannin X' }
    const added = { ...state, treatmentProducts: [...state.treatmentProducts, product] }
    const additions: PlannedAddition[] = [{ productId: product.id, dosage: 10 }]
    expect(canDeleteItem(added, 'treatmentProducts', product.id)).toBe(true)
    const lot = { ...state.inventoryLots[0], id: 'lot-new', productId: product.id }
    expect(canDeleteItem({ ...added, inventoryLots: [lot] }, 'treatmentProducts', product.id)).toBe(false)
    const [template] = state.planTemplates
    const planned = { ...template, stages: [{ ...template.stages[0], additions }] }
    expect(canDeleteItem({ ...added, planTemplates: [planned] }, 'treatmentProducts', product.id)).toBe(false)
    const [plan] = state.fermentationPlans
    const applied = { ...plan, stages: [{ ...plan.stages[0], additions }] }
    expect(canDeleteItem({ ...added, fermentationPlans: [applied] }, 'treatmentProducts', product.id)).toBe(false)
    const input = { batchId: 'batch', lotId: 'lot', productId: product.id, dosage: 1, quantity: 1, appliedAt: context.at, comment: '' }
    const order = { ...state.workOrders[0], operation: { kind: 'treatment' as const, input } }
    expect(canDeleteItem({ ...added, workOrders: [order] }, 'treatmentProducts', product.id)).toBe(false)
    const round = { ...state.workOrders[0], operation: undefined, round: { kind: 'treatment' as const, batchIds: ['batch'], productId: product.id, dosage: 1, dosageUnit: 'g/hL' as const } }
    expect(canDeleteItem({ ...added, workOrders: [round] }, 'treatmentProducts', product.id)).toBe(false)
    // A work-order template that adds it (Emma 2026-12-30, 1A), as a plan template does.
    const adds = { ...state.workOrderTemplates[0], type: 'Treatment' as const, products: [{ productId: product.id, dosage: 1, dosageUnit: 'g/hL' as const }] }
    expect(canDeleteItem({ ...added, workOrderTemplates: [adds] }, 'treatmentProducts', product.id)).toBe(false)
  })

  it('deletes templates, as plans and orders made from them keep their own copy', () => {
    const plan = state.fermentationPlans.find((item) => item.templateId)!
    const { changes } = deleteSetupItem(state, { collection: 'planTemplates', id: plan.templateId! }, context)
    expect(changes.planTemplates).toHaveLength(state.planTemplates.length - 1)
    expect(changes.fermentationPlans).toBeUndefined()
    expect(canDeleteItem(state, 'workOrderTemplates', state.workOrderTemplates[0].id)).toBe(true)
  })
})
