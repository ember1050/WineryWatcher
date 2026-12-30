import { densityScale, wineryDensityUnit } from '../domain/density'
import { isBatchNumberFormat, isCurrencyCode, winerySettings } from '../domain/domain'
import { dosageUnitsOf, measuresIngredient, restateDose } from '../domain/dosage'
import { builtInSources, fieldInUse, fieldsUsingList, fieldTypesFor, listItemInUse, listSource, wineryFields } from '../domain/fields'
import { stepTemplateChoices } from '../domain/workOrderSteps'
import { batchBuiltIns, batchFormItems, blankableBuiltIns, isProvidedForm, removedProvidedForms, wineryForms } from '../domain/forms'
import { fromMeters, roomLimits, sideInRange } from '../domain/layout'
import { placed } from '../domain/positions'
import { categoryInUse, cellarRemoval, gradeInUse, productInUse, varietyInUse, type CellarRemoval } from '../domain/removal'
import type {
  AnalysisDefinition,
  BatchBuiltIn,
  BatchForm,
  BatchFormItem,
  CategoryDefinition,
  Cellar,
  ChoiceSource,
  DateStyle,
  DosageUnit,
  FermentationStageTemplate,
  FieldDefinition,
  FieldTarget,
  FieldType,
  FormItem,
  FormKind,
  LengthUnit,
  ListItem,
  MapSide,
  OptionList,
  Positioned,
  QualityGradeDefinition,
  ReadingSet,
  TemplateProduct,
  TreatmentApplicationInput,
  TreatmentProduct,
  VarietyDefinition,
  WebLink,
  WinerySettings,
  WorkerAddable,
  WorkOrderBuiltIn,
  WorkOrderFieldItem,
  WorkOrderTemplate,
  WorkOrderType,
} from '../domain/types'
import { forSeveralTanks } from '../domain/rounds'
import { workOrderBuiltIns } from '../domain/workOrderFields'
import { strings } from '../strings'
import type { WineryState } from '../storage/wineryData'
import { batchLabel, workOrderLabel } from './fields'
import { cleanLinks } from './links'
import { CommandError, type Command } from './winery'

const s = strings.settings

const slugify = (value: string) =>
  value
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const newId = (name: string) => `${slugify(name) || 'item'}-${crypto.randomUUID().slice(0, 8)}`

/** The trimmed name, provided no other item in the list uses it. */
function uniqueName(name: string, items: Array<{ id: string; name: string }>, id: string | undefined, thing: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new CommandError(s.nameRequired(thing))
  const lower = trimmed.toLocaleLowerCase()
  if (items.some((item) => item.id !== id && item.name.toLocaleLowerCase() === lower)) {
    throw new CommandError(s.nameTaken(thing))
  }
  return trimmed
}

const abbreviate = (abbreviation: string, name: string) =>
  abbreviation.trim().toUpperCase() || name.slice(0, 3).toUpperCase()

/** An item's place in its list, kept when it's edited. */
const keptPlace = (existing: Positioned | undefined) => (existing?.position === undefined ? {} : { position: existing.position })

function upsert<T extends { id: string }>(items: T[], item: T) {
  return items.some((existing) => existing.id === item.id)
    ? items.map((existing) => (existing.id === item.id ? item : existing))
    : [...items, item]
}

/** Saving an edit confirms it; a new item shows up in its list instead. */
const savedNotice = (id: string | undefined, name: string) => (id ? strings.common.saved(name) : undefined)

export const saveNumbering: Command<Pick<WinerySettings, 'batchNumberFormat' | 'autoBatchNumbers'>> = (
  state,
  input,
) => {
  const batchNumberFormat = input.batchNumberFormat.trim()
  if (!isBatchNumberFormat(batchNumberFormat)) throw new CommandError(s.numbering.needsRunningNumber)
  return {
    changes: { settings: [{ ...winerySettings(state.settings), ...input, batchNumberFormat }] },
    notice: s.numbering.saved,
  }
}

export const saveCurrency: Command<string> = (state, input) => {
  const currency = input.trim().toUpperCase()
  if (!isCurrencyCode(currency)) throw new CommandError(s.prices.currencyInvalid)
  return { changes: { settings: [{ ...winerySettings(state.settings), currency }] }, notice: s.prices.saved }
}

export const saveWorkerAdds: Command<WorkerAddable[]> = (state, workerAdds) => ({
  changes: { settings: [{ ...winerySettings(state.settings), workerAdds }] },
  notice: s.workerAdds.saved,
})

export const saveLengthUnit: Command<LengthUnit> = (state, lengthUnit) => ({
  changes: { settings: [{ ...winerySettings(state.settings), lengthUnit }] },
  notice: s.units.saved,
})

export const saveDateStyle: Command<DateStyle> = (state, dateStyle) => ({
  changes: { settings: [{ ...winerySettings(state.settings), dateStyle }] },
  notice: s.dates.saved,
})

