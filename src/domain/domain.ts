import type {
  AnalysisDefinition,
  Batch,
  BatchLineage,
  BatchLocation,
  BlendBatchesInput,
  BlendContributionInput,
  CellarLayoutPosition,
  DestinationInput,
  EventMention,
  Filtration,
  InventoryLot,
  InventoryMovement,
  MetricId,
  PackagedOutput,
  RackBatchInput,
  SanitationRecord,
  SplitBatchInput,
  StartBatchInput,
  TimelineEvent,
  TreatmentApplication,
  TreatmentApplicationInput,
  TreatmentProduct,
  Vessel,
  VesselState,
  VolumeChangeInput,
  PlannedOperation,
  WinerySettings,
  WorkOrder,
  WorkOrderStatus,
  WorkOrderType,
} from './types'
import { batchMention, tankMention } from './activity'
import { fixed, readingUnit, shownReading } from './density'
import { dosageUnitsFor, doseText, measuresIngredient } from './dosage'
import { formatNumber, formatVolume } from './format'
import { lotName } from './inventory'
import { describeOutput, isContainer, outputProblem, packagedVolume } from './packaging'
import { inUse } from './removal'

export { formatDate, formatDateTime, formatMoney, formatNumber, formatVolume } from './format'
export { convertDosage, dosageFromQuantity, dosageUnitsFor, doseText, measuresIngredient, quantityFromDosage } from './dosage'

let ACTOR = 'Emma Pinnell'

/** The person recorded on new entries: the signed-in member, or the demo user. */
export function currentActor() {
  return ACTOR
}

export function setActorName(name: string) {
  if (name.trim()) ACTOR = name.trim()
}

export interface CurrentUser {
  name: string
  /** Present for members of a shared winery. */
  userId?: string
}

/** Matches by member ID when both sides have one, otherwise by name. */
export function isAssignedTo(
  order: Pick<WorkOrder, 'assignee' | 'assigneeUserId'>,
  user: CurrentUser,
) {
  if (order.assigneeUserId && user.userId) return order.assigneeUserId === user.userId
  return order.assignee === user.name
}

export function initialsFor(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '—'
  )
}

/**
 * Due today and overdue are derived from the schedule in local time, so they
 * stay correct as time passes. Legacy stored "due"/"overdue" count as open.
 */
export function workOrderStatus(
  order: Pick<WorkOrder, 'scheduledAt' | 'status'>,
  now: Date | number,
): WorkOrderStatus {
  if (
    order.status === 'done' ||
    order.status === 'blocked' ||
    order.status === 'cancelled'
  ) {
    return order.status
  }
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  const startOfTomorrow = new Date(startOfToday)
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1)
  const scheduled = new Date(order.scheduledAt).getTime()
  if (scheduled < startOfToday.getTime()) return 'overdue'
  if (scheduled < startOfTomorrow.getTime()) return 'due'
  return 'open'
}

/** A date in the format datetime-local inputs use, in local time. */
export function localDateTimeValue(date = new Date()) {
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16)
}

const orderStatusLabels: Record<WorkOrderStatus, string> = {
  open: 'Open',
  due: 'Due today',
  overdue: 'Overdue',
  blocked: 'Cannot proceed',
  done: 'Done',
  cancelled: 'Cancelled',
}

/** The kinds of work order, in the order they're offered. */
export const workOrderTypes: WorkOrderType[] = [
  'General',
  'Analysis',
  'Blending',
  'Cleaning',
  'Filtration',
  'Treatment',
  'Racking',
  'Splitting',
  'Volume change',
]

export function workOrderStatusLabel(status: WorkOrderStatus) {
  return orderStatusLabels[status]
}

/** What heads an order's window: its code and kind of work. */
export const workOrderEyebrow = (order: Pick<WorkOrder, 'code' | 'type'>) => `${order.code} · ${order.type.toUpperCase()}`

/** True for a currency the browser knows, such as EUR. */
export function isCurrencyCode(code: string) {
  return Intl.supportedValuesOf('currency').includes(code)
}



export function getVesselState(
  vessel: Vessel,
  batches: Batch[],
): VesselState {
  const batch = batches.find((item) => item.id === vessel.batchId)
  if (batch) {
    const current = batch.currentTemperatureC
    const target = batch.targetTemperatureC
    if (current !== null && target !== null && current > target + 2) {
      return 'attention'
    }
    return 'active'
  }

  // A barrel in storage is sound and ready, once drained and rinsed.
  return vessel.cleanliness === 'clean' || vessel.cleanliness === 'stored' ? 'ready' : 'needs-cleaning'
}

export const defaultSettings: Omit<WinerySettings, 'id'> = {
  batchNumberFormat: '{YYYY}-WW-{NNN}',
  autoBatchNumbers: true,
  currency: 'USD',
  lengthUnit: 'm',
  dateStyle: 'month-first',
  workerAdds: [],
  // Purdue Extension FS-57-W burns sulfur every three to four weeks; Enartis tops holding water up every two to four.
  sulfurEveryWeeks: 4,
  topUpEveryWeeks: 3,
  // Density and temperature are checked daily while a wine ferments; the starter plans end at 0.995 and 0.996 SG.
  checkEveryHours: 24,
  dryAtSg: 0.996,
}

/** The winery's settings, with defaults for anything not set yet. */
export function winerySettings(records: WinerySettings[]): WinerySettings {
  return { ...defaultSettings, ...records.find((item) => item.id === 'winery'), id: 'winery' }
}

const runningNumber = /\{(N+)\}/

/** True when a reading falls outside its analysis's allowed range. */
export function isOutsideRange(value: number, definition: Pick<AnalysisDefinition, 'min' | 'max'>) {
  const { min, max } = definition
  return (min !== null && min !== undefined && value < min) || (max !== null && max !== undefined && value > max)
}

/** True for http and https addresses, the only links the app opens. */
export function isWebAddress(url: string) {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol)
  } catch {
    return false
  }
}

/** A usable format has exactly one running number, such as {NNN}. */
export function isBatchNumberFormat(format: string) {
  return (format.match(/\{N+\}/g) ?? []).length === 1
}

/** The next batch numbers in a format, counting on from the highest one already used. */
export function nextBatchNumbers(
  batches: Batch[],
  format = defaultSettings.batchNumberFormat,
  count = 1,
  now = new Date(),
) {
  const year = String(now.getFullYear())
  const filled = format.replaceAll('{YYYY}', year).replaceAll('{YY}', year.slice(2))
  const match = filled.match(runningNumber)
  if (!match || match.index === undefined) return Array.from({ length: count }, () => '')
  const before = filled.slice(0, match.index)
  const after = filled.slice(match.index + match[0].length)
  const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`^${literal(before)}(\\d+)${literal(after)}$`, 'i')
  const highest = batches.reduce((current, batch) => {
    const found = batch.number.match(pattern)
    return found ? Math.max(current, Number(found[1])) : current
  }, 0)
  return Array.from(
    { length: count },
    (_, index) => `${before}${String(highest + 1 + index).padStart(match[1].length, '0')}${after}`,
  )
}

export function nextBatchNumber(batches: Batch[], format?: string) {
  return nextBatchNumbers(batches, format)[0]
}

/**
 * Numbers for a wine's next parts: its number with -1, -2, and so on,
 * counting on from its highest part so far and skipping numbers in use.
 */
export function nextPartNumbers(wine: Pick<Batch, 'id' | 'number'>, batches: Batch[], count: number) {
  const taken = new Set(batches.map((batch) => batch.number.trim().toLocaleLowerCase()))
  let index = batches.reduce((highest, batch) => {
    const found = batch.partOf === wine.id ? /-(\d+)$/.exec(batch.number) : null
    return found ? Math.max(highest, Number(found[1])) : highest
  }, 0)
  return Array.from({ length: count }, () => {
    index += 1
    while (taken.has(`${wine.number}-${index}`.toLocaleLowerCase())) index += 1
    return `${wine.number}-${index}`
  })
}

/** The work-order type for each kind of planned operation. */
export const plannedOrderTypes: Record<PlannedOperation['kind'], WorkOrderType> = {
  rack: 'Racking',
  split: 'Splitting',
  blend: 'Blending',
  volume: 'Volume change',
  treatment: 'Treatment',
}

/** Whether finalizing the order runs an operation: a planned one, or recording readings on its batch (an analysis, or a reading set it asks for). */
export const finalizesOperation = (order: WorkOrder) =>
  Boolean(order.operation) || ((order.type === 'Analysis' || Boolean(order.readingSetId)) && Boolean(order.batchId))

/** A round of readings or treatments not yet saved: it's finished by saving its table, not marked done (Emma 2026-12-30, 4A). */
export const awaitsBooking = (order: Pick<WorkOrder, 'round'>) => Boolean(order.round && order.round.kind !== 'tanks' && !order.round.bookedAt)

/** Whether an order is work on a batch: its own, or a round with the batch among its wines. */
export const isOrderFor = (order: Pick<WorkOrder, 'batchId' | 'round' | 'additions'>, batchId: string) =>
  order.batchId === batchId || Boolean(order.round?.batchIds.includes(batchId)) || Boolean(order.additions?.some((line) => line.batchId === batchId))

/** A tank's open Cleaning order, if it has one: its own, or one over several tanks with it ticked (Emma 2026-12-29). */
export const openCleaningOrder = (vesselId: string, orders: WorkOrder[]) =>
  orders.find(
    (order) =>
      order.type === 'Cleaning' &&
      order.status !== 'done' &&
      order.status !== 'cancelled' &&
      (order.vesselId === vesselId ||
        (order.round?.kind === 'tanks' && order.round.vesselIds.includes(vesselId) && !order.round.skipped?.includes(vesselId))),
  )

/** The kind of operation a work type can plan, if any. A filtration is a rack with Filtered ticked (#15). */
export const plannedKindOf = (type: WorkOrderType): PlannedOperation['kind'] | undefined =>
  type === 'Filtration'
    ? 'rack'
    : (Object.keys(plannedOrderTypes) as Array<PlannedOperation['kind']>).find((kind) => plannedOrderTypes[kind] === type)

