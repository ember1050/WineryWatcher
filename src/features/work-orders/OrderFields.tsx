import { useState } from 'react'
import { winerySettings } from '../../domain/domain'
import { choiceOptions, draftFromValue, valueFromDraft, type ChoiceLists, type FieldDraft } from '../../domain/fields'
import type { FieldDefinition, FieldValue, WorkOrder } from '../../domain/types'
import { orderFieldRows, unfinishedFields } from '../../domain/workOrderFields'
import { strings } from '../../strings'
import { fieldValueText } from '../../systems/fields'
import { useWinery } from '../../systems/winery'
import { CheckboxField } from '../../ui/Field'
import { FieldInput } from '../batches/FieldInput'

const w = strings.workOrders.fields

/**
 * What a work order asks the worker to fill in (#15): checklist steps to tick and fields to fill
 * in, kept on the order as they're typed. Shown read-only to those who can't edit, and once done.
 */
export function OrderFields({ editable, onChange, order }: { editable: boolean; onChange: (fields: Record<string, FieldValue>) => void; order: WorkOrder }) {
  const { state } = useWinery().data
  const settings = winerySettings(state.settings)
  const rows = orderFieldRows(order.items, settings, order.fields)
  const lists: ChoiceLists = {
    categories: state.categories,
    varieties: state.varieties,
    qualityGrades: state.qualityGrades,
    cellars: state.cellars,
    treatmentProducts: state.treatmentProducts,
    listItems: state.listItems,
  }
  // What's typed, so a number still being typed ("4.") isn't lost; it's saved once it is one.
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>(() =>
    Object.fromEntries(rows.map(({ field }) => [field.id, draftFromValue(field, order.fields?.[field.id])])),
  )
  if (rows.length === 0) return null
  const unfinished = unfinishedFields(order, settings)
  const change = (field: FieldDefinition, draft: FieldDraft) => {
    setDrafts((current) => ({ ...current, [field.id]: draft }))
    const value = valueFromDraft(field, draft)
    if (value === null) return
    const next = { ...order.fields }
    if (value === undefined) delete next[field.id]
    else next[field.id] = value
    onChange(next)
  }
  const steps = rows.filter(({ field }) => field.type === 'step')
  const others = rows.filter(({ field }) => field.type !== 'step')
  return (
    <section aria-label={w.title} className="order-fields">
      <h3>{w.title}</h3>
      {steps.length > 0 && (
        <ul className="order-steps">
          {steps.map(({ field, required }) => (
            <li key={field.id}>
              <CheckboxField
                checked={order.fields?.[field.id] === true}
                disabled={!editable}
                label={required ? field.label : w.optional(field.label)}
                onChange={(event) => change(field, event.target.checked ? 'yes' : 'no')}
              />
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 &&
        (editable ? (
          <div className="order-field-inputs">
            {others.map(({ field, required }) => (
              <FieldInput
                draft={drafts[field.id] ?? draftFromValue(field, undefined)}
                field={field}
                key={field.id}
                onChange={(draft) => change(field, draft)}
                options={choiceOptions(field.source, lists)}
                required={required}
              />
            ))}
          </div>
        ) : (
          <dl className="order-field-values">
            {others.map(({ field }) => {
              const value = order.fields?.[field.id]
              return (
                <div key={field.id}>
                  <dt>{field.label}</dt>
                  <dd>{value === undefined ? w.empty : fieldValueText(field, value, lists)}</dd>
                </div>
              )
            })}
          </dl>
        ))}
      {editable && unfinished.length > 0 && <p className="order-note">{w.missing(unfinished.join(', '))}</p>}
    </section>
  )
}