/** How many weeks before an empty barrel's sulfur, or its holding water, is due again. */
export const saveBarrelCare: Command<{ sulfurEveryWeeks: string; topUpEveryWeeks: string }> = (state, input) => {
  const weeks = [input.sulfurEveryWeeks, input.topUpEveryWeeks].map(Number)
  if (weeks.some((value) => !Number.isInteger(value) || value < 1 || value > 26)) {
    throw new CommandError(strings.barrels.settings.invalid)
  }
  const [sulfurEveryWeeks, topUpEveryWeeks] = weeks
  return {
    changes: { settings: [{ ...winerySettings(state.settings), sulfurEveryWeeks, topUpEveryWeeks }] },
    notice: strings.barrels.settings.saved,
  }
}

/** The densities a winery may call dry: −20 to +10 °Oe. */
const dryRange = [0.98, 1.01] as const

/** How often a fermenting wine is due a check, and the density at or below which one without a plan is dry (Emma 2026-12-28). */
export const saveFermentationChecks: Command<{ checkEveryHours: string; dryAtSg: number }> = (state, input) => {
  const c = strings.checks.settings
  const checkEveryHours = Number(input.checkEveryHours)
  if (!Number.isInteger(checkEveryHours) || checkEveryHours < 1 || checkEveryHours > 168) throw new CommandError(c.invalidHours)
  const { dryAtSg } = input
  if (!Number.isFinite(dryAtSg) || dryAtSg < dryRange[0] || dryAtSg > dryRange[1]) {
    const scale = densityScale(wineryDensityUnit(state.analysisDefinitions))
    throw new CommandError(c.invalidDry(scale.format(dryRange[0]), scale.format(dryRange[1])))
  }
  return {
    changes: { settings: [{ ...winerySettings(state.settings), checkEveryHours, dryAtSg }] },
    notice: c.saved,
  }
}

export const saveCellar: Command<{ id?: string; name: string; description: string }> = (state, input) => {
  const name = uniqueName(input.name, state.cellars, input.id, s.cellars.thing)
  const existing = state.cellars.find((cellar) => cellar.id === input.id)
  const cellar: Cellar = { ...existing, id: input.id ?? newId(name), name, description: input.description.trim() }
  return { changes: { cellars: upsert(state.cellars, cellar) }, notice: savedNotice(input.id, name) }
}

/** Why a cellar can't be deleted yet, or null when it can. */
export function cellarProblem(removal: CellarRemoval) {
  if (removal.last) return s.cellars.lastOne
  if (removal.tanks > 0) return s.cellars.hasTanks(removal.tanks)
  return null
}

/**
 * Deletes a cellar no tank in use stands in, with the sections drawn on its
 * map. Archived tanks that stood there keep their history.
 */
export const deleteCellar: Command<string> = (state, id) => {
  const cellar = state.cellars.find((item) => item.id === id)
  if (!cellar) throw new CommandError(s.cellars.missing)
  const removal = cellarRemoval(id, state)
  const problem = cellarProblem(removal)
  if (problem) throw new CommandError(problem)
  return {
    changes: {
      cellars: state.cellars.filter((item) => item.id !== id),
      ...(removal.sections > 0 ? { cellarSections: state.cellarSections.filter((section) => section.cellarId !== id) } : {}),
    },
    notice: s.cellars.deleted(cellar.name),
  }
}

/** Saves a cellar's room from the layout editor: its size in meters, both sides or neither, and its north side. */
export const saveRoom: Command<{ cellarId: string; widthM?: number; lengthM?: number; north: MapSide }> = (
  state,
  { cellarId, widthM, lengthM, north },
) => {
  const cellar = state.cellars.find((item) => item.id === cellarId)
  if (!cellar) throw new CommandError(strings.map.room.cellarMissing)
  const unit = winerySettings(state.settings).lengthUnit
  const sides = [widthM, lengthM].filter((side) => side !== undefined)
  if (sides.length === 1) throw new CommandError(strings.map.room.sizeRequired)
  if (!sides.every((side) => sideInRange(fromMeters(side, unit), unit))) {
    throw new CommandError(strings.map.room.sizeRange(roomLimits[unit].min, roomLimits[unit].max, strings.units[unit].short))
  }
  return { changes: { cellars: upsert(state.cellars, { ...cellar, widthM, lengthM, north }) } }
}

type DefinitionInput = { id?: string; name: string; abbreviation: string }

export const saveCategory: Command<DefinitionInput> = (state, input) => {
  const name = uniqueName(input.name, state.categories, input.id, s.wine.category)
  const category: CategoryDefinition = {
    id: input.id ?? newId(name),
    name,
    abbreviation: abbreviate(input.abbreviation, name),
    active: state.categories.find((item) => item.id === input.id)?.active ?? true,
    ...keptPlace(state.categories.find((item) => item.id === input.id)),
  }
  return { changes: { categories: upsert(state.categories, category) }, notice: savedNotice(input.id, name) }
}

export const saveVariety: Command<DefinitionInput & { categoryId: string }> = (state, input) => {
  const name = uniqueName(input.name, state.varieties, input.id, s.wine.variety)
  const variety: VarietyDefinition = {
    id: input.id ?? newId(name),
    name,
    categoryId: input.categoryId,
    abbreviation: abbreviate(input.abbreviation, name),
    active: state.varieties.find((item) => item.id === input.id)?.active ?? true,
    ...keptPlace(state.varieties.find((item) => item.id === input.id)),
  }
  return { changes: { varieties: upsert(state.varieties, variety) }, notice: savedNotice(input.id, name) }
}