/** Whether a plan suits an order of this type: its kind of operation, and for a filtration, Filtered ticked. */
export const planSuits = (type: WorkOrderType, plan: PlannedOperation) =>
  plannedKindOf(type) === plan.kind && (type !== 'Filtration' || (plan.kind === 'rack' && Boolean(plan.input.filtration)))

/** Work types that move wine, so their orders need a plan to carry out; other jobs are General. */
export const needsPlan = (type: WorkOrderType) =>
  type === 'Racking' || type === 'Splitting' || type === 'Blending' || type === 'Filtration'

export type WorkOrderAction = 'done' | 'reopen' | 'block' | 'unblock' | 'cancel' | 'reactivate'

const workOrderActions: Record<
  WorkOrderAction,
  { from: Array<WorkOrder['status']>; to: WorkOrder['status']; label: string }
> = {
  // Stored "due" and "overdue" predate derived statuses and count as open.
  done: { from: ['open', 'due', 'overdue', 'blocked'], to: 'done', label: 'Marked done' },
  reopen: { from: ['done'], to: 'open', label: 'Reopened' },
  block: { from: ['open', 'due', 'overdue'], to: 'blocked', label: 'Cannot proceed' },
  unblock: { from: ['blocked'], to: 'open', label: 'Returned to open' },
  cancel: { from: ['open', 'due', 'overdue', 'blocked'], to: 'cancelled', label: 'Cancelled' },
  reactivate: { from: ['cancelled'], to: 'open', label: 'Reactivated' },
}

export function workOrderActionLabel(action: WorkOrderAction) {
  return workOrderActions[action].label
}

/** The actions an order's stored status allows. */
export function availableWorkOrderActions(order: Pick<WorkOrder, 'status'>) {
  return (Object.keys(workOrderActions) as WorkOrderAction[]).filter((action) =>
    workOrderActions[action].from.includes(order.status),
  )
}

/** Moves an order to a new status and records who did it, when, and why. */
export function changeWorkOrderStatus(
  order: WorkOrder,
  action: WorkOrderAction,
  options: { at: string; comment?: string },
): WorkOrder {
  const rule = workOrderActions[action]
  if (!rule.from.includes(order.status)) {
    throw new Error(`${order.code} can't be ${rule.label.toLocaleLowerCase()} from its current status.`)
  }
  const comment = options.comment?.trim() || undefined
  if (action === 'block' && !comment) {
    throw new Error('Explain why the work cannot proceed.')
  }
  return {
    ...order,
    status: rule.to,
    blockedReason: rule.to === 'blocked' ? comment : undefined,
    history: [
      ...(order.history ?? []),
      { at: options.at, actor: ACTOR, status: rule.to, comment },
    ],
  }
}

export type WorkOrderEdit = Partial<
  Pick<
    WorkOrder,
    | 'type'
    | 'name'
    | 'target'
    | 'batchId'
    | 'vesselId'
    | 'assignee'
    | 'assigneeUserId'
    | 'scheduledAt'
    | 'estimatedMinutes'
    | 'workedMinutes'
    | 'comment'
    | 'links'
  >
>

/** Changes an order's details and records what changed. A general job may be for no tank or wine (Emma 2026-12-30, 7A). */
export function editWorkOrder(order: WorkOrder, changes: WorkOrderEdit, at: string): WorkOrder {
  const next: WorkOrder = { ...order, ...changes }
  next.name = next.name.trim()
  next.target = next.target.trim()
  next.assignee = next.assignee.trim()
  next.comment = next.comment?.trim() || undefined
  if (!next.links?.length) next.links = undefined
  if (!next.name) throw new Error('Enter a work-order name.')
  if (!next.assignee) throw new Error('Choose who the work is assigned to.')
  if (!Number.isFinite(Date.parse(next.scheduledAt))) throw new Error('Enter a valid schedule.')
  if (
    next.estimatedMinutes !== undefined &&
    (!Number.isFinite(next.estimatedMinutes) || next.estimatedMinutes < 0)
  ) {
    throw new Error('Estimated time must be zero or more minutes.')
  }
  if (next.workedMinutes !== undefined && (!Number.isFinite(next.workedMinutes) || next.workedMinutes < 0)) {
    throw new Error('Time worked must be zero or more minutes.')
  }
  next.assigneeInitials = initialsFor(next.assignee)
  const labels: Partial<Record<keyof WorkOrderEdit, string>> = {
    type: 'type',
    name: 'name',
    target: 'target',
    batchId: 'target',
    vesselId: 'target',
    assignee: 'assignee',
    scheduledAt: 'schedule',
    estimatedMinutes: 'estimated time',
    workedMinutes: 'time worked',
    comment: 'description',
    links: 'links',
  }
  const changed = (Object.keys(labels) as Array<keyof WorkOrderEdit>).filter(
    (key) => JSON.stringify(order[key] ?? '') !== JSON.stringify(next[key] ?? ''),
  )
  if (changed.length === 0) return order
  return {
    ...next,
    history: [
      ...(order.history ?? []),
      {
        at,
        actor: ACTOR,
        status: 'edited',
        comment: `Changed ${[...new Set(changed.map((key) => labels[key]))].join(', ')}`,
      },
    ],
  }
}

/** Records that an empty tank was cleaned. */
export function markVesselClean(vessels: Vessel[], vesselId: string, at: string): Vessel[] {
  const vessel = vessels.find((item) => item.id === vesselId)
  if (!vessel) throw new Error('That tank no longer exists.')
  if (vessel.batchId) throw new Error(`${vessel.name} holds a batch, so it can't be cleaned now.`)
  return vessels.map((item) =>
    item.id === vesselId ? { ...item, cleanliness: 'clean' as const, lastSanitizedAt: at } : item,
  )
}

/**
 * The cleanings a change to the tanks records: each existing tank it leaves
 * clean with a different last-cleaned time, such as after Mark cleaned.
 */
export function cleaningsBetween(before: Vessel[], after: Vessel[], by: string): SanitationRecord[] {
  return after.flatMap((vessel) => {
    const previous = before.find((item) => item.id === vessel.id)
    return previous && vessel.cleanliness === 'clean' && vessel.lastSanitizedAt !== previous.lastSanitizedAt
      ? [{ id: crypto.randomUUID(), vesselId: vessel.id, at: vessel.lastSanitizedAt, by }]
      : []
  })
}

/** Fills tanks in order, each up to its capacity, until the wine runs out; the last ones may get none. */
export function fillInOrder(sourceVolumeL: number, capacitiesL: number[]): number[] {
  let remaining = sourceVolumeL
  return capacitiesL.map((capacity) => {
    const volume = Math.floor(Math.max(0, Math.min(capacity, remaining)))
    remaining -= volume
    return volume
  })
}

/**
 * Proposes split volumes by filling destinations in order up to their
 * capacity. When earlier tanks would take all the wine, it is shared out so
 * every destination gets some.
 */
export function proposeSplitVolumes(sourceVolumeL: number, capacitiesL: number[]): number[] {
  const sequential = fillInOrder(sourceVolumeL, capacitiesL)
  if (sequential.every((volume) => volume > 0)) return sequential
  const share = Math.floor(sourceVolumeL / Math.max(1, capacitiesL.length))
  return capacitiesL.map((capacity) => Math.min(capacity, share))
}

/**
 * Proposes how much wine each tank of a rack takes: they fill in order up to
 * their capacity, and the last one reached takes exactly what's left, so no
 * sliver stays behind. Wine the tanks can't hold stays in the source.
 */
export function proposeRackVolumes(volumeL: number, capacitiesL: number[]): number[] {
  let remaining = Math.max(0, volumeL)
  return capacitiesL.map((capacity) => {
    const volume = Math.round(Math.min(capacity, remaining) * 1000) / 1000
    remaining -= volume
    return volume
  })
}

/**
 * Proposes volumes for tanks chosen one by one: in order, as
 * proposeRackVolumes does, unless that leaves a tank with none. Then the
 * wine is shared out so every tank gets some, in whole liters up to each
 * one's capacity, until exactly all of it is placed.
 */
export function shareRackVolumes(volumeL: number, capacitiesL: number[]): number[] {
  const inOrder = proposeRackVolumes(volumeL, capacitiesL)
  if (volumeL <= 0 || inOrder.every((volume) => volume > 0)) return inOrder
  const volumes = capacitiesL.map(() => 0)
  let remaining = volumeL
  let open = capacitiesL.map((_, index) => index)
  while (remaining > 0.0005 && open.length > 0) {
    const share = Math.max(1, Math.floor(remaining / open.length))
    for (const index of open) {
      const give = Math.min(capacitiesL[index] - volumes[index], share, remaining)
      volumes[index] += give
      remaining -= give
    }
    open = open.filter((index) => capacitiesL[index] - volumes[index] > 0.0005)
  }
  return volumes.map((volume) => Math.round(volume * 1000) / 1000)
}

/** Where a tank sits on its cellar map; tanks not yet placed start in the middle. */
export const mapPosition = (layout: Record<string, CellarLayoutPosition>, vesselId: string) =>
  layout[vesselId] ?? { xPercent: 50, yPercent: 50 }

/** The next free tank number after this one: A04 gives A05, B9 gives B10, and BARREL gives BARREL 2. */
export function nextTankName(name: string, vessels: Pick<Vessel, 'name'>[]) {
  const taken = new Set(vessels.map((vessel) => vessel.name.toLocaleLowerCase()))
  const [, stem, digits] = /^(.*?)(\d*)$/.exec(name) ?? ['', name, '']
  for (let number = digits ? Number(digits) + 1 : 2; ; number += 1) {
    const candidate = digits ? `${stem}${String(number).padStart(digits.length, '0')}` : `${stem} ${number}`
    if (!taken.has(candidate.toLocaleLowerCase())) return candidate
  }
}

/**
 * Names for a run of tanks counting up from the first, keeping its zero
 * padding: T01, T02, T03. Null when the first name doesn't end in a number.
 */
export function tankRun(first: string, count: number) {
  const [, stem, digits] = /^(.*?)(\d+)$/.exec(first.trim().toUpperCase()) ?? []
  if (digits === undefined) return null
  return Array.from({ length: count }, (_, index) => `${stem}${String(Number(digits) + index).padStart(digits.length, '0')}`)
}

