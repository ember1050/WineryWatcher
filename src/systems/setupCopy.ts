import { defaultSettings, winerySettings } from '../domain/domain'
import { providedForms, wineryForms } from '../domain/forms'
import { inPlace } from '../domain/positions'
import type {
  AnalysisDefinition,
  BatchForm,
  CategoryDefinition,
  FermentationPlanTemplate,
  FieldDefinition,
  FormTemplate,
  ListItem,
  OptionList,
  QualityGradeDefinition,
  ReadingSet,
  TreatmentProduct,
  VarietyDefinition,
  WorkOrderTemplate,
} from '../domain/types'
import { strings } from '../strings'
import { emptyWineryState, starterWineryState, type WineryState } from '../storage/wineryData'
import { coreAnalyses, newId } from './definitions'
import { CommandError, type Command } from './winery'

/** What can be copied from another winery's setup (Emma 2026-12-29, 4B). Forms take in their fields and lists. */
export const setupKinds = ['products', 'measurements', 'varieties', 'grades', 'plans', 'templates', 'forms'] as const
export type SetupKind = (typeof setupKinds)[number]

/** What a copy adds: the changes, and by kind the names it copies and those it skips, already being here. */
export interface SetupCopy {
  changes: Partial<WineryState>
  copied: Record<SetupKind, string[]>
  skipped: Record<SetupKind, string[]>
}

const byKind = () => Object.fromEntries(setupKinds.map((kind) => [kind, [] as string[]])) as Record<SetupKind, string[]>

/** Names match whatever their capitals and the spaces around them. */
const sameName = (left: string, right: string) => left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase()

/** A copy follows the winery's own items, in the order copied, rather than taking the other's place numbers. */
function unplaced<T extends { position?: number }>(item: T): T {
  const copy = { ...item }
  delete copy.position
  return copy
}

/**
 * Another winery's setup as this one would take it: each item of the chosen kinds, with what it uses (a plan's
 * products, a template's fields, lists, reading sets, and steps, a reading set's measurements, a variety's
 * category). One whose name is already here is skipped, and what uses it points to this winery's. A copy keeps
 * its id where this winery has no such id, and takes a new one where it has. Density and temperature, which the
 * app is built on, are the same measurement in every winery, whatever they're called.
 */