export const saveGrade: Command<{ id?: string; name: string }> = (state, input) => {
  const name = uniqueName(input.name, state.qualityGrades, input.id, s.grades.grade)
  const grade: QualityGradeDefinition = {
    id: input.id ?? newId(name),
    name,
    active: state.qualityGrades.find((item) => item.id === input.id)?.active ?? true,
    ...keptPlace(state.qualityGrades.find((item) => item.id === input.id)),
  }
  return { changes: { qualityGrades: upsert(state.qualityGrades, grade) }, notice: savedNotice(input.id, name) }
}

export interface TemplateInput {
  id?: string
  name: string
  type: WorkOrderType
  /** As typed; empty for none. */
  estimate: string
  description: string
  /** What the worker fills in (#15), checklist steps typed into it among them (1A); left out, the template keeps its own. */
  items?: TemplateItem[]
  /** The reading set to measure; empty for none, left out to keep the template's. */
  readingSetId?: string
  /** Templates whose orders become each order's steps (#15); left out, the template keeps its own. */
  stepTemplateIds?: string[]
  /** One order for several tanks, a row each (#15), for general work or a cleaning; left out, the template keeps its own. */
  severalTanks?: boolean
  /** A Treatment's products, doses as typed (Emma 2026-12-30, 1A); left out, the template keeps its own. */
  products?: Array<{ productId: string; dosage: string; dosageUnit: DosageUnit }>
}

/** A checklist step typed into a template (Emma 2026-12-30, 1A): a work-order field once the template is saved. */
export interface NewStepItem {
  newStep: string
  required: boolean
}

export type TemplateItem = WorkOrderFieldItem | NewStepItem

export const saveWorkOrderTemplate: Command<TemplateInput> = (state, input) => {
  const name = uniqueName(input.name, state.workOrderTemplates, input.id, s.orders.template)
  const estimate = input.estimate.trim()
  const minutes = estimate === '' ? undefined : Number(estimate)
  if (minutes !== undefined && !(Number.isInteger(minutes) && minutes >= 0)) {
    throw new CommandError(s.orders.estimateInvalid)
  }
  const existing = state.workOrderTemplates.find((item) => item.id === input.id)
  const settings = winerySettings(state.settings)
  // A step typed in is the winery's step of that name, or a new one.
  const fields = [...(settings.fields ?? [])]
  const resolved = input.items?.map((item): WorkOrderFieldItem => {
    if (!('newStep' in item)) return item
    const label = item.newStep.trim()
    const lower = label.toLocaleLowerCase()
    const known = fields.find((field) => field.target === 'work-order' && field.type === 'step' && field.label.toLocaleLowerCase() === lower)
    if (known) return { fieldId: known.id, required: item.required }
    if (!label) throw new CommandError(s.orders.stepTaken(''))
    const taken = fields.find((field) => field.target === 'work-order' && field.label.toLocaleLowerCase() === lower)
    if (taken) throw new CommandError(s.orders.stepTaken(taken.label))
    const made = { id: newId(label), target: 'work-order' as const, label, type: 'step' as const, active: true }
    fields.push(made)
    return { fieldId: made.id, required: item.required }
  })
  const madeFields = fields.length > (settings.fields ?? []).length
  const fieldIds = new Set(wineryFields({ ...settings, fields }, 'work-order').map((field) => field.id))
  const items = resolved?.filter((item, index, all) => fieldIds.has(item.fieldId) && all.findIndex((other) => other.fieldId === item.fieldId) === index)
  const id = input.id ?? newId(name)
  // Only templates that may be steps of this one's orders, each once.
  const allowed = new Set(stepTemplateChoices({ id, type: input.type }, state.workOrderTemplates).map((item) => item.id))
  const stepTemplateIds = input.stepTemplateIds?.filter((stepId, index, all) => allowed.has(stepId) && all.indexOf(stepId) === index)
  // A treatment's products, each a product of the winery's at a dose above zero.
  const products = input.products?.map((row): TemplateProduct => {
    const product = state.treatmentProducts.find((item) => item.id === row.productId)
    const dosage = Number(row.dosage)
    if (!product) throw new CommandError(strings.workOrders.round.productMissing)
    if (!(dosage > 0)) throw new CommandError(strings.workOrders.additions.doseInvalid)
    return { productId: product.id, dosage, dosageUnit: row.dosageUnit }
  })
  const template: WorkOrderTemplate = {
    // What a later version of the app adds to a template stays when this one saves it.
    ...existing,
    id,
    name,
    type: input.type,
    estimatedMinutes: minutes,
    description: input.description.trim(),
    active: existing?.active ?? true,
    items: items ?? existing?.items,
    readingSetId: input.readingSetId === undefined ? existing?.readingSetId : input.readingSetId || undefined,
    stepTemplateIds: stepTemplateIds === undefined ? existing?.stepTemplateIds : stepTemplateIds.length > 0 ? stepTemplateIds : undefined,
    severalTanks: forSeveralTanks(input.type) && (input.severalTanks ?? existing?.severalTanks) ? true : undefined,
    products: input.type !== 'Treatment' ? undefined : products === undefined ? existing?.products : products.length > 0 ? products : undefined,
    ...keptPlace(existing),
  }
  return {
    changes: {
      workOrderTemplates: upsert(state.workOrderTemplates, template),
      ...(madeFields ? { settings: [{ ...settings, fields }] } : {}),
    },
    notice: savedNotice(input.id, name),
  }
}

