import { useState } from 'react'
import { winerySettings } from '../../domain/domain'
import { wineryFields } from '../../domain/fields'
import type { FieldDefinition } from '../../domain/types'
import { strings } from '../../strings'
import type { TemplateItem } from '../../systems/definitions'
import { fieldSummary } from '../../systems/fields'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { CheckboxField, Field } from '../../ui/Field'
import { Input, Select } from '../../ui/Input'
import { SortableList } from '../../ui/SortableList'
import styles from './CellarSetup.module.css'

const s = strings.settings

/** A row's key: its field, or a step typed in, by name. */
const keyOf = (item: TemplateItem) => ('newStep' in item ? `new:${item.newStep.toLocaleLowerCase()}` : item.fieldId)

/**
 * The fields a work-order template asks the worker to fill in (#15), in order. A field must be
 * filled in if ticked Required; a checklist step must be ticked unless marked Optional. A checklist
 * step can be typed in here (Emma 2026-12-30, 1A), becoming one of the winery's when it's saved.
 */
export function WorkOrderFieldsEditor({ items, onChange }: { items: TemplateItem[]; onChange: (items: TemplateItem[]) => void }) {
  const settings = winerySettings(useWinery().data.state.settings)
  const fields = wineryFields(settings, 'work-order')
  const lists = settings.lists ?? []
  const [typed, setTyped] = useState('')
  const rows = items.flatMap((item): Array<{ id: string; item: TemplateItem; field?: FieldDefinition; name: string }> => {
    if ('newStep' in item) return [{ id: keyOf(item), item, field: undefined, name: item.newStep }]
    const field = fields.find((candidate) => candidate.id === item.fieldId)
    return field ? [{ id: field.id, item, field, name: field.label }] : []
  })
  const offered = fields.filter((field) => field.active && !items.some((item) => keyOf(item) === field.id))
  const change = (id: string, next: (item: TemplateItem) => TemplateItem[]) => onChange(items.flatMap((item) => (keyOf(item) === id ? next(item) : [item])))
  /** A step typed in: the winery's step of that name, or a new one; each once. */
  const addTyped = () => {
    const name = typed.trim()
    if (!name) return
    const lower = name.toLocaleLowerCase()
    const known = fields.find((field) => field.type === 'step' && field.label.toLocaleLowerCase() === lower)
    const item: TemplateItem = known ? { fieldId: known.id, required: true } : { newStep: name, required: true }
    if (!items.some((other) => keyOf(other) === keyOf(item))) onChange([...items, item])
    setTyped('')
  }
  return (
    <fieldset className={styles.measurements} data-wide>
      <legend className={styles.legend}>{s.orders.fields}</legend>
      {rows.length > 0 && (
        <SortableList
          actions={(row) => (
            <Button
              aria-label={s.forms.remove(row.name)}
              icon="close"
              onClick={() => change(row.id, () => [])}
              size="small"
              title={s.forms.remove(row.name)}
              variant="ghost"
            />
          )}
          handleLabel={(row) => s.forms.drag(row.name)}
          items={rows}
          label={s.orders.fields}
          moved={(row, position, count) => s.forms.moved(row.name, position, count)}
          onMove={(ids) => onChange(ids.flatMap((id) => items.filter((item) => keyOf(item) === id)))}
          render={(row) => (
            <span className={styles.formRow}>
              <span className={styles.formRowName}>{row.name}</span>
              <small className={styles.formRowNote}>{!row.field ? s.orders.stepAdded : row.field.active ? fieldSummary(row.field, lists) : s.forms.off}</small>
              {!row.field || row.field.type === 'step' ? (
                <CheckboxField
                  aria-label={s.orders.optionalItem(row.name)}
                  checked={!row.item.required}
                  label={s.orders.optional}
                  onChange={(event) => change(row.id, (current) => [{ ...current, required: !event.target.checked }])}
                />
              ) : (
                <CheckboxField
                  aria-label={s.forms.requiredItem(row.name)}
                  checked={row.item.required}
                  label={s.forms.required}
                  onChange={(event) => change(row.id, (current) => [{ ...current, required: event.target.checked }])}
                />
              )}
            </span>
          )}
        />
      )}
      {offered.length > 0 && (
        <Field label={s.forms.addField}>
          <Select
            onChange={(event) => {
              const field = offered.find((option) => option.id === event.target.value)
              // A step is added required: it must be ticked unless marked optional.
              if (field) onChange([...items, { fieldId: field.id, required: field.type === 'step' }])
            }}
            value=""
          >
            <option value="">{s.forms.chooseField}</option>
            {offered.map((field) => (
              <option key={field.id} value={field.id}>
                {field.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className={styles.typedStep}>
        <Field label={s.orders.newStep}>
          <Input
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              // Enter adds the step rather than saving the template.
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              event.preventDefault()
              addTyped()
            }}
            value={typed}
          />
        </Field>
        <Button disabled={!typed.trim()} icon="plus" onClick={addTyped} size="small">
          {s.orders.addStep}
        </Button>
      </div>
      {fields.length === 0 && <p className={styles.formRowNote}>{s.orders.fieldsHint}</p>}
    </fieldset>
  )
}
