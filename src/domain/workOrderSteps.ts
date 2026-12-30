import { changeWorkOrderStatus, finalizesOperation, needsPlan, workOrderTypes } from './domain'
import type { FieldValue, PlannedOperation, WinerySettings, WorkOrder, WorkOrderTemplate, WorkOrderType } from './types'
import type { TargetKey } from './targets'
import { unfinishedFields } from './workOrderFields'

/*
 * Steps (#15): orders under another, such as cleaning the tank a rack empties. One level only: a
 * step has no steps of its own. No step moves wine itself; a Filtration step rides on its order's
 * rack, split, or blend.
 */

/**
 * A step to add: from a template, or of a type, named. What its window set (Emma 2026-12-30, 6A) it keeps; what it
 * left alone the step has from its order when it's made: its tank or wine (a cleaning, the tank its wine is in),
 * person, and date, and its template's minutes, description, and measurements.
 */
export interface StepChoice {
  templateId?: string
  type: WorkOrderType
  name: string
  targets?: TargetKey[]
  assignee?: string
  assigneeUserId?: string
  scheduledAt?: string
  estimatedMinutes?: number
  comment?: string
  readingSetId?: string
}

/** Work types that move wine on their own, so whose orders may have a Filtration step. */
const movesWine = (type: WorkOrderType) => type === 'Racking' || type === 'Splitting' || type === 'Blending'

/** The work types a step may be: none that moves wine, and Filtration where its order may filter. */
const typesFor = (filterable: boolean) => workOrderTypes.filter((type) => (type === 'Filtration' ? filterable : !needsPlan(type)))

/** An order's steps, by when they're scheduled. */
export const stepsOf = (orderId: string, orders: WorkOrder[]) =>
  orders.filter((order) => order.parentId === orderId).sort((left, right) => left.scheduledAt.localeCompare(right.scheduledAt))

/** How many of an order's steps are done, out of those not cancelled. */
export function stepProgress(orderId: string, orders: WorkOrder[]) {
  const steps = stepsOf(orderId, orders).filter((step) => step.status !== 'cancelled')
  return { done: steps.filter((step) => step.status === 'done').length, total: steps.length }
}

/** Whether steps can be added: not to a step, nor to an order done or cancelled. */
export const takesSteps = (order: Pick<WorkOrder, 'parentId' | 'status'>) =>
  !order.parentId && order.status !== 'done' && order.status !== 'cancelled'

/**
 * The work types a step of this order may be: none that moves wine, and Filtration under a planned
 * rack, split, or blend that doesn't have a Filtration step already.
 */
export function stepTypes(parent: Pick<WorkOrder, 'id' | 'type' | 'operation'>, orders: WorkOrder[]): WorkOrderType[] {
  return typesFor(
    movesWine(parent.type) &&
      Boolean(parent.operation) &&
      !stepsOf(parent.id, orders).some((step) => step.type === 'Filtration' && step.status !== 'cancelled'),
  )
}

/**
 * The work types a step may be while its order is made: as under an order, though a move's plan
 * may come after its steps, as long as it comes before the order is made.
 */
export const draftStepTypes = (type: WorkOrderType, steps: Array<Pick<StepChoice, 'type'>>) =>
  typesFor(movesWine(type) && !steps.some((step) => step.type === 'Filtration'))

/** The steps an order of this type may have, in turn: a second Filtration, or one under work that moves no wine, is left out. */
export const fittingSteps = <T extends Pick<StepChoice, 'type'>>(type: WorkOrderType, steps: T[]) =>
  steps.reduce<T[]>((kept, step) => (draftStepTypes(type, kept).includes(step.type) ? [...kept, step] : kept), [])

/** The templates a step may start from, given the types it may be: active, and bringing no steps of their own. */
export const templatesForStep = (types: WorkOrderType[], templates: WorkOrderTemplate[]) =>
  templates.filter((template) => template.active && types.includes(template.type) && !template.stepTemplateIds?.length)

/** The templates a step of this order may start from: active, of a type it may be, and bringing no steps of their own. */
export const stepTemplates = (parent: Pick<WorkOrder, 'id' | 'type' | 'operation'>, orders: WorkOrder[], templates: WorkOrderTemplate[]) =>
  templatesForStep(stepTypes(parent, orders), templates)

