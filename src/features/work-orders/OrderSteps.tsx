import { useState } from 'react'
import { createPortal } from 'react-dom'
import { winerySettings, workOrderStatus, workOrderStatusLabel } from '../../domain/domain'
import { choiceOptions, draftFromValue, planFiltration, valueFromDraft, wineryFields, type FieldDraft } from '../../domain/fields'
import type { FieldDefinition, FieldValue, WorkOrder, WorkOrderTemplate, WorkOrderType } from '../../domain/types'
import { stepProgress, stepsOf, stepTemplates, stepTypes, takesSteps, type StepChoice, type StepHold } from '../../domain/workOrderSteps'
import { strings } from '../../strings'
import { fieldValueText, workOrderLabel } from '../../systems/fields'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Note } from '../../ui/Note'
import { Icon, ModalFrame } from '../../ui/ui'
import { FieldInput } from '../batches/FieldInput'
import { useOptionAdder } from '../batches/useOptionAdder'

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
  const [adding, setAdding] = useState(false)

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
      {canAddHere && (
        <Button icon="plus" onClick={() => setAdding(true)} size="small">
          {s.add}
        </Button>
      )}
      {canAddHere && adding && (
        <StepDialog
          eyebrow={s.stepOf(order.code)}
          onClose={() => setAdding(false)}
          onSave={onAdd!}
          templates={stepTemplates(order, orders, state.workOrderTemplates)}
          types={stepTypes(order, orders)}
        />
      )}
    </section>
  )
}

/**
 * A step's own window (#15), popped out over its order's: from a template, or of a type, named. On
 * the page body, so the order's form, if it's in one, doesn't take its Enter or its submit.
 */
export function StepDialog({
  eyebrow,
  initial,
  onClose,
  onSave,
  templates,
  types,
}: {
  eyebrow: string
  /** A step being changed, rather than added. */
  initial?: StepChoice
  onClose: () => void
  /** Adds or changes the step, or says why it can't be. */
  onSave: (choice: StepChoice) => string | null
  templates: WorkOrderTemplate[]
  types: WorkOrderType[]
}) {
  const settings = winerySettings(useWinery().data.state.settings)
  const first = initial?.type ?? types[0] ?? 'General'
  const [templateId, setTemplateId] = useState(initial?.templateId ?? '')
  const [chosenType, setType] = useState<WorkOrderType>(first)
  const [name, setName] = useState(initial?.name ?? defaultName(first))
  const [error, setError] = useState<string | null>(null)
  const template = templates.find((item) => item.id === templateId)
  const type = template?.type ?? (types.includes(chosenType) ? chosenType : (types[0] ?? 'General'))

  const chooseTemplate = (id: string) => {
    const next = templates.find((item) => item.id === id)
    setTemplateId(id)
    if (next) {
      setType(next.type)
      setName(next.name)
    } else {
      setName(defaultName(type))
    }
  }
  const chooseType = (next: WorkOrderType) => {
    if (!name.trim() || name === defaultName(type)) setName(defaultName(next))
    setType(next)
  }

  return createPortal(
    <ModalFrame eyebrow={eyebrow} onClose={onClose} title={initial ? s.changeTitle : s.newTitle}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          // Only this form: the order's, if it's in one, isn't sent with it.
          event.stopPropagation()
          if (!name.trim()) return setError(s.nameFirst)
          const result = onSave({ templateId: template?.id, type, name: name.trim() })
          setError(result)
          if (!result) onClose()
        }}
      >
        <div className="form-stack">
          {templates.length > 0 && (
            <label>
              <span>{s.template}</span>
              <select onChange={(event) => chooseTemplate(event.target.value)} value={template?.id ?? ''}>
                <option value="">{s.noTemplate}</option>
                {templates.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span>{workOrderLabel(settings, 'type')}</span>
            <select disabled={Boolean(template)} onChange={(event) => chooseType(event.target.value as WorkOrderType)} value={type}>
              {types.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{workOrderLabel(settings, 'name')}</span>
            <input onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <p className="order-note">{s.inherits}</p>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            {strings.common.cancel}
          </button>
          <button className="primary-button" type="submit">
            <Icon name="check" size={16} />
            {initial ? s.save : s.submit}
          </button>
        </div>
      </form>
    </ModalFrame>,
    document.body,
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