/** A tank's prefix and number, as on its card. */
export const vesselLabel = (vessel: Pick<Vessel, 'name' | 'prefix'>) => `${vessel.prefix ?? ''}${vessel.name}`

/** What a tank's card says about the batch inside: its number, or its designation when the tank is set to that. */
export function cardBatchLabel(vessel: Vessel, batch: Batch) {
  return vessel.cardLabel === 'designation' && batch.designation.trim() ? batch.designation : batch.number
}

/** Each vessel a batch has been in. Records from before this was kept list only the current one. */
export function batchLocations(batch: Batch): BatchLocation[] {
  if (batch.locations) return batch.locations
  return batch.vesselId ? [{ vesselId: batch.vesselId, from: vesselSince(batch), to: null }] : []
}

/**
 * The vessel fields for a batch moving to a vessel, or out of the cellar with
 * null. Its stay in the previous vessel ends; a new batch passes null.
 */
export function placeBatch(batch: Batch | null, vesselId: string | null, at: string) {
  const stays = batch ? batchLocations(batch) : []
  if (batch && batch.vesselId === vesselId) return { vesselId, locations: stays }
  const ended = stays.map((stay) => (stay.to ? stay : { ...stay, to: at }))
  if (!vesselId) return { vesselId, locations: ended }
  return { vesselId, vesselSince: at, locations: [...ended, { vesselId, from: at, to: null }] }
}

/** The batches a vessel has held, newest first. */
export function tankHistory(vesselId: string, batches: Batch[]) {
  return batches
    .flatMap((batch) =>
      batchLocations(batch)
        .filter((stay) => stay.vesselId === vesselId)
        .map((stay) => ({ batch, from: stay.from, to: stay.to ?? null })),
    )
    .sort((left, right) => Date.parse(right.from) - Date.parse(left.from))
}

/** When the batch entered the vessel it is in now. */
export function vesselSince(batch: Batch) {
  if (batch.vesselSince) return batch.vesselSince
  const lastRack = batch.events
    .filter((event) => event.title === 'Batch racked')
    .reduce<string | null>(
      (latest, event) => (!latest || Date.parse(event.occurredAt) > Date.parse(latest) ? event.occurredAt : latest),
      null,
    )
  return lastRack ?? batch.startedAt
}

export function nextWorkOrderCode(orders: WorkOrder[]) {
  const year = new Date().getFullYear()
  const highest = orders.reduce((current, order) => {
    const match = order.code.match(new RegExp(`^WO-${year}-(\\d+)$`))
    return match ? Math.max(current, Number(match[1])) : current
  }, 0)
  return `WO-${year}-${String(highest + 1).padStart(3, '0')}`
}

function ensureBatchNumberAvailable(
  batches: Batch[],
  batchNumber: string,
  excludedBatchId?: string,
) {
  const normalized = batchNumber.trim().toLocaleLowerCase()
  if (!normalized) {
    throw new Error('Enter a batch number.')
  }
  if (
    batches.some(
      (batch) =>
        batch.id !== excludedBatchId &&
        batch.number.trim().toLocaleLowerCase() === normalized,
    )
  ) {
    throw new Error(`Batch number ${batchNumber.trim()} is already in use.`)
  }
}

/**
 * An active batch that isn't in a tank yet, such as fruit waiting to be
 * crushed. A wine in several tanks isn't waiting: its parts are in tanks.
 */
export const isWaiting = (batch: Pick<Batch, 'status' | 'vesselId' | 'inParts'>) =>
  batch.status === 'active' && !batch.vesselId && !batch.inParts

/** An active batch work can be done on. A wine in several tanks isn't one: work is done on its parts. */
export const isWorkable = (batch: Pick<Batch, 'status' | 'inParts'>) => batch.status === 'active' && !batch.inParts

/** Why nothing can be done on a wine in several tanks itself. */
export const inPartsReason = (batch: Pick<Batch, 'number'>) =>
  `${batch.number} is in several tanks. Choose one of its parts.`

/** A wine's parts, finished ones too, in number order. */
export const partsOf = (wine: Pick<Batch, 'id'>, batches: Batch[]) =>
  batches
    .filter((batch) => batch.partOf === wine.id)
    .sort((left, right) => left.number.localeCompare(right.number, undefined, { numeric: true }))

/** The wines in these tanks now, tank by tank; a tank holding part of a wine gives that part. */
export const winesIn = (vesselIds: string[], batches: Batch[]) =>
  vesselIds.flatMap((vesselId) => batches.filter((batch) => isWorkable(batch) && batch.vesselId === vesselId).map((batch) => batch.id))

/**
 * The wines compared for those chosen: a wine in several tanks stands for its parts, each its own
 * curve (Emma 2026-12-28), those still holding wine if any do.
 */
export const comparedWines = (chosen: Batch[], batches: Batch[]) => [
  ...new Set(
    chosen.flatMap((batch) => {
      if (!batch.inParts) return [batch.id]
      const parts = partsOf(batch, batches)
      const holding = parts.filter((part) => part.status === 'active')
      return (holding.length > 0 ? holding : parts).map((part) => part.id)
    }),
  ),
]

/** The wine a batch holds now; for a wine in several tanks, what its parts hold. */
export const wineVolume = (batch: Batch, batches: Batch[]) =>
  batch.inParts
    ? partsOf(batch, batches)
        .filter((part) => part.status === 'active')
        .reduce((sum, part) => sum + part.currentVolumeL, 0)
    : batch.currentVolumeL

function activeBatch(batches: Batch[], batchId: string) {
  const batch = batches.find((item) => item.id === batchId)
  if (!batch) {
    throw new Error('The selected batch no longer exists.')
  }
  if (batch.status !== 'active') {
    throw new Error('This operation requires an active batch.')
  }
  if (batch.inParts) {
    throw new Error(inPartsReason(batch))
  }
  return batch
}

/** A tank that isn't clean needs its check before wine goes in; a barrel in storage is drained and rinsed. */
const fillCheckMissing = (vessel: Vessel) =>
  vessel.cleanliness === 'stored'
    ? `Confirm ${vessel.name} was drained and rinsed.`
    : `Confirm sanitation for ${vessel.name}.`

/** Wine goes only into tanks in use; an archived one is restored first. */
function refuseArchived(vessel: Vessel) {
  if (!inUse(vessel)) throw new Error(`${vessel.name} is archived. Restore it on the Tanks page to use it again.`)
}

function availableDestination(
  vessels: Vessel[],
  vesselId: string,
  confirmClean: boolean,
) {
  const vessel = vessels.find((item) => item.id === vesselId)
  if (!vessel) {
    throw new Error('The selected destination tank no longer exists.')
  }
  refuseArchived(vessel)
  if (vessel.batchId) {
    throw new Error(`${vessel.name} is already occupied.`)
  }
  if (vessel.cleanliness !== 'clean' && !confirmClean) {
    throw new Error(fillCheckMissing(vessel))
  }
  return vessel
}

function analysisSnapshots(definitions: AnalysisDefinition[]) {
  return definitions
    .filter(
      (definition) =>
        definition.id !== 'temperature' && !definition.hidden,
    )
    .map((definition) => ({
      id: definition.id,
      label: definition.name,
      abbreviation: definition.abbreviation,
      value: null,
      unit: definition.unit,
      observedAt: null,
    }))
}

export function startBatch(
  vessels: Vessel[],
  batches: Batch[],
  input: StartBatchInput,
  definitions: AnalysisDefinition[],
): { vessels: Vessel[]; batches: Batch[]; batchId: string } {
  const vessel = input.vesselId === null ? null : vessels.find((item) => item.id === input.vesselId)
  if (vessel === undefined) {
    throw new Error('The selected tank no longer exists.')
  }
  if (vessel) refuseArchived(vessel)
  if (vessel?.batchId) {
    throw new Error('This tank is already occupied.')
  }
  const batchNumber = input.batchNumber.trim()
  ensureBatchNumberAvailable(batches, batchNumber)
  if (!Number.isFinite(input.startingVolumeL) || input.startingVolumeL <= 0) {
    throw new Error('Starting volume must be greater than zero.')
  }
  if (vessel && input.startingVolumeL > vessel.capacityL) {
    throw new Error(
      `Starting volume cannot exceed ${formatVolume(vessel.capacityL)}.`,
    )
  }
  const uncleanReason = input.uncleanReason?.trim()
  const startsUnclean = vessel !== null && vessel.cleanliness !== 'clean' && !input.confirmClean
  if (startsUnclean && !uncleanReason) {
    throw new Error(
      vessel.cleanliness === 'stored'
        ? `Record that ${vessel.name} was drained and rinsed, or give a reason to start without rinsing.`
        : 'Mark the tank as cleaned, or give a reason to start without cleaning.',
    )
  }
  if (
    input.startingSugarBrix !== null &&
    (!Number.isFinite(input.startingSugarBrix) || input.startingSugarBrix < 0)
  ) {
    throw new Error('Enter a valid starting sugar value.')
  }

  const batchId = crypto.randomUUID()
  const now = new Date().toISOString()
  const batch: Batch = {
    id: batchId,
    number: batchNumber,
    category: input.category,
    variety: input.variety,
    designation: input.designation?.trim() || 'New lot',
    productionYear: new Date(input.startedAt).getFullYear(),
    qualityGrade: input.qualityGrade,
    startingSugarBrix: input.startingSugarBrix,
    initialVolumeL: input.startingVolumeL,
    currentVolumeL: input.startingVolumeL,
    lossVolumeL: 0,
    ...placeBatch(null, vessel?.id ?? null, input.startedAt),
    status: 'active',
    startedAt: input.startedAt,
    updatedAt: now,
    currentTemperatureC: null,
    targetTemperatureC: null,
    analyses: analysisSnapshots(definitions),
    observations: [],
    events: [
      {
        id: crypto.randomUUID(),
        kind: 'operation',
        title: 'Batch started',
        detail: vessel
          ? `${formatVolume(input.startingVolumeL)} started in tank ${vessel.name}.${
              !startsUnclean
                ? ''
                : vessel.cleanliness === 'stored'
                  ? ` Started without rinsing the barrel: ${uncleanReason}`
                  : ` Started without cleaning the tank: ${uncleanReason}`
            }`
          : `${formatVolume(input.startingVolumeL)} started, not in a tank yet.`,
        occurredAt: input.startedAt,
        actor: ACTOR,
        mentions: vessel ? [tankMention(vessel)] : [],
      },
    ],
    ...(input.fields && Object.keys(input.fields).length > 0 ? { fields: input.fields } : {}),
  }

  return {
    batchId,
    batches: [batch, ...batches],
    vessels: vessels.map((item) =>
      item.id === vessel?.id
        ? {
            ...item,
            batchId,
            // Starting without cleaning records no sanitation.
            cleanliness: startsUnclean ? item.cleanliness : 'clean',
            lastSanitizedAt:
              item.cleanliness === 'clean' || startsUnclean
                ? item.lastSanitizedAt
                : input.startedAt,
          }
        : item,
    ),
  }
}

