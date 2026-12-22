import { choiceOptions, sourceList, type ChoiceLists } from '../domain/fields'
import { formatDate, formatNumber } from '../domain/format'
import type { BatchBuiltIn, ChoiceSource, FieldDefinition, FieldValue, OptionList, WinerySettings } from '../domain/types'
import { strings } from '../strings'

const s = strings.settings.fields

/** What the winery calls one of the app's batch fields. */
export const batchLabel = (settings: Pick<WinerySettings, 'batchLabels'>, key: BatchBuiltIn) =>
  settings.batchLabels?.[key]?.trim() || strings.batches.builtIns[key]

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
      return s.summary[field.type]
  }
}

/** A date field's YYYY-MM-DD as the winery writes dates, on that day wherever it's read. */
function dayText(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return year && month && day ? formatDate(new Date(year, month - 1, day)) : value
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
