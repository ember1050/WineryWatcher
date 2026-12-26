import { choiceOptions, sourceList, type ChoiceLists } from '../domain/fields'
import { formatDate, formatNumber, localDay } from '../domain/format'
import type { BatchBuiltIn, ChoiceSource, FieldDefinition, FieldValue, OptionList, WinerySettings, WorkOrderBuiltIn } from '../domain/types'
import { strings } from '../strings'

const s = strings.settings.fields

/** What the winery calls one of the app's batch fields. */
export const batchLabel = (settings: Pick<WinerySettings, 'batchLabels'>, key: BatchBuiltIn) =>
  settings.batchLabels?.[key]?.trim() || strings.batches.builtIns[key]

/**
 * What the winery calls one of the app's work-order fields (#15); until it's renamed, the place's
 * own word for it, such as Type for the list's column.
 */
export const workOrderLabel = (settings: Pick<WinerySettings, 'workOrderLabels'>, key: WorkOrderBuiltIn, own = strings.workOrders.builtIns[key]) =>
  settings.workOrderLabels?.[key]?.trim() || own

/** How a number field's input takes it: a whole number from the number keypad, or any number with a decimal point. */
export const numberEntry = (field: Pick<FieldDefinition, 'decimals'>) =>
  field.decimals === 0 ? ({ inputMode: 'numeric', step: 1 } as const) : ({ inputMode: 'decimal', step: 'any' } as const)

/** Where a choice field's options come from, as Settings names it. */
export function sourceName(source: ChoiceSource | undefined, lists: OptionList[]) {
  const listId = sourceList(source)
  if (listId) return lists.find((list) => list.id === listId)?.name ?? strings.settings.lists.missing
  return source ? s.sources[source as keyof typeof s.sources] : ''
}

/** What a field holds, for its line in Settings: Number · kg · 1 decimal. */
export function fieldSummary(field: FieldDefinition, lists: OptionList[]) {
  switch (field.type) {
    case 'text':
      return s.summary.text(field.long === true)
    case 'number':
      return s.summary.number(field.unit ?? '', field.decimals ?? 0)
    case 'choice':
      return s.summary.choice(sourceName(field.source, lists), field.multiple === true)
    case 'date':
    case 'yes-no':
    case 'step':
      return s.summary[field.type]
  }
}

/** A date field's YYYY-MM-DD as the winery writes dates, on that day wherever it's read. */
function dayText(value: string) {
  const day = localDay(value)
  return day ? formatDate(day) : value
}

/** A field's value as text: a number with its unit, a date, yes or no, or the chosen options' names. */
export function fieldValueText(field: FieldDefinition, value: FieldValue, lists: ChoiceLists) {
  if (typeof value === 'boolean') return value ? strings.common.yes : strings.common.no
  if (typeof value === 'number') return [formatNumber(value, field.decimals ?? 3), field.unit].filter(Boolean).join(' ')
  if (field.type === 'choice') {
    const options = choiceOptions(field.source, lists)
    const ids = Array.isArray(value) ? value : [value]
    return ids.map((id) => options.find((option) => option.id === id)?.name ?? id).join(', ')
  }
  if (Array.isArray(value)) return value.join(', ')
  return field.type === 'date' ? dayText(value) : value
}