/** When a measurement was last taken on a batch, by its readings and the latest value shown; -Infinity if never. */
function lastTakenAt(batch: Batch, metricId: MetricId) {
  const times = [
    batch.analyses.find((analysis) => analysis.id === metricId)?.observedAt,
    ...batch.observations.filter((observation) => observation.metricId === metricId).map((observation) => observation.observedAt),
  ].map((at) => (at ? Date.parse(at) : Number.NaN))
  return Math.max(Number.NEGATIVE_INFINITY, ...times.filter(Number.isFinite))
}

export function recordObservation(
  batches: Batch[],
  batchId: string,
  definition: AnalysisDefinition,
  value: number,
  observedAt: string,
) {
  return recordReadings(batches, batchId, [{ definition, value }], observedAt)
}

/**
 * Records readings taken at one time on a batch (#8), with one entry in its
 * timeline: "Density recorded" for one, "Readings recorded" for several. A
 * comment given with them follows what was measured, as an operation's does.
 */
export function recordReadings(
  batches: Batch[],
  batchId: string,
  readings: Array<{ definition: AnalysisDefinition; value: number }>,
  observedAt: string,
  comment?: string,
) {
  if (readings.length === 0) {
    throw new Error('Enter at least one reading.')
  }
  if (readings.some(({ value }) => !Number.isFinite(value))) {
    throw new Error('Enter a valid numeric result.')
  }
  const target = batches.find((batch) => batch.id === batchId)
  if (!target) {
    throw new Error('The selected batch no longer exists.')
  }
  if (target.inParts) {
    throw new Error(inPartsReason(target))
  }

  return batches.map((batch) => {
    if (batch.id !== batchId) return batch
    const read = readings.reduce((current, { definition, value }) => withReading(current, definition, value, observedAt), batch)
    return {
      ...read,
      updatedAt: new Date().toISOString(),
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'analysis' as const,
          title: readings.length === 1 ? `${readings[0].definition.name} recorded` : 'Readings recorded',
          detail: [...readings.map(({ definition, value }) => measuredText(definition, value)), comment?.trim()].filter(Boolean).join(' '),
          occurredAt: observedAt,
          actor: ACTOR,
        },
        ...batch.events,
      ],
    }
  })
}

/** A density as read, in its unit at the time; it's kept as SG (#6). */
const measuredText = (definition: AnalysisDefinition, value: number) =>
  `${definition.name} measured at ${
    definition.id === 'density' ? fixed(shownReading(definition, value), definition.decimals) : value
  } ${readingUnit(definition)}.`

/** A batch with one more reading in its history, and as its latest value when none was taken later. */
function withReading(batch: Batch, definition: AnalysisDefinition, value: number, observedAt: string): Batch {
  // The latest value is the reading taken last, so one entered late doesn't replace a newer one (#20).
  const newest = !(Date.parse(observedAt) < lastTakenAt(batch, definition.id))
  const existingSnapshot = batch.analyses.some(
    (analysis) => analysis.id === definition.id,
  )
  const nextAnalyses =
    definition.id === 'temperature'
      ? batch.analyses
      : existingSnapshot
        ? batch.analyses.map((analysis) =>
            analysis.id === definition.id
              ? {
                  ...analysis,
                  label: definition.name,
                  abbreviation: definition.abbreviation,
                  unit: definition.unit,
                  ...(newest ? { value, observedAt } : {}),
                }
              : analysis,
          )
        : [
            ...batch.analyses,
            {
              id: definition.id,
              label: definition.name,
              abbreviation: definition.abbreviation,
              unit: definition.unit,
              value,
              observedAt,
            },
          ]

  return {
    ...batch,
    analyses: nextAnalyses,
    observations: [
      {
        id: crypto.randomUUID(),
        metricId: definition.id,
        value,
        observedAt,
        actor: ACTOR,
      },
      ...batch.observations,
    ],
    currentTemperatureC:
      definition.id === 'temperature' && newest ? value : batch.currentTemperatureC,
  }
}

/** A tank wine goes into: it holds the batch, and is cleaned now if it wasn't clean. */
const filled = (vessel: Vessel, batchId: string, at: string): Vessel => ({
  ...vessel,
  batchId,
  cleanliness: 'clean',
  lastSanitizedAt: vessel.cleanliness === 'clean' ? vessel.lastSanitizedAt : at,
})

/**
 * Moves a batch into empty tanks. Into one tank, all of it: the batch moves,
 * and its tank empties and needs cleaning; a batch that isn't in a tank yet is
 * put in one. Wine left in more than one tank, counting what stays behind,
 * becomes parts of one wine.
 */
export function rackBatch(
  vessels: Vessel[],
  batches: Batch[],
  input: RackBatchInput,
) {
  const batch = activeBatch(batches, input.batchId)
  const source = batch.vesselId ? vessels.find((vessel) => vessel.id === batch.vesselId) : null
  if (source === undefined) {
    throw new Error('The source tank no longer exists.')
  }
  const planned: Array<Pick<DestinationInput, 'vesselId' | 'confirmClean'>> = input.destinations ?? [
    { vesselId: input.destinationVesselId, confirmClean: input.confirmClean },
  ]
  if (planned.length === 0) {
    throw new Error('Choose at least one destination tank.')
  }
  const tanks = planned.map((item, index) => {
    if (planned.findIndex((other) => other.vesselId === item.vesselId) !== index) {
      throw new Error('Each destination tank can be selected only once.')
    }
    const vessel = availableDestination(vessels, item.vesselId, item.confirmClean)
    if (vessel.id === source?.id) {
      throw new Error('Choose a different destination tank.')
    }
    return vessel
  })
  if (!Number.isFinite(input.lossVolumeL) || input.lossVolumeL < 0) {
    throw new Error('Loss must be zero or greater.')
  }
  const remainingVolume = batch.currentVolumeL - input.lossVolumeL
  if (remainingVolume <= 0) {
    throw new Error(`${source ? 'Racking' : 'The'} loss must leave a positive remaining volume.`)
  }
  // Without volumes, all of it goes into the one tank.
  const destinations = tanks.map((vessel, index) => {
    const volumeL = input.destinations ? input.destinations[index].volumeL : remainingVolume
    if (!Number.isFinite(volumeL) || volumeL <= 0) {
      throw new Error(`Enter a positive volume for ${vessel.name}.`)
    }
    if (volumeL > vessel.capacityL) {
      throw new Error(`${vessel.name} can hold only ${formatVolume(vessel.capacityL)}.`)
    }
    return { vessel, volumeL }
  })
  const moved = destinations.reduce((sum, item) => sum + item.volumeL, 0)
  const rest = Math.round((remainingVolume - moved) * 1000) / 1000
  if (rest < 0) {
    throw new Error(`That's ${formatVolume(moved)}, more than the ${formatVolume(remainingVolume)} there is to rack.`)
  }
  if (rest > 0 && !source) {
    throw new Error(`Put all ${formatVolume(remainingVolume)} in tanks.`)
  }
  if (destinations.length > 1 || rest > 0) {
    return rackIntoParts(vessels, batches, { batch, source, destinations, rest, input })
  }
  const destination = destinations[0].vessel
  const filtered = filteredOn(input.filtration)

  const updatedBatch: Batch = {
    ...batch,
    currentVolumeL: remainingVolume,
    lossVolumeL: batch.lossVolumeL + input.lossVolumeL,
    ...placeBatch(batch, destination.id, input.occurredAt),
    updatedAt: input.occurredAt,
    events: [
      {
        id: crypto.randomUUID(),
        kind: 'operation',
        title: source ? 'Batch racked' : 'Put in a tank',
        detail: `${source ? `${source.name} to ${destination.name}` : destination.name}; ${formatVolume(
          input.lossVolumeL,
        )} loss.${filtered.words}${input.comment ? ` ${input.comment}` : ''}`,
        occurredAt: input.occurredAt,
        actor: ACTOR,
        mentions: source ? [tankMention(source), tankMention(destination)] : [tankMention(destination)],
        ...filtered.fields,
      },
      ...batch.events,
    ],
  }

  return {
    batches: batches.map((item) =>
      item.id === batch.id ? updatedBatch : item,
    ),
    vessels: vessels.map((vessel) => {
      if (vessel.id === source?.id) {
        return {
          ...vessel,
          batchId: undefined,
          cleanliness: 'needs-cleaning' as const,
        }
      }
      if (vessel.id === destination.id) {
        return {
          ...vessel,
          batchId: batch.id,
          cleanliness: 'clean' as const,
          lastSanitizedAt:
            vessel.cleanliness === 'clean'
              ? vessel.lastSanitizedAt
              : input.occurredAt,
        }
      }
      return vessel
    }),
    parts: [] as Batch[],
  }
}

/**
 * Racks into several tanks, or into one with some left behind. A whole wine
 * becomes the heading for its parts: one in each tank it goes into, and one
 * for what stays in its own tank. A part's wine goes into new parts of its
 * wine; the part keeps what stays, or finishes when nothing does.
 */
