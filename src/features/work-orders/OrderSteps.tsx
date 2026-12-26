import { useState } from 'react'
import { winerySettings, workOrderStatus, workOrderStatusLabel } from '../../domain/domain'
import { choiceOptions, draftFromValue, planFiltration, valueFromDraft, wineryFields, type FieldDraft } from '../../domain/fields'
import type { FieldDefinition, FieldValue, WorkOrder, WorkOrderType } from '../../domain/types'
import { stepProgress, stepsOf, stepTemplates, stepTypes, takesSteps, type StepHold } from '../../domain/workOrderSteps'
import { strings } from '../../strings'
import { fieldValueText, workOrderLabel } from '../../systems/fields'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Note } from '../../ui/Note'
import { FieldInput } from '../batches/FieldInput'
import { useOptionAdder } from '../batches/useOptionAdder'

/** A step to add: from a template, or of a type, named. */
export interface StepChoice {
  templateId?: string
  type: WorkOrderType
  name: string
}

const s = strings.workOrders.steps

/** What a new step is called until it's named: a cleaning cleans a tank; a general job has no name to offer. */
const defaultName = (type: WorkOrderType) => (type === 'Cleaning' ? s.cleanName : type === 'General' ? '' : type)

/**
 * An order's steps (#15), each with its status and opened from here, and a way to add one; in a
 * step, the order it's part of.
 */
