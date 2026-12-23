import { useState, type FormEvent } from 'react'
import { formatDateTime, isWorkable, localDateTimeValue, quantityFromDosage, workOrderStatus } from '../../domain/domain'
import {
  additionUnit,
  amountText,
  convertDosage,
  dosageUnitsFor,
  doseText,
  isWeightDose,
  measuresIngredient,
} from '../../domain/dosage'
import {
  densityReadings,
  expectedCurve,
  planProgress,
  planStateLabels,
  stageEndDensity,
  stageIndexForDensity,
  validatePlanTemplate,
} from '../../domain/fermentation'
import type { DensityScale } from '../../domain/density'
import { strings } from '../../strings'
import { toggleActive } from '../../systems/definitions'
import { useCommand, useDensityScale, useWinery } from '../../systems/winery'
import { ActiveToggle, EditButton } from '../../ui/Button'
import { List, ListItem } from '../../ui/List'
import { Icon, ModalFrame } from '../../ui/ui'
import { DeleteItem } from '../settings/DeleteItem'
import type {
  Batch,
  DosageUnit,
  FermentationPlan,
  FermentationPlanTemplate,
  FermentationStageTemplate,
  PlannedAddition,
  TreatmentProduct,
  Vessel,
  WorkOrder,
} from '../../domain/types'
import './FermentationPlans.css'

function additionLabel(addition: PlannedAddition, products: TreatmentProduct[], volumeL?: number) {
  const product = products.find((item) => item.id === addition.productId)
  if (!product) return `Unknown product · ${addition.dosage}`
  const unit = additionUnit(addition, product)
  let quantity = ''
  if (volumeL !== undefined) {
    try {
      quantity = ` (${amountText(quantityFromDosage(volumeL, addition.dosage, unit, product), product.inventoryUnit)})`
    } catch {
      quantity = ''
    }
  }
  return `${product.name} · ${doseText(addition.dosage, unit, measuresIngredient(product) ? product.ingredient : null)}${quantity}`
}

function stageRange(
  plan: { startDensity: number; endDensity: number; stages: FermentationStageTemplate[] },
  index: number,
  scale: DensityScale,
) {
  const stage = plan.stages[index]
  const end = stageEndDensity(plan, index)
  return stage.startsAtDensity === null
    ? `Start → ${scale.format(end)}`
    : `${scale.text(stage.startsAtDensity)} → ${scale.format(end)}`
}

