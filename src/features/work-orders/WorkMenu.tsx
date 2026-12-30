import type { WorkOrderTemplate, WorkOrderType } from '../../domain/types'
import { strings } from '../../strings'

/** A template named like its kind of work says it's the template, so the two aren't taken for each other. */
const namedLikeType = (template: Pick<WorkOrderTemplate, 'name' | 'type'>) => template.name.trim().toLowerCase() === template.type.toLowerCase()

/**
 * The work menu (Emma 2026-12-30, 2A): each kind of work with its templates under it. Its value is a template's id
 * or a kind of work; a template chosen says under the menu what kind it is.
 */
export function WorkMenu({
  disabled = false,
  label,
  onChoose,
  templates,
  types,
  value,
}: {
  disabled?: boolean
  label: string
  onChoose: (value: string) => void
  templates: WorkOrderTemplate[]
  types: WorkOrderType[]
  value: string
}) {
  const typeOf = strings.workOrders.fromTemplate.typeOf
  const chosen = templates.find((item) => item.id === value)
  return (
    <label>
      <span>{label}</span>
      <select disabled={disabled} onChange={(event) => onChoose(event.target.value)} value={value}>
        {types.map((type) => (
          <optgroup key={type} label={type}>
            <option value={type}>{type}</option>
            {templates
              .filter((template) => template.type === type)
              .map((template) => (
                <option key={template.id} value={template.id}>
                  {namedLikeType(template) ? typeOf(type) : template.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {chosen && !namedLikeType(chosen) && <small>{typeOf(chosen.type)}</small>}
    </label>
  )
}