export function OrderSteps({
  canAdd,
  now,
  onAdd,
  onOpen,
  order,
  orders,
}: {
  canAdd: boolean
  now: number
  onAdd?: (choice: StepChoice) => string | null
  onOpen: (orderId: string) => void
  order: WorkOrder
  orders: WorkOrder[]
}) {
  const { state } = useWinery().data
  const settings = winerySettings(state.settings)
  const types = stepTypes(order, orders)
  const templates = stepTemplates(order, orders, state.workOrderTemplates)
  const [adding, setAdding] = useState(false)
  const [templateId, setTemplateId] = useState('')
  const [type, setType] = useState<WorkOrderType>(types[0] ?? 'General')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const parent = order.parentId ? orders.find((item) => item.id === order.parentId) : undefined
  if (parent) {
    return (
      <p className="order-step-parent">
        {s.partOf}{' '}
        <button className="text-link" onClick={() => onOpen(parent.id)} type="button">
          {parent.code} · {parent.name}
        </button>
      </p>
    )
  }
  const steps = stepsOf(order.id, orders)
  const canAddHere = canAdd && Boolean(onAdd) && takesSteps(order)
  if (steps.length === 0 && !canAddHere) return null
  const { done, total } = stepProgress(order.id, orders)

  const chooseTemplate = (id: string) => {
    const template = templates.find((item) => item.id === id)
    setTemplateId(id)
    if (template) {
      setType(template.type)
      setName(template.name)
    } else {
      setName(defaultName(type))
    }
  }
  const chooseType = (next: WorkOrderType) => {
    if (!name.trim() || name === defaultName(type)) setName(defaultName(next))
    setType(next)
  }

  return (
    <section aria-label={s.title} className="order-step-list">
      <h3>
        {s.title}
        {total > 0 && <small>{s.progress(done, total)}</small>}
      </h3>
      {steps.length > 0 && (
        <ul>
          {steps.map((step) => {
            const status = workOrderStatus(step, now)
            return (
              <li key={step.id}>
                <button className="text-link" onClick={() => onOpen(step.id)} type="button">
                  {step.code} · {step.name}
                </button>
                <span className={`order-status ${status}`}>{workOrderStatusLabel(status)}</span>
              </li>
            )
          })}
        </ul>
      )}
      {canAddHere &&
        (adding ? (
          <form
            className="order-step-add"
            onSubmit={(event) => {
              event.preventDefault()
              const result = onAdd!({ templateId: templateId || undefined, type, name: name.trim() })
              setError(result)
              if (!result) {
                setAdding(false)
                setTemplateId('')
              }
            }}
          >
            {templates.length > 0 && (
              <label>
                <span>{s.template}</span>
                <select onChange={(event) => chooseTemplate(event.target.value)} value={templateId}>
                  <option value="">{s.noTemplate}</option>
                  {templates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span>{workOrderLabel(settings, 'type')}</span>
              <select disabled={Boolean(templateId)} onChange={(event) => chooseType(event.target.value as WorkOrderType)} value={type}>
                {types.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{workOrderLabel(settings, 'name')}</span>
              <input onChange={(event) => setName(event.target.value)} required value={name} />
            </label>
            {error && <p className="form-error">{error}</p>}
            <div className="order-step-buttons">
              <Button onClick={() => setAdding(false)} size="small">
                {strings.common.cancel}
              </Button>
              <Button size="small" type="submit" variant="primary">
                {s.submit}
              </Button>
            </div>
          </form>
        ) : (
          <Button
            icon="plus"
            onClick={() => {
              setAdding(true)
              setError(null)
              setName(defaultName(type))
            }}
            size="small"
          >
            {s.add}
          </Button>
        ))}
    </section>
  )
}

/** Why a step stays open, in words. */
const holdText = (hold: StepHold) =>
  hold.kind === 'blocked'
    ? s.hold.blocked(hold.reason)
    : hold.kind === 'fields'
      ? s.hold.fields(hold.missing.join(', '))
      : hold.kind === 'finalize'
        ? s.hold.finalize
        : s.hold.book

/** Once an order is done (#15), asks whether to mark its open steps done too, naming any that stay open and why. */
export function FinishStepsDialog({
  along,
  onClose,
  onFinish,
  parent,
  staying,
}: {
  along: WorkOrder[]
  onClose: () => void
  onFinish: () => void
  parent: WorkOrder
  staying: Array<{ step: WorkOrder; hold: StepHold }>
}) {
  return (
    <Dialog eyebrow={s.finishedEyebrow(parent.code)} onClose={onClose} title={s.finishToo(along.length)}>
      <ul>
        {along.map((step) => (
          <li key={step.id}>
            {step.code} · {step.name}
          </li>
        ))}
      </ul>
      {staying.length > 0 && (
        <>
          <p>{s.stayOpen(staying.length)}</p>
          <ul>
            {staying.map(({ step, hold }) => (
              <li key={step.id}>{s.held(`${step.code} · ${step.name}`, holdText(hold))}</li>
            ))}
          </ul>
        </>
      )}
      <DialogFooter>
        <Button onClick={onClose}>{s.leaveOpen(along.length)}</Button>
        <Button onClick={onFinish} variant="primary">
          {s.markToo(along.length)}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}

/**
 * A Filtration step's details (#15): the winery's filtration fields, kept in its order's plan as
 * they're typed, so finalizing the move starts with them. Read-only once either is finished.
 */
export function StepFiltration({
  editable,
  onChange,
  parent,
}: {
  editable: boolean
  onChange: (fields: Record<string, FieldValue>) => void
  parent: WorkOrder
}) {
  const { state } = useWinery().data
  const addOption = useOptionAdder()
  const fields = wineryFields(winerySettings(state.settings), 'filtration').filter((field) => field.active)
  const values = planFiltration(parent.operation)?.fields ?? {}
  // What's typed, so a number still being typed ("4.") isn't lost; it's saved once it is one.
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>(() =>
    Object.fromEntries(fields.map((field) => [field.id, draftFromValue(field, values[field.id])])),
  )
  const change = (field: FieldDefinition, draft: FieldDraft) => {
    setDrafts((current) => ({ ...current, [field.id]: draft }))
    const value = valueFromDraft(field, draft)
    if (value === null) return
    const next = { ...values }
    if (value === undefined) delete next[field.id]
    else next[field.id] = value
    onChange(next)
  }
  return (
    <section aria-label={strings.filtration.filtered} className="order-fields">
      <h3>{strings.filtration.filtered}</h3>
      <p className="order-note">{s.ridesOn(parent.code)}</p>
      {fields.length === 0 ? (
        <Note>{strings.filtration.noFields}</Note>
      ) : editable ? (
        <div className="order-field-inputs">
          {fields.map((field) => (
            <FieldInput
              addError={addOption.error}
              draft={drafts[field.id]}
              field={field}
              key={field.id}
              onAddOption={addOption.adder(field)}
              onChange={(draft) => change(field, draft)}
              options={choiceOptions(field.source, state)}
              required={false}
            />
          ))}
        </div>
      ) : (
        <dl className="order-field-values">
          {fields.map((field) => (
            <div key={field.id}>
              <dt>{field.label}</dt>
              <dd>{values[field.id] === undefined ? strings.workOrders.fields.empty : fieldValueText(field, values[field.id], state)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
