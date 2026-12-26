import { describe, expect, it } from 'vitest'
import { densityScale } from '../../domain/density'
import type { ChoiceLists } from '../../domain/fields'
import type { Batch, FieldDefinition } from '../../domain/types'
import { batchColumns } from './batchColumns'

const field = (id: string, more: Partial<FieldDefinition>): FieldDefinition => ({ id, target: 'batch', label: id, type: 'text', active: true, ...more })
const settings = {
  fields: [
    field('grower', { type: 'choice', source: 'list:growers', multiple: true }),
    field('weight', { type: 'number', unit: 'kg' }),
    field('harvested', { type: 'date' }),
    field('organic', { type: 'yes-no' }),
    field('notes', {}),
    field('old', { active: false }),
    field('grade', { target: 'filtration' }),
  ],
}
const lists = {
  categories: [],
  varieties: [],
  qualityGrades: [],
  cellars: [],
  treatmentProducts: [],
  listItems: [
    { id: 'm', listId: 'growers', name: 'Müller', active: true },
    { id: 's', listId: 'growers', name: 'Schmidt', active: true },
  ],
} as unknown as ChoiceLists
const batch = {
  qualityGrade: 'Reserve',
  analyses: [{ id: 'density', value: 1.072 }],
  fields: { grower: ['m', 's'], weight: 820, harvested: '2026-09-14', organic: true, notes: 'East slope' },
} as unknown as Batch

describe('batch columns', () => {
  const columns = batchColumns((row: Batch | undefined) => row, { density: densityScale('oechsle'), lists, settings })
  const column = (id: string) => columns.find((item) => item.id === id)!

  it("give the grade, density in the winery's unit, and the winery's batch fields, ticking the ones with few values", () => {
    expect(columns.map((item) => item.id)).toEqual(['grade', 'density', 'field-grower', 'field-weight', 'field-harvested', 'field-organic', 'field-notes', 'field-old'])
    expect([column('grade').value(batch), column('grade').filter]).toEqual(['Reserve', 'choice'])
    expect([column('density').label, column('density').value(batch)]).toEqual(['Density (°Oe)', 72])
    expect([column('field-weight').label, column('field-weight').value(batch)]).toEqual(['weight (kg)', 820])
    expect([column('field-organic').value(batch), column('field-organic').filter]).toEqual(['Yes', 'choice'])
    expect(column('field-notes').value(batch)).toBe('East slope')
  })

  it('tick a field allowing several options by each of them', () => {
    expect([column('field-grower').value(batch), column('field-grower').choices?.(batch), column('field-grower').filter]).toEqual(['Müller, Schmidt', ['Müller', 'Schmidt'], 'choice'])
  })

  it('read a date field as that day here, so it takes a range', () => {
    const day = column('field-harvested').value(batch)
    expect(day instanceof Date && [day.getFullYear(), day.getMonth(), day.getDate()]).toEqual([2026, 8, 14])
  })

  it('start fields turned off hidden, or every column hidden where asked, and leave rows without a batch empty', () => {
    expect(columns.filter((item) => item.hidden).map((item) => item.id)).toEqual(['field-old'])
    const hidden = batchColumns((row: Batch | undefined) => row, { density: densityScale('sg'), hidden: true, lists, settings })
    expect(hidden.every((item) => item.hidden)).toBe(true)
    expect(hidden.map((item) => item.value(undefined))).toEqual(hidden.map(() => undefined))
  })
})