/** Setup lists whose items are switched off to stop offering them, and deleted while nothing uses them. */
export type Switchable =
  | 'categories'
  | 'varieties'
  | 'qualityGrades'
  | 'treatmentProducts'
  | 'planTemplates'
  | 'workOrderTemplates'
  | 'listItems'

export const toggleActive: Command<{ collection: Switchable; id: string }> = (state, { collection, id }) => {
  const items = state[collection] as Array<{ id: string; active: boolean }>
  const next = items.map((item) => (item.id === id ? { ...item, active: !item.active } : item))
  return { changes: { [collection]: next } as Partial<WineryState> }
}

/** Setup lists an owner puts in order, which every menu offering their items follows. */
export type OrderedList = 'categories' | 'varieties' | 'qualityGrades' | 'treatmentProducts' | 'workOrderTemplates' | 'listItems'

/** Puts a list's items in the order they were dragged into; for a list's options, only that list's. */
export const moveItems: Command<{ collection: OrderedList; ids: string[] }> = (state, { collection, ids }) => {
  const items = state[collection] as Array<Positioned & { id: string }>
  if (new Set(ids).size !== ids.length || ids.some((id) => !items.some((item) => item.id === id))) {
    throw new CommandError(s.items.missing)
  }
  return { changes: { [collection]: placed(items, ids) } as Partial<WineryState> }
}

/**
 * Whether a setup item can be deleted: no record carries it. Templates are
 * copied into the plans and work orders made from them, so they always can.
 */
export function canDeleteItem(state: WineryState, collection: Switchable, id: string) {
  switch (collection) {
    case 'categories': {
      const category = state.categories.find((item) => item.id === id)
      return !category || !categoryInUse(category, state)
    }
    case 'varieties': {
      const variety = state.varieties.find((item) => item.id === id)
      return !variety || !varietyInUse(variety, state.batches)
    }
    case 'qualityGrades': {
      const grade = state.qualityGrades.find((item) => item.id === id)
      return !grade || !gradeInUse(grade, state.batches)
    }
    case 'treatmentProducts':
      return !productInUse(id, state)
    case 'planTemplates':
    case 'workOrderTemplates':
      return true
    case 'listItems': {
      const item = state.listItems.find((entry) => entry.id === id)
      return !item || !listItemInUse(item, winerySettings(state.settings), state.batches, state.workOrders)
    }
  }
}

export const deleteSetupItem: Command<{ collection: Switchable; id: string }> = (state, { collection, id }) => {
  const items = state[collection] as Array<{ id: string; name: string }>
  const item = items.find((entry) => entry.id === id)
  if (!item) throw new CommandError(s.items.missing)
  if (!canDeleteItem(state, collection, id)) throw new CommandError(s.items.inUse(item.name))
  return {
    changes: { [collection]: items.filter((entry) => entry.id !== id) } as Partial<WineryState>,
    notice: s.items.deleted(item.name),
  }
}

/** Charts, fermentation plans, and alerts are built on these, so they can only be hidden. */
export const coreAnalyses = ['density', 'temperature']

/** An analysis can be deleted while no reading uses it. */
export function canDeleteAnalysis(state: WineryState, id: string) {
  return (
    !coreAnalyses.includes(id) &&
    !state.batches.some((batch) => batch.observations.some((reading) => reading.metricId === id))
  )
}

export const deleteAnalysisDefinition: Command<string> = (state, id) => {
  const definition = state.analysisDefinitions.find((item) => item.id === id)
  if (!definition) throw new CommandError(s.analyses.missing)
  if (!canDeleteAnalysis(state, id)) throw new CommandError(s.analyses.inUse(definition.name))
  return {
    changes: {
      analysisDefinitions: state.analysisDefinitions.filter((item) => item.id !== id),
      batches: state.batches.map((batch) => ({ ...batch, analyses: batch.analyses.filter((result) => result.id !== id) })),
    },
    notice: s.analyses.deleted(definition.name),
  }
}

export const toggleAnalysisHidden: Command<string> = (state, id) => ({
  changes: {
    analysisDefinitions: state.analysisDefinitions.map((item) =>
      item.id === id ? { ...item, hidden: !item.hidden } : item,
    ),
  },
})

export interface AnalysisInput {
  name: string
  abbreviation: string
  unit: string
  group: AnalysisDefinition['group']
  decimals: string
  defaultValue: string
  min: string
  max: string
}

function rangeEnd(value: string) {
  if (value.trim() === '') return null
  const number = Number(value)
  if (!Number.isFinite(number)) throw new CommandError(s.analyses.numberInvalid)
  return number
}

/**
 * Adds an analysis, with an empty result for it on every batch, or edits one.
 * An edit relabels each batch's latest result; recorded values stay as they are.
 */
