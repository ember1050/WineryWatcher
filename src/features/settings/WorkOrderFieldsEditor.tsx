import { winerySettings } from '../../domain/domain'
import { wineryFields } from '../../domain/fields'
import type { WorkOrderFieldItem } from '../../domain/types'
import { strings } from '../../strings'
import { fieldSummary } from '../../systems/fields'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { CheckboxField, Field } from '../../ui/Field'
import { Select } from '../../ui/Input'
import { SortableList } from '../../ui/SortableList'
import styles from './CellarSetup.module.css'

const s = strings.settings

/**
 * The fields a work-order template asks the worker to fill in (#15), in order. A field must be
 * filled in if ticked Required; a checklist step must be ticked unless marked Optional.
 */
export function WorkOrderFieldsEditor({ items, onChange }: { items: WorkOrderFieldItem[]; onChange: (items: WorkOrderFieldItem[]) => void }) {
  const settings = winerySettings(useWinery().data.state.settings)
  const fields = wineryFields(settings, 'work-order')
  const lists = settings.lists ?? []
  const rows = items.flatMap((item) => {
    const field = fields.find((candidate) => candidate.id === item.fieldId)
    return field ? [{ id: field.id, item, field, name: field.label }] : []
  })
  const offered = fields.filter((field) => field.active && !items.some((item) => item.fieldId === field.id))
  const change = (id: string, next: (item: WorkOrderFieldItem) => WorkOrderFieldItem[]) =>
    onChange(items.flatMap((item) => (item.fieldId === id ? next(item) : [item])))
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
          onMove={(ids) => onChange(ids.flatMap((id) => items.filter((item) => item.fieldId === id)))}
          render={(row) => (
            <span className={styles.formRow}>
              <span className={styles.formRowName}>{row.name}</span>
              <small className={styles.formRowNote}>{row.field.active ? fieldSummary(row.field, lists) : s.forms.off}</small>
              {row.field.type === 'step' ? (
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
      {offered.length > 0 ? (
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
      ) : (
        fields.length === 0 && <p className={styles.formRowNote}>{s.orders.fieldsHint}</p>
      )}
    </fieldset>
  )
}
