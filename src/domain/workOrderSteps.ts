import { changeWorkOrderStatus, needsPlan, workOrderTypes } from './domain'
import type { WorkOrder, WorkOrderTemplate, WorkOrderType } from './types'

/*
 * Steps (#15): orders under another, such as cleaning the tank a rack empties. One level only: a
 * step has no steps of its own. No step moves wine itself; a Filtration step rides on its order's
 * rack, split, or blend.
 */

/** Work types that move wine on their own, so whose orders may have a Filtration step. */
const movesWine = (type: WorkOrderType) => type === 'Racking' || type === 'Splitting' || type === 'Blending'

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
  const filterable =
    movesWine(parent.type) &&
    Boolean(parent.operation) &&
    !stepsOf(parent.id, orders).some((step) => step.type === 'Filtration' && step.status !== 'cancelled')
  return workOrderTypes.filter((type) => (type === 'Filtration' ? filterable : !needsPlan(type)))
}

/** The templates a step of this order may start from: active, of a type it may be, and bringing no steps of their own. */
export function stepTemplates(parent: Pick<WorkOrder, 'id' | 'type' | 'operation'>, orders: WorkOrder[], templates: WorkOrderTemplate[]) {
  const types = stepTypes(parent, orders)
  return templates.filter((template) => template.active && types.includes(template.type) && !template.stepTemplateIds?.length)
}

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

/** The orders, with an order's unfinished steps cancelled along with it. */
export const cancelSteps = (parentId: string, orders: WorkOrder[], options: { at: string; comment: string }) =>
  orders.map((order) =>
    order.parentId === parentId && order.status !== 'done' && order.status !== 'cancelled'
      ? changeWorkOrderStatus(order, 'cancel', options)
      : order,
  )