export const saveAnalysisDefinition: Command<AnalysisInput & { id?: string }> = (state, input) => {
  const name = uniqueName(input.name, state.analysisDefinitions, input.id, s.analyses.thing)
  const existing = state.analysisDefinitions.find((item) => item.id === input.id)
  const min = rangeEnd(input.min)
  const max = rangeEnd(input.max)
  if (min !== null && max !== null && min >= max) throw new CommandError(s.analyses.rangeInvalid)
  const definition: AnalysisDefinition = {
    id: existing?.id ?? newId(name),
    name,
    abbreviation: input.abbreviation.trim() || name.slice(0, 4),
    unit: input.unit.trim(),
    group: input.group,
    decimals: Math.max(0, Math.floor(Number(input.decimals)) || 0),
    defaultValue: input.defaultValue.trim() === '' ? null : Number(input.defaultValue),
    hidden: existing?.hidden ?? false,
    min,
    max,
  }
  const label = { label: definition.name, abbreviation: definition.abbreviation, unit: definition.unit }
  const batches = existing
    ? state.batches.map((batch) => ({
        ...batch,
        analyses: batch.analyses.map((result) => (result.id === definition.id ? { ...result, ...label } : result)),
      }))
    : state.batches.map((batch) => ({
        ...batch,
        analyses: [...batch.analyses, { id: definition.id, ...label, value: null, observedAt: null }],
      }))
  return {
    changes: { analysisDefinitions: upsert(state.analysisDefinitions, definition), batches },
    notice: savedNotice(input.id, name),
  }
}

export interface ReadingSetInput {
  /** None to add a set. */
  id?: string
  name: string
  /** Its measurements, in the order they're recorded. */
  items: FormItem[]
}

/**
 * Saves a reading set (#8): its measurements, each once. A provided one becomes
 * the winery's own copy under the same id. Rows an older version kept for
 * reading fields, gone since, are dropped.
 */
export const saveReadingSet: Command<ReadingSetInput> = (state, input) => {
  const settings = winerySettings(state.settings)
  const sets = wineryForms(settings, 'reading')
  if (input.id && !sets.some((set) => set.id === input.id)) throw new CommandError(s.forms.missing)
  const name = uniqueName(input.name, sets, input.id, s.forms.set)
  const metricIds = [...new Set(input.items.map((item) => item.metricId))].filter((id) =>
    state.analysisDefinitions.some((definition) => definition.id === id),
  )
  if (metricIds.length === 0) throw new CommandError(s.forms.measurementsRequired)
  const set: ReadingSet = { id: input.id ?? newId(name), kind: 'reading', name, items: metricIds.map((metricId) => ({ metricId })) }
  return {
    changes: { settings: [{ ...settings, forms: upsert(settings.forms ?? [], set) }] },
    notice: savedNotice(input.id, name),
  }
}

/** Deletes a form. A provided one stays deleted until restored; records made with it stay. */
function deleteForm(state: WineryState, kind: FormKind, id: string, missing: string) {
  const settings = winerySettings(state.settings)
  const form = wineryForms(settings, kind).find((item) => item.id === id)
  if (!form) throw new CommandError(missing)
  const forms = (settings.forms ?? []).filter((item) => item.id !== id)
  const removedForms = isProvidedForm(id) ? [...(settings.removedForms ?? []), id] : settings.removedForms
  return { changes: { settings: [{ ...settings, forms, removedForms }] }, notice: s.forms.deleted(form.name) }
}

/** Brings back the provided forms of a kind an owner deleted, as provided. */
function restoreForms(state: WineryState, kind: FormKind, missing: string) {
  const settings = winerySettings(state.settings)
  const restored = removedProvidedForms(settings, kind)
  if (restored.length === 0) throw new CommandError(missing)
  const ids = restored.map((form) => form.id)
  return {
    changes: { settings: [{ ...settings, removedForms: (settings.removedForms ?? []).filter((id) => !ids.includes(id)) }] },
    notice: s.forms.restored(restored.map((form) => form.name).join(', ')),
  }
}

/** Deletes a reading set. A provided one stays deleted until restored; readings recorded with it stay. */
export const deleteReadingSet: Command<string> = (state, id) => deleteForm(state, 'reading', id, s.forms.missing)

/** Brings back the provided reading sets an owner deleted, as provided. */
export const restoreReadingSets: Command<void> = (state) => restoreForms(state, 'reading', s.forms.missing)

export interface BatchFormInput {
  /** None to add a form. */
  id?: string
  name: string
  /** In the order New batch asks for them. */
  items: BatchFormItem[]
}

/** Only the winery's fields and the app's that can be left empty can be required. */
function keptItem(item: BatchFormItem): BatchFormItem {
  const required = item.required === true && (!('builtIn' in item) || blankableBuiltIns.includes(item.builtIn))
  const row = 'builtIn' in item ? { builtIn: item.builtIn } : { fieldId: item.fieldId }
  return required ? { ...row, required } : row
}

/**
 * Saves a batch form (#9), each row once and with every field starting a
 * batch needs. A provided one becomes the winery's own copy under the same id.
 */
