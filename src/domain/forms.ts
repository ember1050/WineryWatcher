import type {
  AnalysisDefinition,
  BatchBuiltIn,
  BatchForm,
  BatchFormItem,
  FieldDefinition,
  FormKind,
  FormTemplate,
  ReadingSet,
  WinerySettings,
} from './types'

/** The forms every winery starts with. An owner can change, copy, or delete them. */
export const providedForms: FormTemplate[] = [
  {
    id: 'reading-fermentation-check',
    kind: 'reading',
    name: 'Fermentation check',
    // Where the sample was taken: a reading note new wineries start with (#8); wineries without it aren't asked.
    items: [{ metricId: 'density' }, { metricId: 'temperature' }, { fieldId: 'field-sample-from' }],
  },
  {
    id: 'reading-lab-panel',
    kind: 'reading',
    name: 'Lab panel',
    items: [{ metricId: 'ph' }, { metricId: 'ta' }, { metricId: 'free-so2' }, { metricId: 'total-so2' }, { metricId: 'alcohol' }],
  },
  {
    // New batch as it was before batch forms.
    id: 'batch-standard',
    kind: 'batch',
    name: 'Standard',
    items: [
      { builtIn: 'category' },
      { builtIn: 'variety' },
      { builtIn: 'started' },
      { builtIn: 'number' },
      { builtIn: 'volume' },
      { builtIn: 'grade' },
      { builtIn: 'sugar' },
    ],
  },
]

type FormOf<K extends FormKind> = Extract<FormTemplate, { kind: K }>

export const isProvidedForm = (id: string) => providedForms.some((form) => form.id === id)

const ofKind =
  <K extends FormKind>(kind: K) =>
  (form: FormTemplate): form is FormOf<K> =>
    form.kind === kind

/**
 * A winery's forms of one kind: the provided ones it hasn't deleted, as it
 * changed them if it did, then its own in the order they were added.
 */
export function wineryForms<K extends FormKind>(settings: Pick<WinerySettings, 'forms' | 'removedForms'>, kind: K): FormOf<K>[] {
  const own = (settings.forms ?? []).filter(ofKind(kind))
  const removed = settings.removedForms ?? []
  return [
    ...providedForms
      .filter(ofKind(kind))
      .filter((form) => !removed.includes(form.id))
      .map((form) => own.find((copy) => copy.id === form.id) ?? form),
    ...own.filter((form) => !isProvidedForm(form.id)),
  ]
}

/** The provided forms of a kind an owner deleted, which can be restored. */
export const removedProvidedForms = <K extends FormKind>(settings: Pick<WinerySettings, 'removedForms'>, kind: K): FormOf<K>[] =>
  providedForms.filter(ofKind(kind)).filter((form) => (settings.removedForms ?? []).includes(form.id))

/** The forms New batch offers: the winery's, or the provided one should none be left. */
export function batchForms(settings: Pick<WinerySettings, 'forms' | 'removedForms'>): BatchForm[] {
  const forms = wineryForms(settings, 'batch')
  return forms.length > 0 ? forms : providedForms.filter(ofKind('batch'))
}

/** The measurements a reading set records, in its order: those the winery has and shows. */
export function setMeasurements(set: ReadingSet, definitions: AnalysisDefinition[]) {
  return set.items.flatMap((item) =>
    'metricId' in item ? definitions.filter((definition) => definition.id === item.metricId && !definition.hidden) : [],
  )
}

/** A row of the reading form a set gives: a measurement, or a field and whether it must be filled in. */
export type ReadingRow = { definition: AnalysisDefinition } | { field: FieldDefinition; required: boolean }

/** What a reading set asks for, in its order: the measurements shown, and the fields that are on (#8). */
export function readingSetRows(set: ReadingSet, definitions: AnalysisDefinition[], fields: FieldDefinition[]): ReadingRow[] {
  return set.items.flatMap((item): ReadingRow[] => {
    if ('metricId' in item) {
      return definitions.filter((definition) => definition.id === item.metricId && !definition.hidden).map((definition) => ({ definition }))
    }
    const field = fields.find((entry) => entry.id === item.fieldId && entry.target === 'reading')
    return field?.active ? [{ field, required: item.required === true }] : []
  })
}

/** The app's batch fields, in the order New batch asked for them before batch forms; designation came later. */
export const batchBuiltIns: BatchBuiltIn[] = ['category', 'variety', 'started', 'number', 'volume', 'grade', 'sugar', 'designation']

/** On every batch form, as starting a batch needs them. */
export const alwaysOnBatchForm: BatchBuiltIn[] = ['category', 'variety', 'started', 'number', 'volume']

/** The app's batch fields that can be left empty, so a form may require them. */
export const blankableBuiltIns: BatchBuiltIn[] = ['sugar', 'designation']

/** Identifies a batch form row, whichever kind of field it shows. */
export const batchItemKey = (item: BatchFormItem) => ('builtIn' in item ? `builtIn:${item.builtIn}` : `field:${item.fieldId}`)

/**
 * A batch form's rows as kept: each once, without fields the winery deleted,
 * and with every field starting a batch needs, should one be missing.
 */
export function batchFormItems(form: BatchForm, fields: FieldDefinition[]): BatchFormItem[] {
  const seen = new Set<string>()
  const items = form.items.filter((item) => {
    const key = batchItemKey(item)
    if (seen.has(key)) return false
    seen.add(key)
    return 'builtIn' in item
      ? batchBuiltIns.includes(item.builtIn)
      : fields.some((field) => field.id === item.fieldId && field.target === 'batch')
  })
  const missing = alwaysOnBatchForm.filter((builtIn) => !seen.has(`builtIn:${builtIn}`))
  return [...items, ...missing.map((builtIn) => ({ builtIn }))]
}

/** A row New batch shows, and whether it has to be filled in. */
export type BatchFormRow = { builtIn: BatchBuiltIn; required: boolean } | { field: FieldDefinition; required: boolean }

/** What New batch asks for with a form, in order: its rows, less the winery's fields that are off. */
export function batchFormRows(form: BatchForm, fields: FieldDefinition[]): BatchFormRow[] {
  return batchFormItems(form, fields).flatMap((item): BatchFormRow[] => {
    if ('builtIn' in item) {
      const required = alwaysOnBatchForm.includes(item.builtIn) || (blankableBuiltIns.includes(item.builtIn) && item.required === true)
      return [{ builtIn: item.builtIn, required }]
    }
    const field = fields.find((entry) => entry.id === item.fieldId)
    return field?.active ? [{ field, required: item.required === true }] : []
  })
}
