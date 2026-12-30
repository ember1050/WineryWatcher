import { useState } from 'react'
import { createPortal } from 'react-dom'
import { localDateTimeValue, winerySettings, workOrderStatus, workOrderStatusLabel } from '../../domain/domain'
import { choiceOptions, draftFromValue, planFiltration, valueFromDraft, wineryFields, type FieldDraft } from '../../domain/fields'
import { setMeasurements, wineryForms } from '../../domain/forms'
import { tankKey, targetsOf, wineKey, type TargetKey } from '../../domain/targets'
import type { FieldDefinition, FieldValue, WorkOrder, WorkOrderBuiltIn, WorkOrderTemplate, WorkOrderType } from '../../domain/types'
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
import { AssigneeField } from './AssigneeField'
import { parseMinutes, type Member } from './orderForm'
import { ChooseTargetDialog, TargetField } from './TargetPicker'
import { WorkMenu } from './WorkMenu'

const s = strings.workOrders.steps

/** What a new step is called until it's named: a cleaning cleans a tank; a general job has no name to offer. */
const defaultName = (type: WorkOrderType) => (type === 'Cleaning' ? s.cleanName : type === 'General' ? '' : type)

/**
 * An order's steps (#15), each with its status and opened from here, and a way to add one; in a
 * step, the order it's part of.
 */