export const saveBatchForm: Command<BatchFormInput> = (state, input) => {
  const settings = winerySettings(state.settings)
  const forms = wineryForms(settings, 'batch')
  if (input.id && !forms.some((form) => form.id === input.id)) throw new CommandError(s.batchForms.missing)
  const name = uniqueName(input.name, forms, input.id, s.batchForms.form)
  const draft: BatchForm = { id: input.id ?? newId(name), kind: 'batch', name, items: input.items }
  const form: BatchForm = { ...draft, items: batchFormItems(draft, settings.fields ?? []).map(keptItem) }
  return {
    changes: { settings: [{ ...settings, forms: upsert(settings.forms ?? [], form) }] },
    notice: savedNotice(input.id, name),
  }
}

/** Deletes a batch form; New batch keeps at least one. */
export const deleteBatchForm: Command<string> = (state, id) => {
  const forms = wineryForms(winerySettings(state.settings), 'batch')
  if (forms.length === 1 && forms[0].id === id) throw new CommandError(s.batchForms.lastOne)
  return deleteForm(state, 'batch', id, s.batchForms.missing)
}

export const restoreBatchForms: Command<void> = (state) => restoreForms(state, 'batch', s.batchForms.missing)

/**
 * Every name a record kind's fields go by, so a field never takes another's:
 * a batch's or a work order's built in or not, and a filtration's fields.
 */
function fieldNames(settings: WinerySettings, target: FieldTarget) {
  const own =
    target === 'batch'
      ? batchBuiltIns.map((key) => ({ id: key, name: batchLabel(settings, key) }))
      : target === 'work-order'
        ? workOrderBuiltIns.map((key) => ({ id: key, name: workOrderLabel(settings, key) }))
        : []
  return [...own, ...wineryFields(settings, target).map((field) => ({ id: field.id, name: field.label }))]
}

/** Renames one of the app's batch fields for the winery; an empty name gives it back the app's. */
export const saveBatchLabel: Command<{ key: BatchBuiltIn; label: string }> = (state, { key, label }) => {
  const settings = winerySettings(state.settings)
  const name = uniqueName(label.trim() || strings.batches.builtIns[key], fieldNames(settings, 'batch'), key, s.fields.thing)
  const batchLabels = { ...settings.batchLabels }
  if (name === strings.batches.builtIns[key]) delete batchLabels[key]
  else batchLabels[key] = name
  return { changes: { settings: [{ ...settings, batchLabels }] }, notice: strings.common.saved(name) }
}

/** Renames one of the app's work-order fields for the winery (#15); an empty name gives it back the app's. */
export const saveWorkOrderLabel: Command<{ key: WorkOrderBuiltIn; label: string }> = (state, { key, label }) => {
  const settings = winerySettings(state.settings)
  const name = uniqueName(label.trim() || strings.workOrders.builtIns[key], fieldNames(settings, 'work-order'), key, s.fields.thing)
  const workOrderLabels = { ...settings.workOrderLabels }
  if (name === strings.workOrders.builtIns[key]) delete workOrderLabels[key]
  else workOrderLabels[key] = name
  return { changes: { settings: [{ ...settings, workOrderLabels }] }, notice: strings.common.saved(name) }
}

export interface FieldInput {
  /** None to add a field. */
  id?: string
  target: FieldTarget
  label: string
  type: FieldType
  /** Text: several lines. */
  long: boolean
  /** Number: its unit, and decimals as typed. */
  unit: string
  decimals: string
  /** Choice: where its options come from; "new" makes a list for it, named after it, from `options`. */
  source: ChoiceSource | 'new' | ''
  /** A new list's options, one per line. */
  options: string
  multiple: boolean
}