export function FermentationPanel({
  batch,
  now,
  onApply,
  onStop,
  plan,
  products,
  workOrders,
}: {
  batch: Batch
  now: number
  /** Omitted when the member can only view records. */
  onApply?: () => void
  onStop?: (planId: string) => void
  plan?: FermentationPlan
  products: TreatmentProduct[]
  workOrders: WorkOrder[]
}) {
  const density = useDensityScale()
  const progress = plan ? planProgress(plan, batch.observations, now) : null
  const canApply =
    isWorkable(batch) && (!plan || plan.status !== 'active')

  return (
    <section className="panel plan-panel">
      <div className="panel-heading">
        <div>
          <p>FERMENTATION PLAN</p>
          <h2>{plan?.name ?? 'No plan'}</h2>
          <span>
            {plan
              ? `Started ${formatDateTime(plan.startedAt)} at ${density.format(plan.startDensity)} · work to ${plan.assignee}`
              : 'Stage targets, planned additions, and a behind-plan check'}
          </span>
        </div>
        {canApply && onApply && (
          <button className="secondary-button plan-apply-button" onClick={onApply} type="button">
            <Icon name="calendar" size={15} />
            {plan ? 'New plan' : 'Apply plan'}
          </button>
        )}
      </div>

      {plan && progress ? (
        <>
          <div className="plan-progress">
            <span className={`plan-chip ${progress.state}`}>
              {planStateLabels[progress.state]}
            </span>
            {progress.actual !== null && progress.expected !== null && (
              <span>
                Recorded <b>{density.format(progress.actual)}</b> · plan{' '}
                <b>{density.format(progress.expected)}</b>
                {progress.lag !== null && Math.abs(progress.lag) >= 0.0005 && (
                  <>
                    {' '}
                    ({progress.lag > 0 ? '+' : ''}
                    {density.gap(progress.actual, progress.expected)})
                  </>
                )}
              </span>
            )}
            <span>Day {progress.day}</span>
          </div>
          <ol className="plan-stages">
            {plan.stages.map((stage, index) => {
              const state =
                index < progress.stageIndex || plan.status === 'completed'
                  ? 'done'
                  : index === progress.stageIndex && plan.status === 'active'
                    ? 'current'
                    : 'upcoming'
              const orders = stage.workOrderIds
                .map((id) => workOrders.find((order) => order.id === id))
                .filter((order): order is WorkOrder => Boolean(order))
              return (
                <li className={`plan-stage ${state}`} key={stage.id}>
                  <span className="plan-stage-marker" aria-hidden="true">
                    {state === 'done' ? <Icon name="check" size={11} strokeWidth={2.4} /> : index + 1}
                  </span>
                  <div>
                    <strong>
                      {stage.name}
                      {state === 'current' && <em>Current</em>}
                    </strong>
                    <span>
                      {stageRange(plan, index, density)} · {stage.expectedDays} d
                      {stage.targetTemperatureC !== null &&
                        ` · ${stage.targetTemperatureC} °C`}
                    </span>
                    {stage.additions.length > 0 && (
                      <span className="plan-stage-additions">
                        {stage.additions
                          .map((addition) => additionLabel(addition, products))
                          .join(' · ')}
                      </span>
                    )}
                    {stage.instructions && <small>{stage.instructions}</small>}
                    <small className="plan-stage-reached">
                      {stage.reachedAt
                        ? stage.passedAtStart
                          ? 'Passed before the plan started'
                          : `Reached ${formatDateTime(stage.reachedAt)}`
                        : 'Not reached yet'}
                    </small>
                    {orders.length > 0 && (
                      <div className="plan-stage-orders">
                        {orders.map((order) => {
                          const status = workOrderStatus(order, now)
                          return (
                            <span className={`order-status ${status}`} key={order.id} title={order.name}>
                              {order.code} · {status}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
          {plan.status === 'active' && (
            <div className="plan-footer">
              <span>
                Density readings move the plan forward. Work orders are created
                when a stage is reached.
              </span>
              {onStop && (
                <button className="secondary-button" onClick={() => onStop(plan.id)} type="button">
                  Stop plan
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <p className="plan-empty">
          {batch.status === 'active'
            ? 'Apply a plan to set stage targets, create work orders for planned additions when a density reading reaches each stage, and flag a fermentation that falls behind.'
            : 'This batch is finished.'}
        </p>
      )}
    </section>
  )
}

export function ApplyPlanModal({
  batch,
  defaultAssignee,
  defaultAssigneeUserId,
  members,
  onClose,
  onSubmit,
  people,
  products,
  templates,
  vessel,
}: {
  batch: Batch
  defaultAssignee: string
  defaultAssigneeUserId?: string
  /** Shared wineries assign to members; the demo uses free text. */
  members?: Array<{ userId: string; displayName: string }>
  onClose: () => void
  onSubmit: (input: {
    templateId: string
    startedAt: string
    startDensity: number
    assignee: string
    assigneeUserId?: string
  }) => string | null
  people: string[]
  products: TreatmentProduct[]
  templates: FermentationPlanTemplate[]
  vessel?: Vessel
}) {
  const live = useDensityScale()
  // Typed densities keep the unit the dialog opened with, even if the winery's changes meanwhile.
  const [scale] = useState(live)
  const activeTemplates = templates.filter((template) => template.active)
  const latestDensity = densityReadings(batch.observations).at(-1)
  const [templateId, setTemplateId] = useState(activeTemplates[0]?.id ?? '')
  const [startedAt, setStartedAt] = useState(() =>
    localDateTimeValue(
      latestDensity ? new Date(latestDensity.observedAt) : new Date(),
    ),
  )
  const [startDensity, setStartDensity] = useState(
    latestDensity ? scale.text(latestDensity.value) : '',
  )
  const [assignee, setAssignee] = useState(defaultAssignee)
  const [assigneeUserId, setAssigneeUserId] = useState(
    () =>
      members?.find((member) => member.userId === defaultAssigneeUserId)?.userId ??
      members?.[0]?.userId ??
      '',
  )
  const assignedMember = members?.find((member) => member.userId === assigneeUserId)
  const [error, setError] = useState<string | null>(null)
  const template = activeTemplates.find((item) => item.id === templateId)
  const density = scale.read(startDensity, latestDensity?.value)
  const validDensity =
    Number.isFinite(density) && template
      ? density > template.endDensity
      : false
  const currentIndex =
    template && validDensity ? stageIndexForDensity(template.stages, density) : 0
  const currentStage = template?.stages[currentIndex]
  const curve =
    template && validDensity
      ? expectedCurve({
          startedAt: new Date(startedAt).toISOString(),
          startDensity: density,
          endDensity: template.endDensity,
          stages: template.stages,
        })
      : []
  const finishAt = curve.at(-1)?.at

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!template) {
      setError(strings.plans.noTemplate(strings.settings.page.place(strings.settings.page.sections.plans)))
      return
    }
    setError(
      onSubmit({
        templateId: template.id,
        startedAt: new Date(startedAt).toISOString(),
        startDensity: density,
        assignee: assignedMember?.displayName ?? assignee,
        assigneeUserId: assignedMember?.userId,
      }),
    )
  }

  return (
    <ModalFrame
      eyebrow={`${batch.number}${vessel ? ` · Tank ${vessel.name}` : ''}`}
      onClose={onClose}
      title="Apply a fermentation plan"
    >
      <form onSubmit={handleSubmit}>
        <div className="form-stack">
          <label>
            <span>Plan template</span>
            <select
              onChange={(event) => setTemplateId(event.target.value)}
              required
              value={templateId}
            >
              {activeTemplates.length === 0 && <option value="">No active templates</option>}
              {activeTemplates.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <div className="form-grid">
            <label>
              <span>Plan start</span>
              <input
                onChange={(event) => setStartedAt(event.target.value)}
                required
                type="datetime-local"
                value={startedAt}
              />
            </label>
            <label>
              <span>Density at start</span>
              <div className="input-suffix">
                <input
                  max={scale.text(1.2)}
                  min={scale.text(0.98)}
                  onChange={(event) => setStartDensity(event.target.value)}
                  required
                  step={scale.step}
                  type="number"
                  value={startDensity}
                />
                <b>{scale.label}</b>
              </div>
            </label>
          </div>
          <label>
            <span>Plan work orders go to</span>
            {members ? (
              <select
                onChange={(event) => setAssigneeUserId(event.target.value)}
                required
                value={assigneeUserId}
              >
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.displayName}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  list="plan-assignees"
                  onChange={(event) => setAssignee(event.target.value)}
                  required
                  value={assignee}
                />
                <datalist id="plan-assignees">
                  {people.map((person) => (
                    <option key={person} value={person} />
                  ))}
                </datalist>
              </>
            )}
          </label>
        </div>

        {template && validDensity && currentStage && (
          <div className="plan-preview" aria-live="polite">
            <strong>
              Starts in {currentStage.name}
              {currentIndex > 0 &&
                ` · ${currentIndex} earlier stage${currentIndex === 1 ? '' : 's'} marked as passed`}
            </strong>
            <ul>
              {(currentStage.targetTemperatureC !== null || currentStage.instructions) && (
                <li>
                  {currentStage.name}:{' '}
                  {currentStage.targetTemperatureC !== null
                    ? `hold ${currentStage.targetTemperatureC} °C`
                    : 'stage tasks'}
                  {currentStage.instructions ? ` · ${currentStage.instructions}` : ''}
                </li>
              )}
              {currentStage.additions.map((addition, index) => (
                <li key={`${addition.productId}-${index}`}>
                  Add {additionLabel(addition, products, batch.currentVolumeL)}
                </li>
              ))}
            </ul>
            <span>
              Later stages create their work orders when a density reading
              reaches them.
              {finishAt
                ? ` Planned to reach ${scale.format(template.endDensity)} around ${formatDateTime(
                    new Date(finishAt).toISOString(),
                  )}.`
                : ''}
            </span>
          </div>
        )}
        {template && startDensity.trim() !== '' && !validDensity && (
          <p className="form-error">
            The start density must be above the plan's {scale.format(template.endDensity)} end density.
          </p>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" disabled={!template} type="submit">
            <Icon name="check" size={16} />
            Apply plan
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

interface StageDraft {
  id: string
  name: string
  startsAtDensity: string
  /** The threshold as kept when the form opened, so an untouched one saves exactly. */
  keptStartsAt: number | null
  expectedDays: string
  targetTemperatureC: string
  instructions: string
  additions: Array<{ productId: string; dosage: string; dosageUnit: DosageUnit }>
}

function toDraft(stage: FermentationStageTemplate, products: TreatmentProduct[], scale: DensityScale): StageDraft {
  return {
    id: stage.id,
    name: stage.name,
    startsAtDensity:
      stage.startsAtDensity === null ? '' : scale.text(stage.startsAtDensity),
    keptStartsAt: stage.startsAtDensity,
    expectedDays: String(stage.expectedDays),
    targetTemperatureC:
      stage.targetTemperatureC === null ? '' : String(stage.targetTemperatureC),
    instructions: stage.instructions,
    additions: stage.additions.map((addition) => ({
      productId: addition.productId,
      dosage: String(addition.dosage),
      dosageUnit: additionUnit(addition, products.find((product) => product.id === addition.productId)),
    })),
  }
}

function fromDraft(stage: StageDraft, index: number, scale: DensityScale): FermentationStageTemplate {
  return {
    id: stage.id,
    name: stage.name.trim(),
    startsAtDensity: index === 0 ? null : scale.read(stage.startsAtDensity, stage.keptStartsAt),
    expectedDays: Number(stage.expectedDays),
    targetTemperatureC:
      stage.targetTemperatureC.trim() === ''
        ? null
        : Number(stage.targetTemperatureC),
    instructions: stage.instructions.trim(),
    additions: stage.additions.map((addition) => ({
      productId: addition.productId,
      dosage: Number(addition.dosage),
      dosageUnit: addition.dosageUnit,
    })),
  }
}

export function PlanTemplateModal({
  onClose,
  onSave,
  products,
  template,
}: {
  onClose: () => void
  onSave: (template: FermentationPlanTemplate) => string | null
  products: TreatmentProduct[]
  template?: FermentationPlanTemplate
}) {
  const live = useDensityScale()
  // Typed densities keep the unit the form opened with, even if the winery's changes meanwhile.
  const [scale] = useState(live)
  const keptEnd = template?.endDensity ?? 0.995
  const keptTolerance = template?.toleranceSg ?? 0.006
  const activeProducts = products.filter((product) => product.active)
  const [name, setName] = useState(template?.name ?? '')
  const [description, setDescription] = useState(template?.description ?? '')
  const [endDensity, setEndDensity] = useState(scale.text(keptEnd))
  const [tolerance, setTolerance] = useState(scale.differenceText(keptTolerance))
  const [stages, setStages] = useState<StageDraft[]>(
    template
      ? template.stages.map((stage) => toDraft(stage, products, scale))
      : [
          {
            id: crypto.randomUUID(),
            name: 'Inoculation',
            startsAtDensity: '',
            keptStartsAt: null,
            expectedDays: '2',
            targetTemperatureC: '',
            instructions: '',
            additions: [],
          },
        ],
  )
  const [error, setError] = useState<string | null>(null)

  const updateStage = (index: number, patch: Partial<StageDraft>) =>
    setStages((current) =>
      current.map((stage, stageIndex) =>
        stageIndex === index ? { ...stage, ...patch } : stage,
      ),
    )

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const next: FermentationPlanTemplate = {
      id: template?.id ?? crypto.randomUUID(),
      name: name.trim(),
      description: description.trim(),
      endDensity: scale.read(endDensity, keptEnd),
      toleranceSg: scale.readDifference(tolerance, keptTolerance),
      active: template?.active ?? true,
      stages: stages.map((stage, index) => fromDraft(stage, index, scale)),
    }
    const validation = validatePlanTemplate(next, products, scale.words)
    if (validation) {
      setError(validation)
      return
    }
    setError(onSave(next))
  }

  return (
    <ModalFrame
      eyebrow="FERMENTATION PLAN TEMPLATE"
      onClose={onClose}
      title={template ? `Edit ${template.name}` : 'New plan template'}
      wide
    >
      <form className="template-form" onSubmit={handleSubmit}>
        <div className="form-stack">
          <div className="form-grid">
            <label>
              <span>Name</span>
              <input onChange={(event) => setName(event.target.value)} required value={name} />
            </label>
            <label>
              <span>Description</span>
              <input onChange={(event) => setDescription(event.target.value)} value={description} />
            </label>
            <label>
              <span>End density</span>
              <div className="input-suffix">
                <input
                  onChange={(event) => setEndDensity(event.target.value)}
                  required
                  step={scale.step}
                  type="number"
                  value={endDensity}
                />
                <b>{scale.label}</b>
              </div>
            </label>
            <label>
              <span>Behind plan after a lag of</span>
              <div className="input-suffix">
                <input
                  min={scale.differenceStep}
                  onChange={(event) => setTolerance(event.target.value)}
                  required
                  step={scale.differenceStep}
                  type="number"
                  value={tolerance}
                />
                <b>{scale.label}</b>
              </div>
            </label>
          </div>

          <div className="template-stages">
            {stages.map((stage, index) => (
              <fieldset className="template-stage" key={stage.id}>
                <legend>Stage {index + 1}</legend>
                <div className="template-stage-grid">
                  <label>
                    <span>Name</span>
                    <input
                      onChange={(event) => updateStage(index, { name: event.target.value })}
                      required
                      value={stage.name}
                    />
                  </label>
                  <label>
                    <span>Starts at density</span>
                    {index === 0 ? (
                      <input disabled value="Plan start" />
                    ) : (
                      <input
                        onChange={(event) =>
                          updateStage(index, { startsAtDensity: event.target.value })
                        }
                        required
                        step={scale.step}
                        type="number"
                        value={stage.startsAtDensity}
                      />
                    )}
                  </label>
                  <label>
                    <span>Planned days</span>
                    <input
                      min="0.5"
                      onChange={(event) => updateStage(index, { expectedDays: event.target.value })}
                      required
                      step="0.5"
                      type="number"
                      value={stage.expectedDays}
                    />
                  </label>
                  <label>
                    <span>Target °C</span>
                    <input
                      onChange={(event) =>
                        updateStage(index, { targetTemperatureC: event.target.value })
                      }
                      placeholder="None"
                      step="0.5"
                      type="number"
                      value={stage.targetTemperatureC}
                    />
                  </label>
                </div>
                <label>
                  <span>Instructions</span>
                  <input
                    onChange={(event) => updateStage(index, { instructions: event.target.value })}
                    placeholder="For example, punch down twice daily"
                    value={stage.instructions}
                  />
                </label>
                <div className="template-additions">
                  {stage.additions.map((addition, additionIndex) => {
                    const product = products.find((item) => item.id === addition.productId)
                    const setAddition = (patch: Partial<StageDraft['additions'][number]>) =>
                      updateStage(index, {
                        additions: stage.additions.map((item, itemIndex) =>
                          itemIndex === additionIndex ? { ...item, ...patch } : item,
                        ),
                      })
                    const suited = product ? dosageUnitsFor(product) : []
                    const units = suited.includes(addition.dosageUnit) ? suited : [...suited, addition.dosageUnit]
                    return (
                      <div className="template-addition" key={`${stage.id}-${additionIndex}`}>
                        <select
                          aria-label={`Stage ${index + 1} addition product`}
                          onChange={(event) => {
                            const next = products.find((item) => item.id === event.target.value)
                            if (next) {
                              setAddition({
                                productId: next.id,
                                dosage: String(next.standardDosage),
                                dosageUnit: next.dosageUnit,
                              })
                            }
                          }}
                          value={addition.productId}
                        >
                          {activeProducts.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                          {product && !product.active && (
                            <option value={product.id}>{strings.plans.hiddenName(product.name)}</option>
                          )}
                        </select>
                        <div className="input-suffix">
                          <input
                            aria-label={`Stage ${index + 1} addition dosage`}
                            min="0.01"
                            onChange={(event) => setAddition({ dosage: event.target.value })}
                            required
                            step="any"
                            type="number"
                            value={addition.dosage}
                          />
                          <select
                            aria-label={`Stage ${index + 1} addition ${strings.treatments.unit.toLowerCase()}`}
                            className="unit"
                            onChange={(event) => {
                              const next = event.target.value as DosageUnit
                              // The same dose in the new unit; a weight can't turn into a volume, so then only the unit changes.
                              const convertible =
                                addition.dosage !== '' && isWeightDose(next) === isWeightDose(addition.dosageUnit)
                              setAddition({
                                dosage: convertible
                                  ? String(Number(convertDosage(Number(addition.dosage), addition.dosageUnit, next).toFixed(6)))
                                  : addition.dosage,
                                dosageUnit: next,
                              })
                            }}
                            title={strings.treatments.unit}
                            value={addition.dosageUnit}
                          >
                            {units.map((unit) => (
                              <option key={unit}>{unit}</option>
                            ))}
                          </select>
                        </div>
                        <button
                          aria-label={strings.plans.removeAddition}
                          className="row-button"
                          onClick={() =>
                            updateStage(index, {
                              additions: stage.additions.filter(
                                (_item, itemIndex) => itemIndex !== additionIndex,
                              ),
                            })
                          }
                          title={strings.plans.removeAddition}
                          type="button"
                        >
                          <Icon name="close" size={14} />
                        </button>
                      </div>
                    )
                  })}
                  <div className="template-stage-actions">
                    <button
                      className="secondary-button"
                      disabled={activeProducts.length === 0}
                      onClick={() => {
                        const first = activeProducts[0]
                        if (!first) return
                        updateStage(index, {
                          additions: [
                            ...stage.additions,
                            { productId: first.id, dosage: String(first.standardDosage), dosageUnit: first.dosageUnit },
                          ],
                        })
                      }}
                      type="button"
                    >
                      <Icon name="plus" size={14} />
                      Planned addition
                    </button>
                    {stages.length > 1 && (
                      <button
                        className="secondary-button"
                        onClick={() =>
                          setStages((current) =>
                            current.filter((_item, stageIndex) => stageIndex !== index),
                          )
                        }
                        type="button"
                      >
                        Remove stage
                      </button>
                    )}
                  </div>
                </div>
              </fieldset>
            ))}
            <button
              className="secondary-button"
              onClick={() =>
                setStages((current) => {
                  // Worked out in SG, then shown in the unit.
                  const previous = current.at(-1)
                  const previousThreshold =
                    current.length > 1 && previous
                      ? scale.read(previous.startsAtDensity, previous.keptStartsAt)
                      : Number.NaN
                  const suggestion = Number.isFinite(previousThreshold) ? previousThreshold - 0.02 : 1.06
                  const end = scale.read(endDensity, keptEnd)
                  return [
                    ...current,
                    {
                      id: crypto.randomUUID(),
                      name: '',
                      startsAtDensity: scale.text(Number.isFinite(end) ? Math.max(end + 0.005, suggestion) : suggestion),
                      keptStartsAt: null,
                      expectedDays: '3',
                      targetTemperatureC: '',
                      instructions: '',
                      additions: [],
                    },
                  ]
                })
              }
              type="button"
            >
              <Icon name="plus" size={14} />
              Add stage
            </button>
          </div>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" type="submit">
            <Icon name="check" size={16} />
            Save template
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

/** The winery's plan templates, as listed in Settings. */
/** The winery's plan templates; read-only, only the ones in use, without buttons. */
export function PlanTemplateList({ editable = true, onEdit }: { editable?: boolean; onEdit: (templateId: string) => void }) {
  const { planTemplates, treatmentProducts } = useWinery().data.state
  const toggle = useCommand(toggleActive)
  const density = useDensityScale()
  const p = strings.plans
  return (
    <List empty={p.empty} label={p.templates}>
      {(editable ? planTemplates : planTemplates.filter((template) => template.active)).map((template) => (
        <ListItem
          actions={
            editable && (
              <>
                <EditButton name={template.name} onClick={() => onEdit(template.id)} />
                <ActiveToggle
                  active={template.active}
                  name={template.name}
                  onToggle={() => toggle.run({ collection: 'planTemplates', id: template.id })}
                />
                <DeleteItem collection="planTemplates" item={template} />
              </>
            )
          }
          detail={p.stages(
            template.stages.map((stage) =>
              p.stage(
                stage.name,
                stage.startsAtDensity === null ? null : density.text(stage.startsAtDensity),
                stage.targetTemperatureC,
                stage.additions.map((addition) => additionLabel(addition, treatmentProducts)).join(', '),
              ),
            ),
          )}
          key={template.id}
          meta={p.summary(template.stages.length, density.format(template.endDensity), density.words.difference(template.toleranceSg))}
          title={template.active ? template.name : p.hiddenName(template.name)}
        />
      ))}
    </List>
  )
}