/** The steps a template brings (#15): each template it names that's still there. */
export const templateSteps = (template: Pick<WorkOrderTemplate, 'stepTemplateIds'>, templates: WorkOrderTemplate[]): StepChoice[] =>
  (template.stepTemplateIds ?? [])
    .flatMap((id) => templates.filter((item) => item.id === id))
    .map((item) => ({ templateId: item.id, type: item.type, name: item.name }))

/**
 * The templates a template may bring as steps: of a type a step of its orders may be (Filtration
 * under a move), bringing none themselves, and not itself.
 */
export const stepTemplateChoices = (template: Pick<WorkOrderTemplate, 'id' | 'type'>, templates: WorkOrderTemplate[]) =>
  templates.filter(
    (item) =>
      item.id !== template.id &&
      !item.stepTemplateIds?.length &&
      (item.type === 'Filtration' ? movesWine(template.type) : !needsPlan(item.type)),
  )

/** Whether a step is a Filtration riding on its order's move: done when the move is, not on its own. */
export const ridesOnParent = (order: Pick<WorkOrder, 'type' | 'parentId'>) => order.type === 'Filtration' && Boolean(order.parentId)

/**
 * A move's plan with Filtered ticked, for a Filtration step: with the values given, or keeping
 * those it has. Other plans are left as they are.
 */
export function filteringPlan(plan: PlannedOperation, fields?: Record<string, FieldValue>): PlannedOperation {
  const filtration = (current?: { fields: Record<string, FieldValue> }) => (fields ? { fields } : (current ?? { fields: {} }))
  switch (plan.kind) {
    case 'rack':
      return { ...plan, input: { ...plan.input, filtration: filtration(plan.input.filtration) } }
    case 'split':
      return { ...plan, input: { ...plan.input, filtration: filtration(plan.input.filtration) } }
    case 'blend':
      return { ...plan, input: { ...plan.input, filtration: filtration(plan.input.filtration) } }
    default:
      return plan
  }
}

/** A move's plan with Filtered unticked, once its Filtration step is cancelled. */
export function unfilteredPlan(plan: PlannedOperation): PlannedOperation {
  switch (plan.kind) {
    case 'rack':
      return { ...plan, input: { ...plan.input, filtration: undefined } }
    case 'split':
      return { ...plan, input: { ...plan.input, filtration: undefined } }
    case 'blend':
      return { ...plan, input: { ...plan.input, filtration: undefined } }
    default:
      return plan
  }
}

/** Why a step stays open when its order is done: it can't proceed, has fields to fill in, or work of its own to finalize or book. */
export type StepHold =
  | { kind: 'blocked'; reason?: string }
  | { kind: 'fields'; missing: string[] }
  | { kind: 'finalize' }
  | { kind: 'book' }

/**
 * An order's steps still open once it's done (#15): those that can simply be marked done with it,
 * and those that stay open, with why. A Filtration step riding on the order's move is left out,
 * as finalizing the move finishes it.
 */
export function openStepsOf(parentId: string, orders: WorkOrder[], settings: Pick<WinerySettings, 'fields'>) {
  const along: WorkOrder[] = []
  const staying: Array<{ step: WorkOrder; hold: StepHold }> = []
  for (const step of stepsOf(parentId, orders)) {
    if (step.status === 'done' || step.status === 'cancelled' || ridesOnParent(step)) continue
    const missing = unfinishedFields(step, settings)
    const hold: StepHold | null =
      step.status === 'blocked'
        ? { kind: 'blocked', reason: step.blockedReason }
        : missing.length > 0
          ? { kind: 'fields', missing }
          : step.round && step.round.kind !== 'tanks' && !step.round.bookedAt
            ? { kind: 'book' }
            : finalizesOperation(step)
              ? { kind: 'finalize' }
              : null
    if (hold) staying.push({ step, hold })
    else along.push(step)
  }
  return { along, staying }
}

/** The orders, with an order's unfinished steps cancelled along with it. */
export const cancelSteps = (parentId: string, orders: WorkOrder[], options: { at: string; comment: string }) =>
  orders.map((order) =>
    order.parentId === parentId && order.status !== 'done' && order.status !== 'cancelled'
      ? changeWorkOrderStatus(order, 'cancel', options)
      : order,
  )
