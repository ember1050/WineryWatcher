import { strings } from '../strings'
import { additionsLeft } from './additions'
import { wineryFields } from './fields'
import type { FieldDefinition, Vessel, WinerySettings, WorkOrder, WorkOrderBuiltIn, WorkOrderFieldItem } from './types'

/** The app's work-order fields, as Settings lists them for renaming (#15). */
export const workOrderBuiltIns: WorkOrderBuiltIn[] = ['type', 'name', 'target', 'assignee', 'scheduled', 'estimate', 'worked', 'description']

/** One field a work-order template or order asks for, with its definition (#15). */
export interface OrderFieldRow {
  field: FieldDefinition
  required: boolean
}

/**
 * The fields a template or order asks for, in its order. A field turned off since is left out
 * unless the order has a value for it already; one deleted since is left out.
 */
export function orderFieldRows(
  items: WorkOrderFieldItem[] | undefined,
  settings: Pick<WinerySettings, 'fields'>,
  values?: WorkOrder['fields'],
): OrderFieldRow[] {
  const fields = wineryFields(settings, 'work-order')
  return (items ?? []).flatMap((item) => {
    const field = fields.find((candidate) => candidate.id === item.fieldId)
    if (!field || (!field.active && values?.[field.id] === undefined)) return []
    return [{ field, required: item.required }]
  })
}

/** What must be done before an order can be finished: required fields left empty and required steps not ticked, by name. */
export function unfinishedFields(order: Pick<WorkOrder, 'items' | 'fields'>, settings: Pick<WinerySettings, 'fields'>) {
  return orderFieldRows(order.items, settings, order.fields)
    .filter(({ field, required }) => required && field.active && order.fields?.[field.id] === undefined)
    .map(({ field }) => field.label)
}

/**
 * What an order still needs before it can be done: its required fields and steps, by name; for one
 * over several tanks (#15), each tank ticked with what it lacks, as "B01 (Rinse, Drain)", and at
 * least one tank ticked; and the additions neither done nor left out (Emma 2026-12-28).
 */
export function stillToDoOf(
  order: Pick<WorkOrder, 'items' | 'fields' | 'round' | 'additions'>,
  settings: Pick<WinerySettings, 'fields'>,
  vessels: Array<Pick<Vessel, 'id' | 'name'>>,
) {
  const left = additionsLeft(order).length
  const additions = left > 0 ? [strings.workOrders.additions.left(left)] : []
  const round = order.round
  if (round?.kind !== 'tanks') return [...additions, ...unfinishedFields(order, settings)]
  const r = strings.workOrders.round
  const ticked = round.vesselIds.filter((id) => !round.skipped?.includes(id))
  if (ticked.length === 0) return [r.noTanks]
  const required = orderFieldRows(order.items, settings).filter(({ field, required }) => required && field.active)
  return ticked.flatMap((vesselId) => {
    const missing = required.filter(({ field }) => round.values?.[vesselId]?.[field.id] === undefined).map(({ field }) => field.label)
    const name = vessels.find((vessel) => vessel.id === vesselId)?.name ?? vesselId
    return missing.length > 0 ? [r.tankMissing(name, missing.join(', '))] : []
  })
}