/** Typed options, each once, in the order typed. */
function typedOptions(text: string) {
  const seen = new Set<string>()
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => {
      const key = line.toLocaleLowerCase()
      if (!line || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

/**
 * Adds a field (#9) or edits one. Once batches have values for a field, its
 * type and where its options come from stay, so the values keep their meaning.
 */
export const saveField: Command<FieldInput> = (state, input) => {
  const settings = winerySettings(state.settings)
  const fields = settings.fields ?? []
  const existing = fields.find((field) => field.id === input.id)
  if (input.id && !existing) throw new CommandError(s.fields.missing)
  const target = existing?.target ?? input.target
  if (!fieldTypesFor(target).includes(input.type)) throw new CommandError(s.fields.typeInvalid)
  const label = uniqueName(input.label, fieldNames(settings, target), input.id, s.fields.thing)
  if (
    existing &&
    fieldInUse(existing.id, state.batches, state.workOrders) &&
    (input.type !== existing.type ||
      (existing.type === 'choice' && (input.source !== existing.source || input.multiple !== (existing.multiple === true))))
  ) {
    throw new CommandError(s.fields.locked(existing.label))
  }
  const base: FieldDefinition = { id: existing?.id ?? newId(label), target, label, type: input.type, active: existing?.active ?? true }
  let lists: OptionList[] = settings.lists ?? []
  let listItems: ListItem[] | undefined
  let field = base
  if (input.type === 'text') field = { ...base, long: input.long }
  if (input.type === 'number') {
    const decimals = input.decimals.trim() === '' ? 0 : Number(input.decimals)
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 6) throw new CommandError(s.fields.decimalsInvalid)
    field = { ...base, unit: input.unit.trim(), decimals }
  }
  if (input.type === 'choice') {
    let source: ChoiceSource
    if (input.source === 'new') {
      const options = typedOptions(input.options)
      if (options.length === 0) throw new CommandError(s.fields.optionsRequired)
      const listName = uniqueName(label, lists, undefined, s.lists.thing)
      const list: OptionList = { id: newId(listName), name: listName }
      lists = [...lists, list]
      listItems = [...state.listItems, ...options.map((name) => ({ id: newId(name), listId: list.id, name, active: true }))]
      source = listSource(list.id)
    } else if (
      (builtInSources as string[]).includes(input.source) ||
      lists.some((list) => listSource(list.id) === input.source)
    ) {
      source = input.source as ChoiceSource
    } else {
      throw new CommandError(s.fields.sourceMissing)
    }
    field = { ...base, source, multiple: input.multiple }
  }
  return {
    changes: {
      settings: [{ ...settings, fields: upsert(fields, field), ...(listItems ? { lists } : {}) }],
      ...(listItems ? { listItems } : {}),
    },
    notice: savedNotice(input.id, label),
  }
}

/** Takes a field off the forms, or puts it back; its values stay either way. */
export const toggleField: Command<string> = (state, id) => {
  const settings = winerySettings(state.settings)
  const fields = settings.fields ?? []
  if (!fields.some((field) => field.id === id)) throw new CommandError(s.fields.missing)
  return { changes: { settings: [{ ...settings, fields: fields.map((field) => (field.id === id ? { ...field, active: !field.active } : field)) }] } }
}

/** Deletes a field no record has a value for, taking it off the forms that ask for it. */
export const deleteField: Command<string> = (state, id) => {
  const settings = winerySettings(state.settings)
  const field = settings.fields?.find((item) => item.id === id)
  if (!field) throw new CommandError(s.fields.missing)
  if (fieldInUse(id, state.batches, state.workOrders)) throw new CommandError(s.fields.inUse(field.label))
  const forms = settings.forms?.map((form) =>
    form.kind === 'batch' ? { ...form, items: form.items.filter((item) => !('fieldId' in item) || item.fieldId !== id) } : form,
  )
  return {
    changes: { settings: [{ ...settings, fields: settings.fields?.filter((item) => item.id !== id), forms }] },
    notice: s.items.deleted(field.label),
  }
}

export const saveList: Command<{ id?: string; name: string }> = (state, input) => {
  const settings = winerySettings(state.settings)
  const lists = settings.lists ?? []
  if (input.id && !lists.some((list) => list.id === input.id)) throw new CommandError(s.lists.missing)
  const name = uniqueName(input.name, lists, input.id, s.lists.thing)
  return {
    changes: { settings: [{ ...settings, lists: upsert(lists, { id: input.id ?? newId(name), name }) }] },
    notice: savedNotice(input.id, name),
  }
}

/** Deletes a list no field takes its options from, with its options. */
export const deleteList: Command<string> = (state, id) => {
  const settings = winerySettings(state.settings)
  const list = settings.lists?.find((item) => item.id === id)
  if (!list) throw new CommandError(s.lists.missing)
  const using = fieldsUsingList(settings, id)
  if (using.length > 0) throw new CommandError(s.lists.inUse(list.name, using.map((field) => field.label)))
  return {
    changes: {
      settings: [{ ...settings, lists: settings.lists?.filter((item) => item.id !== id) }],
      listItems: state.listItems.filter((item) => item.listId !== id),
    },
    notice: s.items.deleted(list.name),
  }
}

export interface ListItemInput {
  /** None to add an option. */
  id?: string
  listId: string
  name: string
  /** The id a new option gets, so a form can choose it as soon as it's added. */
  newId?: string
}

/** Adds an option to a list, as cellar workers may when an owner allows, or renames one. */
export const saveListItem: Command<ListItemInput> = (state, input) => {
  const list = winerySettings(state.settings).lists?.find((item) => item.id === input.listId)
  if (!list) throw new CommandError(s.lists.missing)
  const existing = state.listItems.find((item) => item.id === input.id)
  if (input.id && !existing) throw new CommandError(s.items.missing)
  const siblings = state.listItems.filter((item) => item.listId === list.id)
  const name = uniqueName(input.name, siblings, input.id, s.lists.option)
  const item: ListItem = {
    id: existing?.id ?? input.newId ?? newId(name),
    listId: list.id,
    name,
    active: existing?.active ?? true,
    ...keptPlace(existing),
  }
  return { changes: { listItems: upsert(state.listItems, item) }, notice: savedNotice(input.id, name) }
}

export interface ProductInput {
  id?: string
  name: string
  producer: string
  standardDosage: string
  dosageUnit: TreatmentProduct['dosageUnit']
  inventoryUnit: TreatmentProduct['inventoryUnit']
  /** What the dose measures when it isn't the product itself, such as SO2; empty for the product. */
  ingredient: string
  /** How much of the ingredient the product holds, as a percentage; empty for the product. */
  strength: string
  type: string
  packSize: string
  packUnit: TreatmentProduct['inventoryUnit']
  procedureName: string
  procedure: string
  documents: WebLink[]
}

const mapKept = <T>(list: T[], keep: (item: T) => T) => {
  const next = list.map(keep)
  return next.some((item, index) => item !== list[index]) ? next : list
}

/**
 * Plans and planned orders go on meaning the same doses when a product's
 * settings change. Older ones take the unit they were made in, and a unit the
 * product no longer takes is restated in its new one.
 */
function keepDoses(state: WineryState, before: TreatmentProduct, after: TreatmentProduct) {
  const unchanged =
    before.dosageUnit === after.dosageUnit &&
    before.inventoryUnit === after.inventoryUnit &&
    measuresIngredient(before) === measuresIngredient(after)
  if (unchanged) return {}
  const keep = <T extends { dosage: number; dosageUnit?: DosageUnit }>(item: T): T => {
    const dose = restateDose({ dosage: item.dosage, dosageUnit: item.dosageUnit ?? before.dosageUnit }, before, after)
    return dose.dosage === item.dosage && dose.dosageUnit === item.dosageUnit ? item : { ...item, ...dose }
  }
  const inStages = <S extends FermentationStageTemplate, P extends { stages: S[] }>(plan: P): P => {
    const stages = mapKept(plan.stages, (stage) => {
      const additions = mapKept(stage.additions, (addition) => (addition.productId === after.id ? keep(addition) : addition))
      return additions === stage.additions ? stage : { ...stage, additions }
    })
    return stages === plan.stages ? plan : { ...plan, stages }
  }
  const productOf = (input: TreatmentApplicationInput) =>
    input.productId ?? state.inventoryLots.find((lot) => lot.id === input.lotId)?.productId
  const changes: Partial<WineryState> = {}
  const planTemplates = mapKept(state.planTemplates, inStages)
  if (planTemplates !== state.planTemplates) changes.planTemplates = planTemplates
  const fermentationPlans = mapKept(state.fermentationPlans, inStages)
  if (fermentationPlans !== state.fermentationPlans) changes.fermentationPlans = fermentationPlans
  const workOrders = mapKept(state.workOrders, (order) => {
    if (order.round?.kind === 'treatment' && order.round.productId === after.id) {
      const round = keep(order.round)
      return round === order.round ? order : { ...order, round }
    }
    // Additions still to do take the new unit; those done keep what was added.
    if (order.additions?.some((line) => line.productId === after.id && !line.done)) {
      const additions = mapKept(order.additions, (line) => (line.productId === after.id && !line.done ? keep(line) : line))
      return additions === order.additions ? order : { ...order, additions }
    }
    if (order.operation?.kind !== 'treatment' || productOf(order.operation.input) !== after.id) return order
    const input = keep(order.operation.input)
    return input === order.operation.input ? order : { ...order, operation: { kind: 'treatment' as const, input } }
  })
  if (workOrders !== state.workOrders) changes.workOrders = workOrders
  return changes
}

/**
 * Adds a product or edits one. Its lots take the new name and producer. The
 * stock unit can't change once lots exist, since their amounts are in it.
 */
export const saveProduct: Command<ProductInput> = (state, input) => {
  const name = uniqueName(input.name, state.treatmentProducts, input.id, s.products.thing)
  const standardDosage = Number(input.standardDosage)
  if (!(standardDosage > 0)) throw new CommandError(s.products.dosageRequired)
  const existing = state.treatmentProducts.find((item) => item.id === input.id)
  const hasLots = existing !== undefined && state.inventoryLots.some((lot) => lot.productId === existing.id)
  if (hasLots && input.inventoryUnit !== existing.inventoryUnit) throw new CommandError(s.products.unitLocked)
  const ingredient = input.ingredient.trim()
  const strength = input.strength.trim() === '' ? null : Number(input.strength)
  if (strength !== null && !ingredient) throw new CommandError(s.products.ingredientRequired)
  if (ingredient && !(strength !== null && strength > 0 && strength <= 100)) throw new CommandError(s.products.strengthInvalid)
  if (!dosageUnitsOf(input.inventoryUnit, Boolean(ingredient)).includes(input.dosageUnit)) {
    throw new CommandError(s.products.unitUnsuited(input.dosageUnit))
  }
  const packSize = input.packSize.trim() === '' ? null : Number(input.packSize)
  if (packSize !== null && !(packSize > 0)) throw new CommandError(s.products.packSizeInvalid)
  const producer = input.producer.trim() || s.products.producerMissing
  const product: TreatmentProduct = {
    active: true,
    ...existing,
    id: existing?.id ?? newId(name),
    name,
    type: input.type.trim(),
    producer,
    standardDosage,
    dosageUnit: input.dosageUnit,
    inventoryUnit: input.inventoryUnit,
    ingredient: ingredient || null,
    strength: ingredient ? strength : null,
    packSize,
    packUnit: input.packUnit,
    procedureName: input.procedureName.trim(),
    procedure: input.procedure.trim(),
    documents: cleanLinks(input.documents),
  }
  const changes: Partial<WineryState> = {
    treatmentProducts: upsert(state.treatmentProducts, product),
    ...(existing ? keepDoses(state, existing, product) : {}),
  }
  if (hasLots) {
    changes.inventoryLots = state.inventoryLots.map((lot) =>
      lot.productId === product.id ? { ...lot, product: name, producer } : lot,
    )
  }
  return { changes, notice: savedNotice(input.id, name) }
}
