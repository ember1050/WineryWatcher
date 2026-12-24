import type { densityScale } from '../../domain/density'
import { choiceOptions, wineryFields, type ChoiceLists } from '../../domain/fields'
import { localDay } from '../../domain/format'
import type { Batch, FieldDefinition, FieldValue, WinerySettings } from '../../domain/types'
import { strings } from '../../strings'
import { batchLabel } from '../../systems/fields'
import type { Column } from '../../ui/DataTable'

const c = strings.batches.columns

/** A winery field's column, by the kind of field: numbers and days to range over, yes or no and options to tick, text to search. */
export function fieldColumn<Row>(field: FieldDefinition, valueOf: (row: Row) => FieldValue | undefined, lists: ChoiceLists, hidden: boolean): Column<Row> {
  const column = { id: `field-${field.id}`, label: field.label, hidden: hidden || !field.active }
  switch (field.type) {
    case 'number':
      return {
        ...column,
        label: field.unit ? c.withUnit(field.label, field.unit) : field.label,
        value: (row) => {
          const value = valueOf(row)
          return typeof value === 'number' ? value : undefined
        },
      }
    case 'date':
      return {
        ...column,
        value: (row) => {
          const value = valueOf(row)
          return typeof value === 'string' ? (localDay(value) ?? undefined) : undefined
        },
      }
    case 'step':
      return {
        ...column,
        filter: 'choice',
        value: (row) => (valueOf(row) === true ? strings.common.stepDone : undefined),
      }
    case 'yes-no':
      return {
        ...column,
        filter: 'choice',
        value: (row) => {
          const value = valueOf(row)
          return typeof value === 'boolean' ? (value ? strings.common.yes : strings.common.no) : undefined
        },
      }
    case 'choice': {
      const options = choiceOptions(field.source, lists)
      const names = (row: Row) => {
        const value = valueOf(row)
        const ids = value === undefined ? [] : Array.isArray(value) ? value : [String(value)]
        return ids.map((id) => options.find((option) => option.id === id)?.name ?? id)
      }
      return { ...column, choices: names, filter: 'choice', value: (row) => names(row).join(', ') || undefined }
    }
    case 'text':
      return {
        ...column,
        value: (row) => {
          const value = valueOf(row)
          return typeof value === 'string' ? value : undefined
        },
      }
  }
}

/**
 * Columns for the batch in each row (#13): its grade, its latest density in the
 * winery's unit, and the winery's own fields, those turned off starting hidden.
 * `hidden` starts them all hidden, for lists that are about something else.
 */
export function batchColumns<Row>(
  batchOf: (row: Row) => Batch | undefined,
  {
    density,
    hidden = false,
    lists,
    settings,
  }: { density: ReturnType<typeof densityScale>; hidden?: boolean; lists: ChoiceLists; settings: Pick<WinerySettings, 'fields' | 'batchLabels'> },
): Column<Row>[] {
  return [
    { id: 'grade', label: batchLabel(settings, 'grade'), value: (row) => batchOf(row)?.qualityGrade || undefined, filter: 'choice', hidden },
    {
      id: 'density',
      label: c.density(density.label),
      // As the list shows it, so a range such as 60 to 90 °Oe finds what it shows.
      value: (row) => {
        const sg = batchOf(row)?.analyses.find((analysis) => analysis.id === 'density')?.value
        return sg === null || sg === undefined ? undefined : Number(density.text(sg))
      },
      hidden,
    },
    ...wineryFields(settings, 'batch').map((field) => fieldColumn<Row>(field, (row) => batchOf(row)?.fields?.[field.id], lists, hidden)),
  ]
}
