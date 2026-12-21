import { isBatchNumberFormat, isCurrencyCode, winerySettings } from '../domain/domain'
import { dosageUnitsOf, measuresIngredient, restateDose } from '../domain/dosage'
import { isProvidedForm, removedProvidedForms, wineryForms } from '../domain/forms'
import { fromMeters, roomLimits, sideInRange } from '../domain/layout'
import { categoryInUse, cellarRemoval, gradeInUse, productInUse, varietyInUse, type CellarRemoval } from '../domain/removal'
import type {
  AnalysisDefinition,
  CategoryDefinition,
  Cellar,
  DateStyle,
  DosageUnit,
  FermentationStageTemplate,
  FormTemplate,
  LengthUnit,
  MapSide,
  MetricId,
  WebLink,
  WorkerAddable,
  QualityGradeDefinition,
  TreatmentApplicationInput,
  TreatmentProduct,
  VarietyDefinition,
  WinerySettings,
  WorkOrderTemplate,
  WorkOrderType,
} from '../domain/types'
import { strings } from '../strings'
import type { WineryState } from '../storage/wineryData'
import { cleanLinks } from './links'
import { CommandError, type Command } from './winery'

const s = strings.settings

const slugify = (value: string) =>
  value
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const newId = (name: string) => `${slugify(name) || 'item'}-${crypto.randomUUID().slice(0, 8)}`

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
  }
  return { changes: { varieties: upsert(state.varieties, variety) }, notice: savedNotice(input.id, name) }
}

export const saveGrade: Command<{ id?: string; name: string }> = (state, input) => {
  const name = uniqueName(input.name, state.qualityGrades, input.id, s.grades.grade)
  const grade: QualityGradeDefinition = {
    id: input.id ?? newId(name),
    name,
    active: state.qualityGrades.find((item) => item.id === input.id)?.active ?? true,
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
}

export const saveWorkOrderTemplate: Command<TemplateInput> = (state, input) => {
  const name = uniqueName(input.name, state.workOrderTemplates, input.id, s.orders.template)
  const estimate = input.estimate.trim()
  const minutes = estimate === '' ? undefined : Number(estimate)
  if (minutes !== undefined && !(Number.isInteger(minutes) && minutes >= 0)) {
    throw new CommandError(s.orders.estimateInvalid)
  }
  const template: WorkOrderTemplate = {
    id: input.id ?? newId(name),
    name,
    type: input.type,
    estimatedMinutes: minutes,
    description: input.description.trim(),
    active: state.workOrderTemplates.find((item) => item.id === input.id)?.active ?? true,
  }
  return {
    changes: { workOrderTemplates: upsert(state.workOrderTemplates, template) },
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

export const toggleActive: Command<{ collection: Switchable; id: string }> = (state, { collection, id }) => {
  const items = state[collection] as Array<{ id: string; active: boolean }>
  const next = items.map((item) => (item.id === id ? { ...item, active: !item.active } : item))
  return { changes: { [collection]: next } as Partial<WineryState> }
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
const coreAnalyses = ['density', 'temperature']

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
  /** In the order they're recorded. */
  metricIds: MetricId[]
}

/** Saves a reading set (#8). A provided one becomes the winery's own copy under the same id. */
export const saveReadingSet: Command<ReadingSetInput> = (state, input) => {
  const settings = winerySettings(state.settings)
  const sets = wineryForms(settings, 'reading')
  if (input.id && !sets.some((set) => set.id === input.id)) throw new CommandError(s.forms.missing)
  const name = uniqueName(input.name, sets, input.id, s.forms.set)
  const metricIds = [...new Set(input.metricIds)].filter((id) => state.analysisDefinitions.some((definition) => definition.id === id))
  if (metricIds.length === 0) throw new CommandError(s.forms.measurementsRequired)
  const set: FormTemplate = { id: input.id ?? newId(name), kind: 'reading', name, items: metricIds.map((metricId) => ({ metricId })) }
  return {
    changes: { settings: [{ ...settings, forms: upsert(settings.forms ?? [], set) }] },
    notice: savedNotice(input.id, name),
  }
}

/** Deletes a reading set. A provided one stays deleted until restored; readings recorded with it stay. */
export const deleteReadingSet: Command<string> = (state, id) => {
  const settings = winerySettings(state.settings)
  const set = wineryForms(settings, 'reading').find((item) => item.id === id)
  if (!set) throw new CommandError(s.forms.missing)
  const forms = (settings.forms ?? []).filter((item) => item.id !== id)
  const removedForms = isProvidedForm(id) ? [...(settings.removedForms ?? []), id] : settings.removedForms
  return { changes: { settings: [{ ...settings, forms, removedForms }] }, notice: s.forms.deleted(set.name) }
}

/** Brings back the provided reading sets an owner deleted, as provided. */
export const restoreReadingSets: Command<void> = (state) => {
  const settings = winerySettings(state.settings)
  const restored = removedProvidedForms(settings, 'reading')
  if (restored.length === 0) throw new CommandError(s.forms.missing)
  const ids = restored.map((set) => set.id)
  return {
    changes: { settings: [{ ...settings, removedForms: (settings.removedForms ?? []).filter((id) => !ids.includes(id)) }] },
    notice: s.forms.restored(restored.map((set) => set.name).join(', ')),
  }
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
