import type {
  Batch,
  CategoryDefinition,
  Cellar,
  ChoiceSource,
  FieldDefinition,
  FieldTarget,
  FieldType,
  FieldValue,
  ListItem,
  PlannedOperation,
  QualityGradeDefinition,
  TreatmentProduct,
  VarietyDefinition,
  WinerySettings,
  WorkOrder,
} from './types'

/** An option a choice field offers: an item of the list it draws on. */
export interface ChoiceOption {
  id: string
  name: string
  /** Off: no longer offered, though values that name it stay. */
  active: boolean
}

/** The lists a choice field can draw on. */
export interface ChoiceLists {
  categories: CategoryDefinition[]
  varieties: VarietyDefinition[]
  qualityGrades: QualityGradeDefinition[]
  cellars: Cellar[]
  treatmentProducts: TreatmentProduct[]
  listItems: ListItem[]
}

/** The lists in Settings a choice field can draw on, besides owners' own. */
export const builtInSources: Exclude<ChoiceSource, `list:${string}`>[] = ['categories', 'varieties', 'grades', 'cellars', 'products']

export const listSource = (listId: string): ChoiceSource => `list:${listId}`

/** The id of the owner's list a source names, if it names one. */
export const sourceList = (source: ChoiceSource | undefined) => (source?.startsWith('list:') ? source.slice(5) : undefined)

/** The winery's fields for a kind of record, in the order they were added. */
export const wineryFields = (settings: Pick<WinerySettings, 'fields'>, target: FieldTarget) =>
  (settings.fields ?? []).filter((field) => field.target === target)

/** The options a choice field offers, from the list it draws on. */
export function choiceOptions(source: ChoiceSource | undefined, lists: ChoiceLists): ChoiceOption[] {
  const listed = (items: Array<{ id: string; name: string; active?: boolean }>) =>
    items.map((item) => ({ id: item.id, name: item.name, active: item.active !== false }))
  if (source === 'categories') return listed(lists.categories)
  if (source === 'varieties') return listed(lists.varieties)
  if (source === 'grades') return listed(lists.qualityGrades)
  if (source === 'cellars') return listed(lists.cellars)
  if (source === 'products') return listed(lists.treatmentProducts)
  const listId = sourceList(source)
  return listId ? listed(lists.listItems.filter((item) => item.listId === listId)) : []
}

/** The kinds of field each record kind can have: readings' numbers are their measurements; only work orders have steps (#15). */
export const fieldTypesFor = (target: FieldTarget): FieldType[] =>
  target === 'reading'
    ? ['text', 'choice', 'yes-no']
    : target === 'work-order'
      ? ['step', 'text', 'number', 'choice', 'date', 'yes-no']
      : ['text', 'number', 'choice', 'date', 'yes-no']

/** The filtration a move's plan records, if it filters (#16). */
export const planFiltration = (plan: PlannedOperation | undefined) =>
  plan?.kind === 'rack' || plan?.kind === 'split' || plan?.kind === 'blend' ? plan.input.filtration : undefined

/** What of a work order holds field values. */
type OrderValues = Pick<WorkOrder, 'fields' | 'round'> & Partial<Pick<WorkOrder, 'operation'>>

/**
 * Every set of field values kept: each batch's own, those given with its readings (#8), each work
 * order's (#15), those typed for each wine or tank in a table for several, not yet booked, and a
 * planned move's filtration (#16), not yet finalized.
 */
const valuesIn = (batches: Batch[], workOrders: OrderValues[]) => [
  ...batches.flatMap((batch) => [batch.fields, ...batch.events.map((event) => event.fields)]),
  ...workOrders.flatMap((order) => [
    order.fields,
    ...(order.round?.kind === 'analysis' ? Object.values(order.round.fieldValues ?? {}) : []),
    ...(order.round?.kind === 'tanks' ? Object.values(order.round.values ?? {}) : []),
    planFiltration(order.operation)?.fields,
  ]),
]

/** True once a record has a value for the field: it can then only be turned off, and its type can't change. */
export const fieldInUse = (fieldId: string, batches: Batch[], workOrders: OrderValues[] = []) =>
  valuesIn(batches, workOrders).some((values) => values?.[fieldId] !== undefined)

/** The fields that take their options from an owner's list. */
export const fieldsUsingList = (settings: Pick<WinerySettings, 'fields'>, listId: string): FieldDefinition[] =>
  (settings.fields ?? []).filter((field) => sourceList(field.source) === listId)

/** True once a record has chosen the option in a field that draws on its list. */
export function listItemInUse(
  item: Pick<ListItem, 'id' | 'listId'>,
  settings: Pick<WinerySettings, 'fields'>,
  batches: Batch[],
  workOrders: OrderValues[] = [],
) {
  const fieldIds = fieldsUsingList(settings, item.listId).map((field) => field.id)
  return valuesIn(batches, workOrders).some((values) =>
    fieldIds.some((id) => {
      const value = values?.[id]
      return value === item.id || (Array.isArray(value) && value.includes(item.id))
    }),
  )
}

/** What a field's input holds until saved: text as typed, yes or no (or a ticked step) as "yes" or "no", or the chosen options' ids. */
export type FieldDraft = string | string[]

/** A field's value from its input: undefined when left empty (or a step not ticked), null when a number isn't one. */
export function valueFromDraft(field: FieldDefinition, draft: FieldDraft | undefined): FieldValue | undefined | null {
  if (Array.isArray(draft)) return draft.length > 0 ? draft : undefined
  const text = draft?.trim() ?? ''
  if (field.type === 'step') return text === 'yes' ? true : undefined
  if (text === '') return undefined
  if (field.type === 'number') return Number.isFinite(Number(text)) ? Number(text) : null
  if (field.type === 'yes-no') return text === 'yes'
  return field.type === 'choice' && field.multiple ? [text] : text
}

/** A value as its field's input shows it. */
export function draftFromValue(field: FieldDefinition, value: FieldValue | undefined): FieldDraft {
  const several = field.type === 'choice' && field.multiple === true
  if (value === undefined) return several ? [] : ''
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  if (typeof value === 'number') return String(value)
  if (Array.isArray(value)) return several ? value : (value[0] ?? '')
  return several ? [value] : value
}

/**
 * The values a form's fields were given, by field id, without empty ones;
 * the fields that must be filled in and weren't; and the first number that isn't one.
 */
export function formValues(rows: Array<{ field: FieldDefinition; required: boolean }>, drafts: Record<string, FieldDraft>) {
  const values: Record<string, FieldValue> = {}
  const missing: string[] = []
  let invalid: string | undefined
  for (const { field, required } of rows) {
    const value = valueFromDraft(field, drafts[field.id])
    if (value === null) invalid ??= field.label
    else if (value !== undefined) values[field.id] = value
    else if (required) missing.push(field.label)
  }
  return { values, missing, invalid }
}
