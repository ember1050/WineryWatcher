import { describe, expect, it } from 'vitest'
import { sampleWineryState } from '../storage/wineryData'
import {
  addAnalysisDefinition,
  addProduct,
  saveCellar,
  saveNumbering,
  saveVariety,
  toggleActive,
} from './definitions'
import { CommandError } from './winery'

const state = sampleWineryState()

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
    const { changes } = addAnalysisDefinition(state, {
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

  it('refuses a product without a standard dosage', () => {
    const input = { name: 'Tannin X', producer: '', dosageUnit: 'g/hL', inventoryUnit: 'kg' } as const
    expect(() => addProduct(state, { ...input, standardDosage: '' })).toThrow('dosage')
    expect(addProduct(state, { ...input, standardDosage: '5' }).changes.treatmentProducts?.at(-1)).toMatchObject({
      name: 'Tannin X',
      standardDosage: 5,
    })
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