export function copySetup(
  source: WineryState,
  target: WineryState,
  kinds: readonly SetupKind[],
  makeId: (name: string) => string = newId,
): SetupCopy {
  const from = winerySettings(source.settings)
  const into = winerySettings(target.settings)
  const copied = byKind()
  const skipped = byKind()
  const out = {
    treatmentProducts: [] as TreatmentProduct[],
    analysisDefinitions: [] as AnalysisDefinition[],
    categories: [] as CategoryDefinition[],
    varieties: [] as VarietyDefinition[],
    qualityGrades: [] as QualityGradeDefinition[],
    planTemplates: [] as FermentationPlanTemplate[],
    workOrderTemplates: [] as WorkOrderTemplate[],
    listItems: [] as ListItem[],
    fields: [] as FieldDefinition[],
    lists: [] as OptionList[],
    forms: [] as FormTemplate[],
  }
  const ids = (items: Array<{ id: string }>) => new Set(items.map((item) => item.id))
  const taken = {
    products: ids(target.treatmentProducts),
    measurements: ids(target.analysisDefinitions),
    categories: ids(target.categories),
    varieties: ids(target.varieties),
    grades: ids(target.qualityGrades),
    plans: ids(target.planTemplates),
    templates: ids(target.workOrderTemplates),
    listItems: ids(target.listItems),
    fields: ids(into.fields ?? []),
    lists: ids(into.lists ?? []),
    // A provided form's id is the app's: a copy of one is the winery's own.
    forms: new Set([...(into.forms ?? []), ...providedForms].map((form) => form.id)),
  }
  const maps = new Map<keyof typeof taken, Map<string, string>>()

  /**
   * Brings one item over once, returning the id this winery knows it by: the one here by that name, or its copy,
   * made with `make` under a free id (set first, so an item that leads back to itself finds it).
   */
  function carry<T extends { id: string }>(
    collection: keyof typeof taken,
    kind: SetupKind,
    item: T,
    name: string,
    here: Array<{ id: string; name: string }>,
    make: (id: string) => void,
    alsoById = false,
  ): string {
    const map = maps.get(collection) ?? new Map<string, string>()
    maps.set(collection, map)
    const known = map.get(item.id)
    if (known !== undefined) return known
    const match = here.find((other) => (alsoById && other.id === item.id) || sameName(other.name, name))
    if (match) {
      map.set(item.id, match.id)
      skipped[kind].push(name)
      return match.id
    }
    const id = taken[collection].has(item.id) ? makeId(name) : item.id
    taken[collection].add(id)
    map.set(item.id, id)
    copied[kind].push(name)
    make(id)
    return id
  }

  const product = (id: string) => {
    const item = source.treatmentProducts.find((each) => each.id === id)
    if (!item) return id
    return carry('products', 'products', item, item.name, target.treatmentProducts, (copy) =>
      out.treatmentProducts.push({ ...unplaced(item), id: copy }),
    )
  }
  const measurement = (id: string) => {
    const item = source.analysisDefinitions.find((each) => each.id === id)
    if (!item) return id
    return carry(
      'measurements',
      'measurements',
      item,
      item.name,
      target.analysisDefinitions,
      (copy) => out.analysisDefinitions.push({ ...item, id: copy }),
      coreAnalyses.includes(item.id),
    )
  }
  const category = (id: string) => {
    const item = source.categories.find((each) => each.id === id)
    if (!item) return id
    return carry('categories', 'varieties', item, item.name, target.categories, (copy) =>
      out.categories.push({ ...unplaced(item), id: copy }),
    )
  }
  const variety = (id: string) => {
    const item = source.varieties.find((each) => each.id === id)
    if (!item) return id
    return carry('varieties', 'varieties', item, item.name, target.varieties, (copy) =>
      out.varieties.push({ ...unplaced(item), id: copy, categoryId: category(item.categoryId) }),
    )
  }
  const grade = (id: string) => {
    const item = source.qualityGrades.find((each) => each.id === id)
    if (!item) return id
    return carry('grades', 'grades', item, item.name, target.qualityGrades, (copy) =>
      out.qualityGrades.push({ ...unplaced(item), id: copy }),
    )
  }
  const plan = (id: string) => {
    const item = source.planTemplates.find((each) => each.id === id)
    if (!item) return id
    return carry('plans', 'plans', item, item.name, target.planTemplates, (copy) =>
      out.planTemplates.push({
        ...item,
        id: copy,
        stages: item.stages.map((stage) => ({
          ...stage,
          additions: stage.additions.map((addition) => ({ ...addition, productId: product(addition.productId) })),
        })),
      }),
    )
  }
  const list = (id: string) => {
    const item = (from.lists ?? []).find((each) => each.id === id)
    if (!item) return id
    return carry('lists', 'forms', item, item.name, into.lists ?? [], (copy) => {
      out.lists.push({ ...item, id: copy })
      for (const option of inPlace(source.listItems).filter((each) => each.listId === item.id)) {
        const optionId = taken.listItems.has(option.id) ? makeId(option.name) : option.id
        taken.listItems.add(optionId)
        out.listItems.push({ ...unplaced(option), id: optionId, listId: copy })
      }
    })
  }
  const field = (id: string) => {
    const item = (from.fields ?? []).find((each) => each.id === id)
    if (!item) return id
    const here = (into.fields ?? []).filter((each) => each.target === item.target).map((each) => ({ id: each.id, name: each.label }))
    return carry('fields', 'forms', item, item.label, here, (copy) => {
      const listId = item.source?.startsWith('list:') ? item.source.slice('list:'.length) : undefined
      out.fields.push({ ...item, id: copy, ...(listId ? { source: `list:${list(listId)}` as const } : {}) })
    })
  }
  /** The app's own form, unchanged on both sides, is the same form: neither copied nor listed. */
  const sameProvided = (item: FormTemplate) =>
    !(from.forms ?? []).some((each) => each.id === item.id) &&
    providedForms.some((each) => each.id === item.id) &&
    wineryForms(into, item.kind).some((each) => each.id === item.id && !(into.forms ?? []).some((own) => own.id === item.id))
  const readingSet = (id: string) => {
    const item = wineryForms(from, 'reading').find((each) => each.id === id)
    if (!item) return id
    if (sameProvided(item)) return item.id
    return carry('forms', 'forms', item, item.name, wineryForms(into, 'reading'), (copy) =>
      out.forms.push({ ...item, id: copy, items: item.items.map((row) => ({ metricId: measurement(row.metricId) })) } satisfies ReadingSet),
    )
  }
  const batchForm = (id: string) => {
    const item = wineryForms(from, 'batch').find((each) => each.id === id)
    if (!item) return id
    if (sameProvided(item)) return item.id
    return carry('forms', 'forms', item, item.name, wineryForms(into, 'batch'), (copy) =>
      out.forms.push({
        ...item,
        id: copy,
        items: item.items.map((row) => ('fieldId' in row ? { ...row, fieldId: field(row.fieldId) } : row)),
      } satisfies BatchForm),
    )
  }
  const template = (id: string): string => {
    const item = source.workOrderTemplates.find((each) => each.id === id)
    if (!item) return id
    return carry('templates', 'templates', item, item.name, target.workOrderTemplates, (copy) => {
      const made: WorkOrderTemplate = { ...unplaced(item), id: copy }
      if (item.items) made.items = item.items.map((row) => ({ ...row, fieldId: field(row.fieldId) }))
      if (item.readingSetId) made.readingSetId = readingSet(item.readingSetId)
      if (item.stepTemplateIds) made.stepTemplateIds = item.stepTemplateIds.map(template)
      // A treatment's products are this winery's of those names (1A).
      if (item.products) made.products = item.products.map((row) => ({ ...row, productId: product(row.productId) }))
      out.workOrderTemplates.push(made)
    })
  }

  if (kinds.includes('products')) inPlace(source.treatmentProducts).forEach((item) => product(item.id))
  if (kinds.includes('measurements')) source.analysisDefinitions.forEach((item) => measurement(item.id))
  if (kinds.includes('varieties')) {
    inPlace(source.categories).forEach((item) => category(item.id))
    inPlace(source.varieties).forEach((item) => variety(item.id))
  }
  if (kinds.includes('grades')) inPlace(source.qualityGrades).forEach((item) => grade(item.id))
  if (kinds.includes('plans')) source.planTemplates.forEach((item) => plan(item.id))
  if (kinds.includes('templates')) inPlace(source.workOrderTemplates).forEach((item) => template(item.id))
  // The app's own fields keep this winery's names; those it hasn't renamed take the other's.
  let batchLabels = into.batchLabels
  let workOrderLabels = into.workOrderLabels
  if (kinds.includes('forms')) {
    for (const item of from.fields ?? []) field(item.id)
    for (const item of from.lists ?? []) list(item.id)
    wineryForms(from, 'reading').forEach((item) => readingSet(item.id))
    wineryForms(from, 'batch').forEach((item) => batchForm(item.id))
    const fill = (mine: Partial<Record<string, string>> | undefined, theirs: Partial<Record<string, string>> | undefined) => {
      const added = Object.entries(theirs ?? {}).filter((entry): entry is [string, string] => Boolean(entry[1]) && !mine?.[entry[0]])
      copied.forms.push(...added.map(([, label]) => label))
      return added.length > 0 ? { ...mine, ...Object.fromEntries(added) } : mine
    }
    batchLabels = fill(into.batchLabels, from.batchLabels) as typeof into.batchLabels
    workOrderLabels = fill(into.workOrderLabels, from.workOrderLabels) as typeof into.workOrderLabels
  }

  const changes: Partial<WineryState> = {}
  if (out.treatmentProducts.length > 0) changes.treatmentProducts = [...target.treatmentProducts, ...out.treatmentProducts]
  if (out.analysisDefinitions.length > 0) changes.analysisDefinitions = [...target.analysisDefinitions, ...out.analysisDefinitions]
  if (out.categories.length > 0) changes.categories = [...target.categories, ...out.categories]
  if (out.varieties.length > 0) changes.varieties = [...target.varieties, ...out.varieties]
  if (out.qualityGrades.length > 0) changes.qualityGrades = [...target.qualityGrades, ...out.qualityGrades]
  if (out.planTemplates.length > 0) changes.planTemplates = [...target.planTemplates, ...out.planTemplates]
  if (out.workOrderTemplates.length > 0) changes.workOrderTemplates = [...target.workOrderTemplates, ...out.workOrderTemplates]
  if (out.listItems.length > 0) changes.listItems = [...target.listItems, ...out.listItems]
  if (out.fields.length > 0 || out.lists.length > 0 || out.forms.length > 0 || batchLabels !== into.batchLabels || workOrderLabels !== into.workOrderLabels) {
    changes.settings = [
      {
        ...into,
        fields: [...(into.fields ?? []), ...out.fields],
        lists: [...(into.lists ?? []), ...out.lists],
        forms: [...(into.forms ?? []), ...out.forms],
        ...(batchLabels ? { batchLabels } : {}),
        ...(workOrderLabels ? { workOrderLabels } : {}),
      },
    ]
  }
  return { changes, copied, skipped }
}

/** How many items a copy adds. */
export const copiedCount = (copy: SetupCopy) => setupKinds.reduce((sum, kind) => sum + copy.copied[kind].length, 0)

/** Copies another winery's setup into this one; the app offers it to owners (Emma 2026-12-29, 4B). */
export const copySetupFrom: Command<{ source: WineryState; kinds: SetupKind[]; wineryName: string }> = (state, input) => {
  const copy = copySetup(input.source, state, input.kinds)
  const count = copiedCount(copy)
  if (count === 0) throw new CommandError(strings.settings.copySetup.nothing)
  return { changes: copy.changes, notice: strings.settings.copySetup.copied(count, input.wineryName) }
}

/** A new winery started from another's setup: one cellar, the usual preferences, and all of the other's setup. */
export function setupStart(source: WineryState): WineryState {
  const base: WineryState = {
    ...emptyWineryState(),
    cellars: starterWineryState().cellars,
    settings: [{ ...defaultSettings, id: 'winery' }],
  }
  return { ...base, ...copySetup(source, base, setupKinds).changes }
}
