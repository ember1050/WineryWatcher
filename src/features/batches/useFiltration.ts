import { useState } from 'react'
import { winerySettings } from '../../domain/domain'
import { draftFromValue, formValues, wineryFields, type FieldDraft } from '../../domain/fields'
import type { Filtration } from '../../domain/types'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'

/**
 * Whether wine is filtered on its way into a tank (#16), and the winery's
 * filtration fields to fill in when it is.
 */
export function useFiltration(initial?: Filtration) {
  const { state } = useWinery().data
  const fields = wineryFields(winerySettings(state.settings), 'filtration').filter((field) => field.active)
  const [filtered, setFiltered] = useState(Boolean(initial))
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>(() =>
    Object.fromEntries(fields.map((field) => [field.id, draftFromValue(field, initial?.fields[field.id])])),
  )
  /** What the operation records: nothing unless filtered, else the values given, or why one won't do. */
  const read = (): { filtration?: Filtration; problem?: string } => {
    if (!filtered) return {}
    const { values, invalid } = formValues(
      fields.map((field) => ({ field, required: false })),
      drafts,
    )
    return invalid ? { problem: strings.batches.start.numberInvalid(invalid) } : { filtration: { fields: values } }
  }
  return { drafts, fields, filtered, read, setDrafts, setFiltered }
}
