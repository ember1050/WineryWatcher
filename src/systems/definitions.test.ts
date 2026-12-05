import { describe, expect, it } from 'vitest'
import type { TreatmentProduct } from '../domain/types'
import { sampleWineryState } from '../storage/wineryData'
import {
  saveAnalysisDefinition,
  saveCellar,
  saveNumbering,
  saveProduct,
  saveVariety,
  toggleActive,
  type ProductInput,
} from './definitions'
import { CommandError } from './winery'

const state = sampleWineryState()

const newProduct: ProductInput = {
  name: 'Tannin X',
  type: '',
  producer: '',
  standardDosage: '5',
  dosageUnit: 'g/hL',
  inventoryUnit: 'kg',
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
  packSize: product.packSize ? String(product.packSize) : '',
  packUnit: product.packUnit ?? product.inventoryUnit,
  procedureName: product.procedureName ?? '',
  procedure: product.procedure ?? '',
  documents: product.documents ?? [],
})

describe('definition commands', () => {
  it('refuses a blank name and one already used, ignoring case', () => {
    expect(() => saveCellar(state, { name: '  ', description: '' })).toThrow(CommandError)
    const taken = state.cellars[0].name.toUpperCase()
    expect(() => saveCellar(state, { name: taken, description: '' })).toThrow('already exists')
  })

  it('edits an item in place, keeping its id, and confirms the save', () => {
    const cellar = state.cellars[0]
    const { changes, notice } = saveCellar(state, { id: cellar.id, name: ' Barrel hall ', description: '' })
    expect(changes.cellars?.[0]).toEqual({ id: cellar.id, name: 'Barrel hall', description: '' })
    expect(changes.cellars).toHaveLength(state.cellars.length)
    expect(notice).toBe('Barrel hall saved.')
  })

  it('keeps a disabled variety disabled when it is edited', () => {
    const variety = { ...state.varieties[0], active: false }
    const disabled = { ...state, varieties: [variety, ...state.varieties.slice(1)] }
    const { changes } = saveVariety(disabled, { ...variety, abbreviation: '' })
    expect(changes.varieties?.[0]).toMatchObject({ active: false, abbreviation: variety.name.slice(0, 3).toUpperCase() })
  })

  it('switches only the chosen item on or off', () => {
    const [first, second] = state.categories
    const { changes } = toggleActive(state, { collection: 'categories', id: first.id })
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
    })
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
    })
    expect(changes.analysisDefinitions?.find((item) => item.id === 'ph')).toMatchObject({ name: 'pH value', hidden: true })
    expect(changes.analysisDefinitions).toHaveLength(state.analysisDefinitions.length)
    const before = state.batches[0].analyses.find((item) => item.id === 'ph')
    expect(changes.batches?.[0].analyses.find((item) => item.id === 'ph')).toEqual({ ...before, label: 'pH value', unit: '' })
    expect(notice).toBe('pH value saved.')
  })

  it('refuses a product without a standard dosage', () => {
    expect(() => saveProduct(state, { ...newProduct, standardDosage: '' })).toThrow('dosage')
    expect(saveProduct(state, newProduct).changes.treatmentProducts?.at(-1)).toMatchObject({
      name: 'Tannin X',
      standardDosage: 5,
    })
  })

  it('keeps a product\'s type, pack, and procedure, and refuses an empty pack', () => {
    const input = { ...newProduct, type: 'Tannin', packSize: '2.5', procedureName: 'Dissolve', procedure: 'Mix in water.\nAdd slowly.' }
    expect(saveProduct(state, input).changes.treatmentProducts?.at(-1)).toMatchObject({
      type: 'Tannin',
      packSize: 2.5,
      packUnit: 'kg',
      procedureName: 'Dissolve',
      procedure: 'Mix in water.\nAdd slowly.',
    })
    expect(saveProduct(state, newProduct).changes.treatmentProducts?.at(-1)?.packSize).toBeNull()
    expect(() => saveProduct(state, { ...input, packSize: '0' })).toThrow('pack size')
  })

  it('keeps document links, drops empty rows, and refuses anything but a web address', () => {
    const link = (id: string, name: string, url: string) => ({ id, name, url })
    const documents = [link('a', ' SDS ', ' https://example.com/sds.pdf '), link('b', '', ''), link('c', '', 'http://example.com/tds')]
    expect(saveProduct(state, { ...newProduct, documents }).changes.treatmentProducts?.at(-1)?.documents).toEqual([
      link('a', 'SDS', 'https://example.com/sds.pdf'),
      link('c', 'http://example.com/tds', 'http://example.com/tds'),
    ])
    expect(() => saveProduct(state, { ...newProduct, documents: [link('x', 'Bad', 'javascript:alert(1)')] })).toThrow('Bad')
    expect(() => saveProduct(state, { ...newProduct, documents: [link('y', 'Typo', 'example.com/sds')] })).toThrow('https://')
  })

  it('renames a product on its lots, but keeps its stock unit once lots exist', () => {
    const lot = state.inventoryLots[0]
    const product = state.treatmentProducts.find((item) => item.id === lot.productId)!
    const input = { ...editOf(product), name: 'Renamed', producer: 'Maker' }
    const { changes } = saveProduct(state, input)
    expect(changes.inventoryLots?.find((item) => item.id === lot.id)).toMatchObject({ product: 'Renamed', producer: 'Maker' })
    expect(changes.treatmentProducts?.find((item) => item.id === product.id)).toMatchObject({ type: product.type, active: product.active })
    const otherUnit = product.inventoryUnit === 'kg' ? 'L' : 'kg'
    expect(() => saveProduct(state, { ...input, inventoryUnit: otherUnit })).toThrow('stock unit')
  })

  it('refuses a batch number format without exactly one running number', () => {
    expect(() => saveNumbering(state, { batchNumberFormat: '{YYYY}-WW', autoBatchNumbers: true })).toThrow(
      'running number',
    )
    expect(saveNumbering(state, { batchNumberFormat: ' WW-{NN} ', autoBatchNumbers: false }).changes.settings).toEqual([
      { id: 'winery', batchNumberFormat: 'WW-{NN}', autoBatchNumbers: false },
    ])
  })
})