export function OrderSteps({
  canAdd,
  currentUserId,
  members,
  now,
  onAdd,
  onOpen,
  order,
  orders,
}: {
  canAdd: boolean
  currentUserId?: string
  members?: Member[]
  now: number
  onAdd?: (choice: StepChoice) => string | null
  onOpen: (orderId: string) => void
  order: WorkOrder
  orders: WorkOrder[]
}) {
  const { state } = useWinery().data
  const [adding, setAdding] = useState(false)
  // A step starts with the order's tank or wine, person, and date; a cleaning, with the tank its wine is in (6A).
  const wine = state.batches.find((item) => item.id === order.batchId)
  const tank = wine?.vesselId ?? order.vesselId
  const from: StepStart = {
    targets: order.vesselId ? [tankKey({ id: order.vesselId })] : wine ? [wineKey(wine)] : [],
    cleanTargets: tank ? [tankKey({ id: tank })] : [],
    text: order.target,
    assignee: order.assignee,
    assigneeUserId: order.assigneeUserId,
    scheduledAt: order.scheduledAt,
  }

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
          currentUserId={currentUserId}
          eyebrow={s.stepOf(order.code)}
          from={from}
          members={members}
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
 * What a step starts with from its order (Emma 2026-12-30, 6A): its tanks or wines, several when the order makes one
 * for each; for a cleaning, the tank its wine is in; and its person and date.
 */
export interface StepStart {
  targets: TargetKey[]
  cleanTargets: TargetKey[]
  /** The order's target as it reads, shown when it names no tank or wine. */
  text?: string
  assignee: string
  assigneeUserId?: string
  /** ISO time. */
  scheduledAt: string
}

/**
 * A step's own window (#15), popped out over its order's: the order's form (Emma 2026-12-30, 6A), filled in from the
 * order, with what it's for, who does it, and when, each to change. On the page body, so the order's form, if it's in
 * one, doesn't take its Enter or its submit.
 */
export function StepDialog({
  currentUserId,
  eyebrow,
  from,
  initial,
  members,
  onClose,
  onSave,
  templates,
  types,
}: {
  currentUserId?: string
  eyebrow: string
  from: StepStart
  /** A step being changed, rather than added. */
  initial?: StepChoice
  members?: Member[]
  onClose: () => void
  /** Adds or changes the step, or says why it can't be. */
  onSave: (choice: StepChoice) => string | null
  templates: WorkOrderTemplate[]
  types: WorkOrderType[]
}) {
  const { state } = useWinery().data
  const settings = winerySettings(state.settings)
  const label = (key: WorkOrderBuiltIn) => workOrderLabel(settings, key)
  const readingSets = wineryForms(settings, 'reading').filter((set) => setMeasurements(set, state.analysisDefinitions).length > 0)
  const templateOf = (id?: string) => templates.find((item) => item.id === id)
  const minutesText = (minutes?: number) => (minutes === undefined ? '' : String(minutes))
  const first = initial?.type ?? types[0] ?? 'General'
  const [templateId, setTemplateId] = useState(initial?.templateId ?? '')
  const [chosenType, setType] = useState<WorkOrderType>(first)
  const [name, setName] = useState(initial?.name ?? defaultName(first))
  const template = templateOf(templateId)
  const type = template?.type ?? (types.includes(chosenType) ? chosenType : (types[0] ?? 'General'))
  // What it's for: as chosen here, or its order's.
  const [targetKeys, setTargetKeys] = useState<TargetKey[] | undefined>(initial?.targets)
  const inherited = type === 'Cleaning' ? from.cleanTargets : from.targets
  // Over several, each step has its own order's.
  const eachOwn = targetKeys === undefined && inherited.length > 1
  const targets = eachOwn ? [] : targetsOf(targetKeys ?? inherited, state.vessels, state.batches)
  const [choosing, setChoosing] = useState(false)
  const [assignee, setAssignee] = useState(initial?.assignee ?? from.assignee)
  const [assigneeUserId, setAssigneeUserId] = useState(
    () => (initial?.assignee !== undefined ? initial.assigneeUserId : from.assigneeUserId) ?? members?.find((member) => member.userId === currentUserId)?.userId ?? '',
  )
  const startAt = initial?.scheduledAt ?? from.scheduledAt
  const [scheduledAt, setScheduledAt] = useState(() => localDateTimeValue(startAt ? new Date(startAt) : undefined))
  const [estimate, setEstimate] = useState(() =>
    minutesText(initial && 'estimatedMinutes' in initial ? initial.estimatedMinutes : templateOf(initial?.templateId)?.estimatedMinutes),
  )
  const [comment, setComment] = useState(() => (initial && 'comment' in initial ? initial.comment : templateOf(initial?.templateId)?.description) ?? '')
  const [readingSetId, setReadingSetId] = useState(
    () => initial?.readingSetId ?? templateOf(initial?.templateId)?.readingSetId ?? readingSets[0]?.id ?? '',
  )
  const [error, setError] = useState<string | null>(null)

  /** A template fills in the step; a kind of work on its own takes out what the last one filled in (2A). */
  const choose = (value: string) => {
    const previous = template
    const next = templateOf(value)
    setTemplateId(next?.id ?? '')
    if (next) {
      setType(next.type)
      setName(next.name)
      setEstimate(minutesText(next.estimatedMinutes))
      setComment(next.description)
      if (next.readingSetId && readingSets.some((set) => set.id === next.readingSetId)) setReadingSetId(next.readingSetId)
      return
    }
    const nextType = value as WorkOrderType
    if (!name.trim() || name === defaultName(type) || name === previous?.name) setName(defaultName(nextType))
    if (previous && estimate === minutesText(previous.estimatedMinutes)) setEstimate('')
    if (previous && comment === previous.description) setComment('')
    setType(nextType)
  }

  return createPortal(
    <ModalFrame eyebrow={eyebrow} onClose={onClose} title={initial ? s.changeTitle : s.newTitle}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          // Only this form: the order's, if it's in one, isn't sent with it.
          event.stopPropagation()
          if (!name.trim()) return setError(s.nameFirst)
          const { minutes, error: minutesError } = parseMinutes(estimate)
          if (minutesError) return setError(minutesError)
          const when = Date.parse(scheduledAt)
          if (!Number.isFinite(when)) return setError('Enter a valid schedule.')
          const member = members?.find((item) => item.userId === assigneeUserId)
          const person = member?.displayName ?? assignee.trim()
          const at = new Date(when).toISOString()
          // What's left as the order has it isn't kept, so a step of each order made has its own order's.
          const result = onSave({
            templateId: template?.id,
            type,
            name: name.trim(),
            ...(targetKeys !== undefined && type !== 'Filtration' ? { targets: targetKeys } : {}),
            ...(person !== from.assignee || member?.userId !== from.assigneeUserId ? { assignee: person, assigneeUserId: member?.userId } : {}),
            ...(scheduledAt !== (from.scheduledAt ? localDateTimeValue(new Date(from.scheduledAt)) : '') ? { scheduledAt: at } : {}),
            estimatedMinutes: minutes,
            comment: comment.trim() || undefined,
            ...(type === 'Analysis' ? { readingSetId: readingSetId || undefined } : {}),
          })
          setError(result)
          if (!result) onClose()
        }}
      >
        <div className="form-stack">
          <WorkMenu label={label('type')} onChoose={choose} templates={templates} types={types} value={template?.id ?? type} />
          <label>
            <span>{label('name')}</span>
            <input onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          {/* A Filtration step is for its order's move. */}
          {type !== 'Filtration' && (
            <TargetField
              label={label('target')}
              one
              onChange={setTargetKeys}
              onChoose={() => setChoosing(true)}
              onText={() => setTargetKeys([])}
              targets={targets}
              text={eachOwn ? s.eachOwn : targetKeys === undefined && inherited.length === 0 ? from.text : undefined}
              winesOnly={type === 'Analysis' || type === 'Treatment'}
            />
          )}
          {type === 'Analysis' && readingSets.length > 0 && (
            <label>
              <span>{strings.workOrders.round.readingSet}</span>
              <select onChange={(event) => setReadingSetId(event.target.value)} value={readingSetId}>
                {readingSets.map((set) => (
                  <option key={set.id} value={set.id}>
                    {set.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <AssigneeField
            currentUserId={currentUserId}
            label={label('assignee')}
            members={members}
            name={assignee}
            onName={setAssignee}
            onUserId={setAssigneeUserId}
            userId={assigneeUserId}
          />
          <div className="form-grid">
            <label>
              <span>{label('scheduled')}</span>
              <input onChange={(event) => setScheduledAt(event.target.value)} required type="datetime-local" value={scheduledAt} />
            </label>
            <label>
              <span>{label('estimate')}</span>
              <input
                inputMode="numeric"
                min="0"
                onChange={(event) => setEstimate(event.target.value)}
                placeholder="Optional"
                step="1"
                type="number"
                value={estimate}
              />
            </label>
          </div>
          <label>
            <span>{label('description')}</span>
            <textarea onChange={(event) => setComment(event.target.value)} rows={3} value={comment} />
          </label>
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
      {choosing && (
        <ChooseTargetDialog
          batches={state.batches}
          cellars={state.cellars}
          chosen={targetKeys ?? inherited}
          one
          onChoose={(keys) => {
            setTargetKeys(keys)
            setChoosing(false)
          }}
          onClose={() => setChoosing(false)}
          vessels={state.vessels}
          winesOnly={type === 'Analysis' || type === 'Treatment'}
        />
      )}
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