function rackIntoParts(
  vessels: Vessel[],
  batches: Batch[],
  {
    batch,
    source,
    destinations,
    rest,
    input,
  }: {
    batch: Batch
    source: Vessel | null
    destinations: Array<{ vessel: Vessel; volumeL: number }>
    rest: number
    input: RackBatchInput
  },
) {
  const at = input.occurredAt
  const note = input.comment ? ` ${input.comment}` : ''
  const wine = batch.partOf ? batches.find((item) => item.id === batch.partOf) : batch
  if (!wine) {
    throw new Error(`The wine ${batch.number} is part of no longer exists.`)
  }
  // A whole wine keeps no tank, so what stays in its own is a part too.
  const stays = source && rest > 0 && !batch.partOf ? [{ vessel: source, volumeL: rest }] : []
  const holders = [...destinations, ...stays]
  const numbers = nextPartNumbers(wine, batches, holders.length)
  const parts = holders.map(
    ({ vessel, volumeL }, index): Batch => ({
      ...batch,
      id: crypto.randomUUID(),
      number: numbers[index],
      partOf: wine.id,
      initialVolumeL: volumeL,
      currentVolumeL: volumeL,
      lossVolumeL: 0,
      ...placeBatch(null, vessel.id, at),
      status: 'active',
      startedAt: at,
      updatedAt: at,
      analyses: batch.analyses.map((analysis) => ({ ...analysis })),
      observations: [],
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: 'Part created',
          detail: `${formatVolume(volumeL)} of ${wine.number} ${
            vessel.id === source?.id
              ? `stayed in ${vessel.name}`
              : source
                ? `racked from ${source.name}${batch.partOf ? ` (${batch.number})` : ''}`
                : `put in ${vessel.name}`
          }.${note}`,
          occurredAt: at,
          actor: ACTOR,
          mentions: [batchMention(wine), ...(batch.partOf ? [batchMention(batch)] : []), tankMention(source ?? vessel)],
        },
      ],
    }),
  )
  const went = [
    ...destinations.map(({ vessel }, index) => `${parts[index].number} in ${vessel.name}, ${formatVolume(parts[index].currentVolumeL)}`),
    ...(source && rest > 0
      ? [`${formatVolume(rest)} stays in ${source.name}${stays.length > 0 ? ` as ${parts[parts.length - 1].number}` : ''}`]
      : []),
  ].join('; ')
  const mentions = [
    ...parts.map(batchMention),
    ...destinations.map(({ vessel }) => tankMention(vessel)),
    ...(source ? [tankMention(source)] : []),
  ]
  const racked: TimelineEvent = {
    id: crypto.randomUUID(),
    kind: 'operation',
    title: source ? 'Racked into parts' : 'Put in tanks',
    detail: `${went}; ${formatVolume(input.lossVolumeL)} loss.${filteredOn(input.filtration).words}${note}`,
    occurredAt: at,
    actor: ACTOR,
    mentions,
    ...filteredOn(input.filtration).fields,
  }
  const after: Batch = batch.partOf
    ? {
        ...batch,
        currentVolumeL: rest,
        lossVolumeL: batch.lossVolumeL + input.lossVolumeL,
        ...(rest > 0 ? {} : { status: 'finished' as const, ...placeBatch(batch, null, at) }),
        updatedAt: at,
        events: [racked, ...batch.events],
      }
    : {
        ...batch,
        inParts: true,
        currentVolumeL: 0,
        lossVolumeL: batch.lossVolumeL + input.lossVolumeL,
        ...placeBatch(batch, null, at),
        updatedAt: at,
        events: [racked, ...batch.events],
      }
  const partIn = new Map(holders.map(({ vessel }, index) => [vessel.id, parts[index].id]))
  return {
    batches: [
      ...parts,
      ...batches.map((item) => {
        if (item.id === batch.id) return after
        // The wine's own history notes its new parts (see partsChanged).
        if (item.id === wine.id) {
          return noted(item, {
            kind: 'lineage',
            title: 'Racked into parts',
            detail: `${batch.number} into ${went}.`,
            occurredAt: at,
            mentions: [batchMention(batch), ...mentions],
          })
        }
        return item
      }),
    ],
    vessels: vessels.map((vessel) => {
      const partId = partIn.get(vessel.id)
      if (vessel.id === source?.id) {
        if (partId) return { ...vessel, batchId: partId }
        return rest > 0 ? vessel : { ...vessel, batchId: undefined, cleanliness: 'needs-cleaning' as const }
      }
      return partId ? filled(vessel, partId, at) : vessel
    }),
    parts,
  }
}

/** The batch with a new entry at the top of its history. */
function noted(batch: Batch, event: Omit<TimelineEvent, 'id' | 'actor'>): Batch {
  return {
    ...batch,
    updatedAt: event.occurredAt,
    events: [{ id: crypto.randomUUID(), actor: ACTOR, ...event }, ...batch.events],
  }
}

/**
 * Notes a change to a wine's parts on the wine itself, so two people
 * changing its parts at once can't both save, and settles it: with no parts
 * left the wine is finished. When `whole`, a part, holds the only wine left
 * after a blend brought it together, the wine is whole again in its tank.
 */
function partsChanged(
  vessels: Vessel[],
  batches: Batch[],
  wineId: string,
  change: Pick<TimelineEvent, 'title' | 'detail' | 'occurredAt'> & { mentions: EventMention[] },
  whole?: string,
): { vessels: Vessel[]; batches: Batch[] } {
  const wine = batches.find((batch) => batch.id === wineId)
  if (!wine?.inParts || wine.status !== 'active') return { vessels, batches }
  const at = change.occurredAt
  const left = batches.filter((batch) => batch.partOf === wineId && batch.status === 'active')
  const part = left.length === 1 && left[0].id === whole ? left[0] : null
  if (!part) {
    const settled = noted(
      left.length === 0 ? { ...wine, status: 'finished' } : wine,
      {
        kind: 'lineage',
        ...change,
        detail: left.length === 0 ? `${change.detail} That was its last part, so it's finished.` : change.detail,
      },
    )
    return { vessels, batches: batches.map((batch) => (batch.id === wineId ? settled : batch)) }
  }
  const tank = vessels.find((vessel) => vessel.id === part.vesselId)
  const where = tank ? ` in ${tank.name}` : ''
  const reunited = noted(
    {
      ...wine,
      inParts: undefined,
      currentVolumeL: part.currentVolumeL,
      analyses: part.analyses,
      currentTemperatureC: part.currentTemperatureC,
      ...placeBatch(wine, part.vesselId, at),
    },
    {
      kind: 'lineage',
      ...change,
      title: 'In one tank again',
      detail: `${change.detail} All of it is${where} now, so it's ${wine.number} again.`,
      mentions: [...change.mentions, ...(tank ? [tankMention(tank)] : [])],
    },
  )
  const retired = noted(
    { ...part, status: 'finished', currentVolumeL: 0, ...placeBatch(part, null, at) },
    {
      kind: 'lineage',
      title: `Back into ${wine.number}`,
      detail: `${formatVolume(part.currentVolumeL)}${where} is ${wine.number} again.`,
      occurredAt: at,
      mentions: [batchMention(wine), ...(tank ? [tankMention(tank)] : [])],
    },
  )
  return {
    vessels: vessels.map((vessel) => (vessel.id === part.vesselId ? { ...vessel, batchId: wine.id } : vessel)),
    batches: batches.map((batch) => (batch.id === wine.id ? reunited : batch.id === part.id ? retired : batch)),
  }
}

