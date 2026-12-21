import type { AnalysisDefinition, FormKind, FormTemplate, WinerySettings } from './types'

/** The forms every winery starts with. An owner can change, copy, or delete them. */
export const providedForms: FormTemplate[] = [
  {
    id: 'reading-fermentation-check',
    kind: 'reading',
    name: 'Fermentation check',
    items: [{ metricId: 'density' }, { metricId: 'temperature' }],
  },
  {
    id: 'reading-lab-panel',
    kind: 'reading',
    name: 'Lab panel',
    items: [{ metricId: 'ph' }, { metricId: 'ta' }, { metricId: 'free-so2' }, { metricId: 'total-so2' }, { metricId: 'alcohol' }],
  },
]

export const isProvidedForm = (id: string) => providedForms.some((form) => form.id === id)

/**
 * A winery's forms of one kind: the provided ones it hasn't deleted, as it
 * changed them if it did, then its own in the order they were added.
 */
export function wineryForms(settings: Pick<WinerySettings, 'forms' | 'removedForms'>, kind: FormKind): FormTemplate[] {
  const own = (settings.forms ?? []).filter((form) => form.kind === kind)
  const removed = settings.removedForms ?? []
  return [
    ...providedForms
      .filter((form) => form.kind === kind && !removed.includes(form.id))
      .map((form) => own.find((copy) => copy.id === form.id) ?? form),
    ...own.filter((form) => !isProvidedForm(form.id)),
  ]
}

/** The provided forms of a kind an owner deleted, which can be restored. */
export const removedProvidedForms = (settings: Pick<WinerySettings, 'removedForms'>, kind: FormKind) =>
  providedForms.filter((form) => form.kind === kind && (settings.removedForms ?? []).includes(form.id))

/** The measurements a reading set records, in its order: those the winery has and shows. */
export function setMeasurements(set: FormTemplate, definitions: AnalysisDefinition[]) {
  return set.items.flatMap((item) => definitions.filter((definition) => definition.id === item.metricId && !definition.hidden))
}