export function splitBatch(
  vessels: Vessel[],
  batches: Batch[],
  lineage: BatchLineage[],
  input: SplitBatchInput,
) {
  const sourceBatch = activeBatch(batches, input.batchId)
  if (input.destinations.length === 0) {
    throw new Error('Choose at least one destination tank.')
  }
  const destinationIds = new Set<string>()
  const batchNumbers = new Set<string>()
  let allocatedVolume = 0

  const destinations = input.destinations.map((item) => {
    if (destinationIds.has(item.vesselId)) {
      throw new Error('Each destination tank can be selected only once.')
    }
    destinationIds.add(item.vesselId)
    const vessel = availableDestination(
      vessels,
      item.vesselId,
      item.confirmClean,
    )
    if (!Number.isFinite(item.volumeL) || item.volumeL <= 0) {
      throw new Error(`Enter a positive volume for ${vessel.name}.`)
    }
    if (item.volumeL > vessel.capacityL) {
      throw new Error(
        `${vessel.name} can hold only ${formatVolume(vessel.capacityL)}.`,
      )
    }
    const number = item.batchNumber.trim()
    ensureBatchNumberAvailable(batches, number)
    const normalizedNumber = number.toLocaleLowerCase()
    if (batchNumbers.has(normalizedNumber)) {
      throw new Error('Child batch numbers must be unique.')
    }
    batchNumbers.add(normalizedNumber)
    allocatedVolume += item.volumeL
    return { ...item, batchNumber: number, vessel }
  })

  const loss = input.lossVolumeL ?? 0
  if (!Number.isFinite(loss) || loss < 0) {
    throw new Error('Loss must be zero or greater.')
  }
  if (allocatedVolume + loss > sourceBatch.currentVolumeL) {
    throw new Error(
      loss > 0 ? 'The split and its loss exceed the source batch volume.' : 'Allocated split volume exceeds the source batch volume.',
    )
  }

  const remainder = Math.round((sourceBatch.currentVolumeL - allocatedVolume - loss) * 1000) / 1000
  const filtered = filteredOn(input.filtration)
  // A batch that isn't in a tank has none to empty.
  const sourceVessel = vessels.find(
    (vessel) => vessel.id === sourceBatch.vesselId,
  )
  const childBatches = destinations.map((destination) => {
    const childId = crypto.randomUUID()
    const child: Batch = {
      ...sourceBatch,
      id: childId,
      // A wine of its own, even when split from a part of another.
      partOf: undefined,
      number: destination.batchNumber,
      designation:
        destination.designation?.trim() ||
        `Split from ${sourceBatch.number}`,
      initialVolumeL: destination.volumeL,
      currentVolumeL: destination.volumeL,
      lossVolumeL: 0,
      ...placeBatch(null, destination.vessel.id, input.occurredAt),
      status: 'active',
      startedAt: input.occurredAt,
      updatedAt: input.occurredAt,
      analyses: sourceBatch.analyses.map((analysis) => ({ ...analysis })),
      observations: [],
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: 'Created by batch split',
          detail: `${formatVolume(destination.volumeL)} split from ${
            sourceBatch.number
          }.${filtered.words}${input.comment ? ` ${input.comment}` : ''}`,
          occurredAt: input.occurredAt,
          actor: ACTOR,
          mentions: [batchMention(sourceBatch)],
          ...filtered.fields,
        },
      ],
    }
    return child
  })

  const sourceUpdate: Batch = {
    ...sourceBatch,
    currentVolumeL: remainder,
    lossVolumeL: sourceBatch.lossVolumeL + loss,
    ...placeBatch(sourceBatch, remainder > 0 ? sourceBatch.vesselId : null, input.occurredAt),
    status: remainder > 0 ? 'active' : 'finished',
    updatedAt: input.occurredAt,
    events: [
      {
        id: crypto.randomUUID(),
        kind: 'lineage',
        title: 'Batch split',
        detail: `${formatVolume(allocatedVolume)} split into ${childBatches
          .map((batch) => batch.number)
          .join(', ')}; ${formatVolume(remainder)} remains${loss > 0 ? `; ${formatVolume(loss)} loss` : ''}.${filtered.words}${
          input.comment ? ` ${input.comment}` : ''
        }`,
        occurredAt: input.occurredAt,
        actor: ACTOR,
        mentions: childBatches.map(batchMention),
        ...filtered.fields,
      },
      ...sourceBatch.events,
    ],
  }

  const split = {
    batches: [
      ...childBatches,
      ...batches.map((batch) =>
        batch.id === sourceBatch.id ? sourceUpdate : batch,
      ),
    ],
    vessels: vessels.map((vessel) => {
      const destinationIndex = destinations.findIndex(
        (destination) => destination.vessel.id === vessel.id,
      )
      if (destinationIndex >= 0) {
        return {
          ...vessel,
          batchId: childBatches[destinationIndex].id,
          cleanliness: 'clean' as const,
          lastSanitizedAt:
            vessel.cleanliness === 'clean'
              ? vessel.lastSanitizedAt
              : input.occurredAt,
        }
      }
      if (vessel.id === sourceVessel?.id && remainder === 0) {
        return {
          ...vessel,
          batchId: undefined,
          cleanliness: 'needs-cleaning' as const,
        }
      }
      return vessel
    }),
  }
  // A part the split empties is no longer one of its wine's parts.
  const settled =
    sourceBatch.partOf && remainder === 0
      ? partsChanged(split.vessels, split.batches, sourceBatch.partOf, {
          title: 'Part finished',
          detail: `${sourceBatch.number} was split into ${childBatches.map((batch) => batch.number).join(', ')}.`,
          occurredAt: input.occurredAt,
          mentions: [batchMention(sourceBatch), ...childBatches.map(batchMention)],
        })
      : split

  return {
    childBatchIds: childBatches.map((batch) => batch.id),
    batches: settled.batches,
    lineage: [
      ...childBatches.map((child, index) => ({
        id: crypto.randomUUID(),
        kind: 'split' as const,
        sourceBatchId: sourceBatch.id,
        targetBatchId: child.id,
        volumeL: destinations[index].volumeL,
        occurredAt: input.occurredAt,
      })),
      ...lineage,
    ],
    vessels: settled.vessels,
  }
}

/** A batch giving wine to a blend, checked, with the wine it gives. */
type BlendSource = { batchId: string; volumeL: number; batch: Batch }

/** The batches a blend takes wine from, checked: each once, active, and with the wine it gives. */
function blendSources(
  batches: Batch[],
  contributions: BlendContributionInput[],
  occupant: Batch | null,
  receiving: boolean,
): BlendSource[] {
  const seenSources = new Set<string>()
  return contributions.map((contribution) => {
    if (seenSources.has(contribution.batchId)) {
      throw new Error('Each source batch can be selected only once.')
    }
    seenSources.add(contribution.batchId)
    const batch = activeBatch(batches, contribution.batchId)
    if (batch.id === occupant?.id) {
      throw new Error(
        receiving
          ? 'The destination batch cannot also be a source.'
          : `${batch.number} joins the new batch in full.`,
      )
    }
    if (!Number.isFinite(contribution.volumeL) || contribution.volumeL <= 0) {
      throw new Error(`Enter a positive contribution for ${batch.number}.`)
    }
    if (contribution.volumeL > batch.currentVolumeL) {
      throw new Error(
        `${batch.number} has only ${formatVolume(batch.currentVolumeL)} available.`,
      )
    }
    return { ...contribution, batch }
  })
}

/** What a blend takes in, and what's left of it after its loss, such as to a filter. */
function blendVolumes(sources: BlendSource[], lossVolumeL: number) {
  if (!Number.isFinite(lossVolumeL) || lossVolumeL < 0) {
    throw new Error('Loss must be zero or greater.')
  }
  const total = sources.reduce((sum, source) => sum + source.volumeL, 0)
  const out = lossVolumeL > 0 ? Math.round((total - lossVolumeL) * 1000) / 1000 : total
  if (out <= 0) {
    throw new Error('The loss must leave some of the blend.')
  }
  return { total, out }
}

/** A blend's sources in words, with its loss, whether it was filtered, and its comment. */
const blendDetail = (sources: BlendSource[], lossVolumeL: number, comment: string, filtration?: Filtration) =>
  `${sources.map((source) => `${formatVolume(source.volumeL)} from ${source.batch.number}`).join('; ')}${
    lossVolumeL > 0 ? `; ${formatVolume(lossVolumeL)} lost` : ''
  }.${filteredOn(filtration).words}${comment ? ` ${comment}` : ''}`

/** How a transfer's entry says the wine was filtered on the way (#16), keeping the winery's filtration fields. */
function filteredOn(filtration: Filtration | undefined): { words: string; fields: Pick<TimelineEvent, 'fields'> } {
  return {
    words: filtration ? ' Filtered.' : '',
    fields: filtration && Object.keys(filtration.fields).length > 0 ? { fields: filtration.fields } : {},
  }
}

/**
 * The record of a wine a blend makes: the category and variety its sources
 * share, or Blend where they differ, unless given; parts of one wine keep
 * its designation. Its results start empty.
 */
function blendedWine(
  sources: BlendSource[],
  identity: BlendBatchesInput['newBatch'],
  total: number,
  sameWine: boolean,
): Batch {
  const primary = sources[0].batch
  const categories = new Set(sources.map((source) => source.batch.category))
  const varieties = new Set(sources.map((source) => source.batch.variety))
  // Known only when every part's is.
  const weightedSugar = sources.every((source) => source.batch.startingSugarBrix !== null)
    ? sources.reduce((sum, source) => sum + (source.batch.startingSugarBrix ?? 0) * source.volumeL, 0) / total
    : null
  return {
    ...primary,
    category: identity?.category ?? (categories.size === 1 ? primary.category : 'Blend'),
    variety: identity?.variety ?? (varieties.size === 1 ? primary.variety : 'Blend'),
    designation:
      identity?.designation ??
      (sameWine ? primary.designation : `Blend of ${sources.map((source) => source.batch.number).join(', ')}`),
    productionYear: identity?.productionYear ?? primary.productionYear,
    qualityGrade: identity?.qualityGrade ?? primary.qualityGrade,
    startingSugarBrix: weightedSugar === null ? null : Number(weightedSugar.toFixed(2)),
    // Results belong to the batch they were measured on.
    analyses: primary.analyses.map((analysis) => ({ ...analysis, value: null, observedAt: null })),
    observations: [],
  }
}

/** A source after giving wine to a blend: what's left stays in its tank, and with nothing left it's finished. */
function gaveTo(source: BlendSource, target: Pick<Batch, 'id' | 'number'>, at: string, comment: string): Batch {
  const remaining = source.batch.currentVolumeL - source.volumeL
  return {
    ...source.batch,
    currentVolumeL: remaining,
    ...placeBatch(source.batch, remaining > 0 ? source.batch.vesselId : null, at),
    status: remaining > 0 ? 'active' : 'finished',
    updatedAt: at,
    events: [
      {
        id: crypto.randomUUID(),
        kind: 'lineage',
        title: 'Wine contributed to blend',
        detail: `${formatVolume(source.volumeL)} moved to ${target.number}.${comment ? ` ${comment}` : ''}`,
        occurredAt: at,
        actor: ACTOR,
        mentions: [batchMention(target)],
      },
      ...source.batch.events,
    ],
  }
}

/**
 * Notes a blend on each wine whose parts it emptied or added to (`made`, when
 * `into` is new), and settles it (see partsChanged). A wine whose only part
 * left is `whole`, the blend's own part of it, is whole again there. `written`,
 * a wine whose own record the blend already wrote, is left out.
 */
function settleBlend(
  state: { vessels: Vessel[]; batches: Batch[] },
  sources: BlendSource[],
  into: Batch[],
  at: string,
  { made = false, whole, written }: { made?: boolean; whole?: string; written?: string } = {},
) {
  const wines = new Map<string, Batch[]>()
  sources.forEach(({ batch, volumeL }) => {
    if (batch.partOf && batch.partOf !== written && volumeL === batch.currentVolumeL) {
      wines.set(batch.partOf, [...(wines.get(batch.partOf) ?? []), batch])
    }
  })
  // A wine given a new part changes too, even when none of its parts were emptied.
  if (made) {
    into.forEach((batch) => {
      if (batch.partOf && batch.partOf !== written && !wines.has(batch.partOf)) wines.set(batch.partOf, [])
    })
  }
  let settled = state
  wines.forEach((emptied, wineId) => {
    const together = into.some((batch) => batch.partOf === wineId)
    const names = into.map((batch) => batch.number).join(', ')
    settled = partsChanged(
      settled.vessels,
      settled.batches,
      wineId,
      {
        title: together ? 'Parts combined' : 'Part finished',
        detail:
          emptied.length > 0
            ? `${emptied.map((part) => part.number).join(', ')} went into ${names}.`
            : `${names} made from ${sources.map((source) => source.batch.number).join(', ')}.`,
        occurredAt: at,
        mentions: [...emptied.map(batchMention), ...into.map(batchMention), ...sources.map((source) => batchMention(source.batch))],
      },
      together ? whole : undefined,
    )
  })
  return settled
}

/**
 * Blends batches into a tank: into an empty one as a new batch, or into one
 * holding a batch, which receives them. Parts of one wine put together stay
 * that wine: the wine itself when all of it comes together, or else a new
 * part of it. With several `targets`, see blendIntoParts.
 */
export function blendBatches(
  vessels: Vessel[],
  batches: Batch[],
  lineage: BatchLineage[],
  input: BlendBatchesInput,
) {
  if (input.contributions.length === 0) {
    throw new Error('Choose at least one source batch.')
  }
  if (input.targets && input.targets.length > 1) {
    return blendIntoParts(vessels, batches, lineage, input, input.targets)
  }
  const destinationVesselId =
    input.destinationVesselId ?? input.targetVesselId ?? ''
  const destination = vessels.find(
    (vessel) => vessel.id === destinationVesselId,
  )
  if (!destination) {
    throw new Error('The selected destination tank no longer exists.')
  }
  refuseArchived(destination)
  const occupant = destination.batchId
    ? activeBatch(batches, destination.batchId)
    : null
  // Combining as new, the tank's batch joins the blend in full and a new batch takes the tank.
  const targetBatch = input.combineAsNew ? null : occupant
  if (input.targetBatchId && targetBatch?.id !== input.targetBatchId) {
    throw new Error('The selected target batch no longer matches its tank.')
  }
  const confirmClean =
    input.confirmClean ?? input.confirmTargetClean ?? false
  if (!occupant && destination.cleanliness !== 'clean' && !confirmClean) {
    throw new Error(fillCheckMissing(destination))
  }

  const listed = blendSources(batches, input.contributions, occupant, Boolean(targetBatch))
  const contributions =
    occupant && !targetBatch
      ? [{ batchId: occupant.id, volumeL: occupant.currentVolumeL, batch: occupant }, ...listed]
      : listed
  const loss = input.lossVolumeL ?? 0
  const { total: totalVolume, out } = blendVolumes(contributions, loss)
  const finalVolume = (targetBatch?.currentVolumeL ?? 0) + out
  if (finalVolume > destination.capacityL) {
    throw new Error(
      `${destination.name} can hold only ${formatVolume(destination.capacityL)}.`,
    )
  }

  const at = input.occurredAt
  const contributed = blendDetail(contributions, loss, input.comment, input.filtration)
  const filtered = filteredOn(input.filtration).fields
  const contributedMentions = contributions.map((contribution) => batchMention(contribution.batch))
  const [onlyWine, ...otherWines] = new Set(contributions.map((contribution) => contribution.batch.partOf))
  const wine = onlyWine && otherWines.length === 0 ? batches.find((batch) => batch.id === onlyWine) : undefined
  const reunites =
    !targetBatch &&
    wine !== undefined &&
    batches
      .filter((batch) => batch.partOf === wine.id && batch.status === 'active')
      .every((part) =>
        contributions.some(
          (contribution) => contribution.batch.id === part.id && contribution.volumeL === part.currentVolumeL,
        ),
      )

  let targetId: string
  let nextTarget: Batch
  if (targetBatch) {
    targetId = targetBatch.id
    nextTarget = {
      ...targetBatch,
      currentVolumeL: finalVolume,
      lossVolumeL: targetBatch.lossVolumeL + loss,
      updatedAt: at,
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: 'Blend received',
          detail: contributed,
          occurredAt: at,
          actor: ACTOR,
          mentions: contributedMentions,
          ...filtered,
        },
        ...targetBatch.events,
      ],
    }
  } else if (wine && reunites) {
    targetId = wine.id
    nextTarget = {
      ...wine,
      inParts: undefined,
      currentVolumeL: out,
      lossVolumeL: wine.lossVolumeL + loss,
      ...placeBatch(wine, destination.id, at),
      updatedAt: at,
      // Results belong to the batch they were measured on.
      analyses: wine.analyses.map((analysis) => ({ ...analysis, value: null, observedAt: null })),
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: 'In one tank again',
          detail: contributed,
          occurredAt: at,
          actor: ACTOR,
          mentions: contributedMentions,
          ...filtered,
        },
        ...wine.events,
      ],
    }
  } else {
    // A wine's own parts keep its identity; a new wine takes the one given.
    const number = wine
      ? nextPartNumbers(wine, batches, 1)[0]
      : (input.newBatch?.batchNumber.trim() ?? input.newBatchNumber?.trim() ?? '')
    ensureBatchNumberAvailable(batches, number)
    targetId = crypto.randomUUID()
    nextTarget = {
      ...blendedWine(contributions, wine ? undefined : input.newBatch, totalVolume, Boolean(wine)),
      id: targetId,
      partOf: wine?.id,
      number,
      initialVolumeL: out,
      currentVolumeL: out,
      lossVolumeL: loss,
      ...placeBatch(null, destination.id, at),
      status: 'active',
      startedAt: at,
      updatedAt: at,
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: wine ? 'Parts combined' : 'Blend created',
          detail: contributed,
          occurredAt: at,
          actor: ACTOR,
          mentions: contributedMentions,
          ...filtered,
        },
      ],
    }
  }

  const updatedBatches = batches
    .filter((batch) => batch.id !== targetId)
    .map((batch) => {
      const source = contributions.find((contribution) => contribution.batch.id === batch.id)
      return source ? gaveTo(source, nextTarget, at, input.comment) : batch
    })

  const settled = settleBlend(
    {
      batches: [nextTarget, ...updatedBatches],
      vessels: vessels.map((vessel) => {
        if (vessel.id === destination.id) {
          return {
            ...vessel,
            batchId: targetId,
            cleanliness: 'clean' as const,
            lastSanitizedAt:
              vessel.cleanliness === 'clean'
                ? vessel.lastSanitizedAt
                : at,
          }
        }
        const source = contributions.find(
          (contribution) => contribution.batch.vesselId === vessel.id,
        )
        if (
          source &&
          source.volumeL === source.batch.currentVolumeL
        ) {
          return {
            ...vessel,
            batchId: undefined,
            cleanliness: 'needs-cleaning' as const,
          }
        }
        return vessel
      }),
    },
    contributions,
    [nextTarget],
    at,
    { made: !targetBatch && !reunites, whole: targetId, written: reunites ? targetId : undefined },
  )

  return {
    targetBatchId: targetId,
    batches: settled.batches,
    lineage: [
      ...contributions.map((contribution) => ({
        id: crypto.randomUUID(),
        kind: 'blend' as const,
        sourceBatchId: contribution.batch.id,
        targetBatchId: targetId,
        volumeL: contribution.volumeL,
        occurredAt: at,
      })),
      ...lineage,
    ],
    vessels: settled.vessels,
  }
}

/**
 * Blends batches into several empty tanks at once, the same mix in each: the
 * blend is a new wine in several tanks, a part in each. When all of it comes
 * from parts of one wine, each tank gets a new part of that wine instead.
 */
function blendIntoParts(
  vessels: Vessel[],
  batches: Batch[],
  lineage: BatchLineage[],
  input: BlendBatchesInput,
  targetsInput: DestinationInput[],
) {
  const at = input.occurredAt
  const sources = blendSources(batches, input.contributions, null, false)
  const loss = input.lossVolumeL ?? 0
  const { total, out } = blendVolumes(sources, loss)
  const targets = targetsInput.map((item, index) => {
    if (targetsInput.findIndex((other) => other.vesselId === item.vesselId) !== index) {
      throw new Error('Each destination tank can be selected only once.')
    }
    const vessel = availableDestination(vessels, item.vesselId, item.confirmClean)
    if (!Number.isFinite(item.volumeL) || item.volumeL <= 0) {
      throw new Error(`Enter a positive volume for ${vessel.name}.`)
    }
    if (item.volumeL > vessel.capacityL) {
      throw new Error(`${vessel.name} can hold only ${formatVolume(vessel.capacityL)}.`)
    }
    return { vessel, volumeL: item.volumeL }
  })
  const into = targets.reduce((sum, target) => sum + target.volumeL, 0)
  if (Math.abs(into - out) > 0.001) {
    throw new Error(`The tanks take ${formatVolume(into)}, but the blend makes ${formatVolume(out)}.`)
  }
  const [onlyWine, ...otherWines] = new Set(sources.map((source) => source.batch.partOf))
  const same = onlyWine && otherWines.length === 0 ? batches.find((batch) => batch.id === onlyWine) : undefined
  const number = same?.number ?? input.newBatch?.batchNumber.trim() ?? input.newBatchNumber?.trim() ?? ''
  if (!same) ensureBatchNumberAvailable(batches, number)
  const wineId = same?.id ?? crypto.randomUUID()
  const numbers = nextPartNumbers({ id: wineId, number }, batches, targets.length)
  const spread = targets
    .map(({ vessel, volumeL }, index) => `${numbers[index]} in ${vessel.name}, ${formatVolume(volumeL)}`)
    .join('; ')
  const sourceMentions = sources.map((source) => batchMention(source.batch))
  // A new wine has no tank of its own: its wine is in its parts.
  const wine: Batch = same ?? {
    ...blendedWine(sources, input.newBatch, total, false),
    id: wineId,
    number,
    partOf: undefined,
    inParts: true,
    initialVolumeL: out,
    currentVolumeL: 0,
    lossVolumeL: loss,
    vesselId: null,
    vesselSince: undefined,
    locations: [],
    status: 'active',
    startedAt: at,
    updatedAt: at,
    events: [
      {
        id: crypto.randomUUID(),
        kind: 'lineage',
        title: 'Blend created',
        detail: `${blendDetail(sources, loss, '', input.filtration)} Into ${spread}.${input.comment ? ` ${input.comment}` : ''}`,
        occurredAt: at,
        actor: ACTOR,
        mentions: sourceMentions,
        ...filteredOn(input.filtration).fields,
      },
    ],
  }
  const parts = targets.map(
    ({ vessel, volumeL }, index): Batch => ({
      ...wine,
      id: crypto.randomUUID(),
      number: numbers[index],
      partOf: wine.id,
      inParts: undefined,
      initialVolumeL: volumeL,
      currentVolumeL: volumeL,
      lossVolumeL: 0,
      ...placeBatch(null, vessel.id, at),
      status: 'active',
      startedAt: at,
      updatedAt: at,
      analyses: wine.analyses.map((analysis) => ({ ...analysis, value: null, observedAt: null })),
      observations: [],
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: 'Part created',
          detail: `${formatVolume(volumeL)} of ${wine.number}, blended from ${sources
            .map((source) => source.batch.number)
            .join(', ')}.${input.comment ? ` ${input.comment}` : ''}`,
          occurredAt: at,
          actor: ACTOR,
          mentions: [batchMention(wine), ...sourceMentions],
          ...filteredOn(input.filtration).fields,
        },
      ],
    }),
  )
  const partIn = new Map(targets.map(({ vessel }, index) => [vessel.id, parts[index].id]))
  const emptiedTanks = new Set(
    sources.filter((source) => source.volumeL === source.batch.currentVolumeL).map((source) => source.batch.vesselId),
  )
  const settled = settleBlend(
    {
      batches: [
        ...(same ? [] : [wine]),
        ...parts,
        ...batches.map((batch) => {
          const source = sources.find((item) => item.batch.id === batch.id)
          return source ? gaveTo(source, wine, at, input.comment) : batch
        }),
      ],
      vessels: vessels.map((vessel) => {
        const partId = partIn.get(vessel.id)
        if (partId) return filled(vessel, partId, at)
        return emptiedTanks.has(vessel.id) ? { ...vessel, batchId: undefined, cleanliness: 'needs-cleaning' as const } : vessel
      }),
    },
    sources,
    parts,
    at,
    { made: true, written: same ? undefined : wine.id },
  )
  return {
    targetBatchId: wine.id,
    batches: settled.batches,
    // A new wine's sources are its lineage; parts of one wine are still that wine.
    lineage: [
      ...(same
        ? []
        : sources.map((source) => ({
            id: crypto.randomUUID(),
            kind: 'blend' as const,
            sourceBatchId: source.batch.id,
            targetBatchId: wine.id,
            volumeL: source.volumeL,
            occurredAt: at,
          }))),
      ...lineage,
    ],
    vessels: settled.vessels,
  }
}

export function changeBatchVolume(
  vessels: Vessel[],
  batches: Batch[],
  input: VolumeChangeInput,
) {
  const batch = activeBatch(batches, input.batchId)
  const vessel = vessels.find((item) => item.id === batch.vesselId)
  if (!Number.isFinite(input.newVolumeL) || input.newVolumeL <= 0) {
    throw new Error('Volume must be greater than zero.')
  }
  if (vessel && input.newVolumeL > vessel.capacityL) {
    throw new Error(
      `Volume cannot exceed ${formatVolume(vessel.capacityL)}.`,
    )
  }
  if (input.newVolumeL === batch.currentVolumeL) {
    throw new Error('Enter a volume different from the current amount.')
  }
  const reduction = Math.max(0, batch.currentVolumeL - input.newVolumeL)
  // Operational losses count toward recorded loss; corrections and transfers don't.
  const recordReductionAsLoss =
    input.recordReductionAsLoss ??
    (input.reason === 'Processing loss' || input.reason === 'Evaporation' || input.reason === 'Spillage')
  return batches.map((item) =>
    item.id === batch.id
      ? {
          ...item,
          currentVolumeL: input.newVolumeL,
          lossVolumeL:
            item.lossVolumeL +
            (recordReductionAsLoss ? reduction : 0),
          updatedAt: input.occurredAt,
          events: [
            {
              id: crypto.randomUUID(),
              kind: 'operation' as const,
              title: 'Volume adjusted',
              detail: `${formatVolume(batch.currentVolumeL)} to ${formatVolume(
                input.newVolumeL,
              )}${input.reason ? ` · ${input.reason}` : ''}.${
                input.comment ? ` ${input.comment}` : ''
              }`,
              occurredAt: input.occurredAt,
              actor: ACTOR,
            },
            ...item.events,
          ],
        }
      : item,
  )
}

/** Keeps only what each kind of output records. */
const cleanOutput = (output: PackagedOutput): PackagedOutput => {
  if (isContainer(output.kind)) return { kind: output.kind, sizeL: Number(output.sizeL), count: Number(output.count) }
  const description = output.kind === 'other' ? output.description?.trim() : undefined
  return { kind: output.kind, volumeL: Number(output.volumeL), ...(description ? { description } : {}) }
}

/**
 * Finishes a batch, all at once: its wine goes into bottles, kegs, bag-in-box,
 * bulk, or other, with a bottling lot if there is one, and the rest is lost.
 * To keep part of a batch, split it first.
 */
export function finishBatch(
  vessels: Vessel[],
  batches: Batch[],
  batchId: string,
  occurredAt: string,
  comment: string,
  packaging: { outputs: PackagedOutput[]; lot?: string } = { outputs: [] },
) {
  const batch = activeBatch(batches, batchId)
  const vesselId = batch.vesselId
  const outputs = packaging.outputs.map(cleanOutput)
  for (const output of outputs) {
    const problem = outputProblem(output)
    if (problem) throw new Error(problem)
  }
  const packaged = packagedVolume(outputs)
  if (packaged > batch.currentVolumeL + 0.001) {
    throw new Error(`That's ${formatVolume(packaged)}, more than the ${formatVolume(batch.currentVolumeL)} in the batch.`)
  }
  const lossL = Math.round((batch.currentVolumeL - packaged) * 1000) / 1000
  const lot = packaging.lot?.trim()
  const went =
    outputs.length === 0
      ? ', none of it packaged'
      : `: ${outputs.map(describeOutput).join(', ')}${lossL > 0 ? `; ${formatVolume(lossL)} lost` : ''}`
  const finished = {
    batches: batches.map((item) =>
      item.id === batch.id
        ? {
            ...item,
            ...placeBatch(item, null, occurredAt),
            status: 'finished' as const,
            updatedAt: occurredAt,
            finish: { at: occurredAt, vesselId, outputs, ...(lot ? { lot } : {}), lossL },
            events: [
              {
                id: crypto.randomUUID(),
                kind: 'operation' as const,
                title: 'Batch finished',
                detail: `Batch closed with ${formatVolume(item.currentVolumeL)}${went}.${lot ? ` Bottling lot ${lot}.` : ''}${
                  comment ? ` ${comment}` : ''
                }`,
                occurredAt,
                actor: ACTOR,
              },
              ...item.events,
            ],
          }
        : item,
    ),
    vessels: vessels.map((vessel) =>
      vessel.id === vesselId
        ? {
            ...vessel,
            batchId: undefined,
            cleanliness: 'needs-cleaning' as const,
          }
        : vessel,
    ),
  }
  if (!batch.partOf) return finished
  const tank = vessels.find((vessel) => vessel.id === vesselId)
  return partsChanged(finished.vessels, finished.batches, batch.partOf, {
    title: 'Part finished',
    detail: `${batch.number}${tank ? ` in ${tank.name}` : ''} is finished.`,
    occurredAt,
    mentions: [batchMention(batch), ...(tank ? [tankMention(tank)] : [])],
  })
}

export function applyTreatment(
  batches: Batch[],
  lots: InventoryLot[],
  products: TreatmentProduct[],
  applications: TreatmentApplication[],
  movements: InventoryMovement[],
  input: TreatmentApplicationInput,
) {
  const batch = activeBatch(batches, input.batchId)
  const lot = lots.find((item) => item.id === input.lotId)
  if (!lot) {
    throw new Error('The selected inventory lot no longer exists.')
  }
  const product = products.find((item) => item.id === lot.productId)
  if (!product) {
    throw new Error('The product definition for this lot is missing.')
  }
  if (input.productId && input.productId !== product.id) {
    throw new Error('The selected product does not match this inventory lot.')
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('Treatment quantity must be greater than zero.')
  }
  if (!Number.isFinite(input.dosage) || input.dosage <= 0) {
    throw new Error('Treatment dosage must be greater than zero.')
  }
  if (input.quantity > lot.currentQuantity) {
    throw new Error(
      `Only ${formatNumber(lot.currentQuantity)} ${lot.unit} remains in this lot.`,
    )
  }
  const dosageUnit = input.dosageUnit ?? product.dosageUnit
  if (!dosageUnitsFor({ ...product, inventoryUnit: lot.unit }).includes(dosageUnit)) {
    throw new Error(`${product.name} can't be dosed in ${dosageUnit}.`)
  }
  const ingredient = measuresIngredient(product) ? product.ingredient?.trim() : undefined

  const application: TreatmentApplication = {
    id: crypto.randomUUID(),
    batchId: batch.id,
    lotId: lot.id,
    dosage: input.dosage,
    dosageUnit,
    ...(ingredient ? { ingredient } : {}),
    quantity: input.quantity,
    unit: lot.unit,
    appliedAt: input.appliedAt,
    actor: ACTOR,
    comment: input.comment,
  }

  return {
    applications: [application, ...applications],
    movements: [
      {
        id: crypto.randomUUID(),
        lotId: lot.id,
        kind: 'application' as const,
        quantity: -input.quantity,
        occurredAt: input.appliedAt,
        actor: ACTOR,
        batchId: batch.id,
        comment: input.comment,
      },
      ...movements,
    ],
    lots: lots.map((item) =>
      item.id === lot.id
        ? {
            ...item,
            currentQuantity: Number(
              (item.currentQuantity - input.quantity).toFixed(4),
            ),
          }
        : item,
    ),
    batches: batches.map((item) =>
      item.id === batch.id
        ? {
            ...item,
            updatedAt: input.appliedAt,
            events: [
              {
                id: crypto.randomUUID(),
                kind: 'treatment' as const,
                title: `${lot.product} added`,
                detail: `${formatNumber(input.quantity)} ${lot.unit} from lot ${lotName(lot)} at ${doseText(
                  input.dosage,
                  dosageUnit,
                  ingredient,
                )}.${input.comment ? ` ${input.comment}` : ''}`,
                occurredAt: input.appliedAt,
                actor: ACTOR,
                mentions: [{ kind: 'lot' as const, id: lot.id, label: lotName(lot) }],
              },
              ...item.events,
            ],
          }
        : item,
    ),
  }
}
