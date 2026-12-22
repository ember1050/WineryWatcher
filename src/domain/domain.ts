import type {
  AnalysisDefinition,
  Batch,
  BatchLineage,
  BatchLocation,
  BlendBatchesInput,
  CellarLayoutPosition,
  FieldValue,
  InventoryLot,
  InventoryMovement,
  MetricId,
  PackagedOutput,
  RackBatchInput,
  SanitationRecord,
  SplitBatchInput,
  StartBatchInput,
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
  'Treatment',
  'Racking',
  'Splitting',
  'Volume change',
]

export function workOrderStatusLabel(status: WorkOrderStatus) {
  return orderStatusLabels[status]
}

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

/** The work-order type for each kind of planned operation. */
export const plannedOrderTypes: Record<PlannedOperation['kind'], WorkOrderType> = {
  rack: 'Racking',
  split: 'Splitting',
  blend: 'Blending',
  volume: 'Volume change',
  treatment: 'Treatment',
}

/** Whether finalizing the order runs an operation: a planned one, or recording an analysis on its batch. */
export const finalizesOperation = (order: WorkOrder) =>
  Boolean(order.operation) || (order.type === 'Analysis' && Boolean(order.batchId))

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
    | 'assignee'
    | 'assigneeUserId'
    | 'scheduledAt'
    | 'estimatedMinutes'
    | 'workedMinutes'
    | 'comment'
    | 'links'
  >
>

/** Changes an order's details and records what changed. */
export function editWorkOrder(order: WorkOrder, changes: WorkOrderEdit, at: string): WorkOrder {
  const next: WorkOrder = { ...order, ...changes }
  next.name = next.name.trim()
  next.target = next.target.trim()
  next.assignee = next.assignee.trim()
  next.comment = next.comment?.trim() || undefined
  if (!next.links?.length) next.links = undefined
  if (!next.name) throw new Error('Enter a work-order name.')
  if (!next.target) throw new Error('Enter a target.')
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
        comment: `Changed ${changed.map((key) => labels[key]).join(', ')}`,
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

/** An active batch that isn't in a tank yet, such as fruit waiting to be crushed. */
export const isWaiting = (batch: Pick<Batch, 'status' | 'vesselId'>) => batch.status === 'active' && !batch.vesselId

function activeBatch(batches: Batch[], batchId: string) {
  const batch = batches.find((item) => item.id === batchId)
  if (!batch) {
    throw new Error('The selected batch no longer exists.')
  }
  if (batch.status !== 'active') {
    throw new Error('This operation requires an active batch.')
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
 * timeline: "Density recorded" for one, "Readings recorded" for several. The
 * entry keeps the values of the winery's reading fields given with them.
 */
export function recordReadings(
  batches: Batch[],
  batchId: string,
  readings: Array<{ definition: AnalysisDefinition; value: number }>,
  observedAt: string,
  fields?: Record<string, FieldValue>,
) {
  if (readings.length === 0) {
    throw new Error('Enter at least one reading.')
  }
  if (readings.some(({ value }) => !Number.isFinite(value))) {
    throw new Error('Enter a valid numeric result.')
  }
  if (!batches.some((batch) => batch.id === batchId)) {
    throw new Error('The selected batch no longer exists.')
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
          detail: readings.map(({ definition, value }) => measuredText(definition, value)).join(' '),
          occurredAt: observedAt,
          actor: ACTOR,
          ...(fields && Object.keys(fields).length > 0 ? { fields } : {}),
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

/**
 * Moves a batch into an empty tank. A batch that isn't in a tank yet is put
 * in one; otherwise its tank empties and needs cleaning.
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
  const destination = availableDestination(
    vessels,
    input.destinationVesselId,
    input.confirmClean,
  )
  if (destination.id === source?.id) {
    throw new Error('Choose a different destination tank.')
  }
  if (!Number.isFinite(input.lossVolumeL) || input.lossVolumeL < 0) {
    throw new Error('Loss must be zero or greater.')
  }
  const remainingVolume = batch.currentVolumeL - input.lossVolumeL
  if (remainingVolume <= 0) {
    throw new Error(`${source ? 'Racking' : 'The'} loss must leave a positive remaining volume.`)
  }
  if (remainingVolume > destination.capacityL) {
    throw new Error(
      `${destination.name} can hold only ${formatVolume(destination.capacityL)}.`,
    )
  }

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
        )} loss.${input.comment ? ` ${input.comment}` : ''}`,
        occurredAt: input.occurredAt,
        actor: ACTOR,
        mentions: source ? [tankMention(source), tankMention(destination)] : [tankMention(destination)],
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

  if (allocatedVolume > sourceBatch.currentVolumeL) {
    throw new Error('Allocated split volume exceeds the source batch volume.')
  }

  const remainder = sourceBatch.currentVolumeL - allocatedVolume
  // A batch that isn't in a tank has none to empty.
  const sourceVessel = vessels.find(
    (vessel) => vessel.id === sourceBatch.vesselId,
  )
  const childBatches = destinations.map((destination) => {
    const childId = crypto.randomUUID()
    const child: Batch = {
      ...sourceBatch,
      id: childId,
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
          }.${input.comment ? ` ${input.comment}` : ''}`,
          occurredAt: input.occurredAt,
          actor: ACTOR,
          mentions: [batchMention(sourceBatch)],
        },
      ],
    }
    return child
  })

  const sourceUpdate: Batch = {
    ...sourceBatch,
    currentVolumeL: remainder,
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
          .join(', ')}; ${formatVolume(remainder)} remains.${
          input.comment ? ` ${input.comment}` : ''
        }`,
        occurredAt: input.occurredAt,
        actor: ACTOR,
        mentions: childBatches.map(batchMention),
      },
      ...sourceBatch.events,
    ],
  }

  return {
    childBatchIds: childBatches.map((batch) => batch.id),
    batches: [
      ...childBatches,
      ...batches.map((batch) =>
        batch.id === sourceBatch.id ? sourceUpdate : batch,
      ),
    ],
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
}

export function blendBatches(
  vessels: Vessel[],
  batches: Batch[],
  lineage: BatchLineage[],
  input: BlendBatchesInput,
) {
  if (input.contributions.length === 0) {
    throw new Error('Choose at least one source batch.')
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

  const seenSources = new Set<string>()
  const listed = input.contributions.map((contribution) => {
    if (seenSources.has(contribution.batchId)) {
      throw new Error('Each source batch can be selected only once.')
    }
    seenSources.add(contribution.batchId)
    const batch = activeBatch(batches, contribution.batchId)
    if (batch.id === occupant?.id) {
      throw new Error(
        targetBatch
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
  const contributions =
    occupant && !targetBatch
      ? [{ batchId: occupant.id, volumeL: occupant.currentVolumeL, batch: occupant }, ...listed]
      : listed
  const totalVolume = contributions.reduce(
    (sum, contribution) => sum + contribution.volumeL,
    0,
  )
  const finalVolume = (targetBatch?.currentVolumeL ?? 0) + totalVolume
  if (finalVolume > destination.capacityL) {
    throw new Error(
      `${destination.name} can hold only ${formatVolume(destination.capacityL)}.`,
    )
  }

  let targetId = targetBatch?.id
  let nextTarget: Batch
  if (targetBatch) {
    nextTarget = {
      ...targetBatch,
      currentVolumeL: finalVolume,
      updatedAt: input.occurredAt,
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: 'Blend received',
          detail: `${contributions
            .map(
              (contribution) =>
                `${formatVolume(contribution.volumeL)} from ${
                  contribution.batch.number
                }`,
            )
            .join('; ')}.${input.comment ? ` ${input.comment}` : ''}`,
          occurredAt: input.occurredAt,
          actor: ACTOR,
          mentions: contributions.map((contribution) => batchMention(contribution.batch)),
        },
        ...targetBatch.events,
      ],
    }
  } else {
    const number =
      input.newBatch?.batchNumber.trim() ??
      input.newBatchNumber?.trim() ??
      ''
    ensureBatchNumberAvailable(batches, number)
    targetId = crypto.randomUUID()
    const primary = contributions[0].batch
    const categories = new Set(
      contributions.map((contribution) => contribution.batch.category),
    )
    const varieties = new Set(
      contributions.map((contribution) => contribution.batch.variety),
    )
    // Known only when every part's is.
    const weightedSugar = contributions.every((contribution) => contribution.batch.startingSugarBrix !== null)
      ? contributions.reduce(
          (sum, contribution) => sum + (contribution.batch.startingSugarBrix ?? 0) * contribution.volumeL,
          0,
        ) / totalVolume
      : null
    nextTarget = {
      ...primary,
      id: targetId,
      number,
      category:
        input.newBatch?.category ??
        (categories.size === 1 ? primary.category : 'Blend'),
      variety:
        input.newBatch?.variety ??
        (varieties.size === 1 ? primary.variety : 'Blend'),
      designation:
        input.newBatch?.designation ??
        `Blend of ${contributions
          .map((contribution) => contribution.batch.number)
          .join(', ')}`,
      productionYear:
        input.newBatch?.productionYear ?? primary.productionYear,
      qualityGrade:
        input.newBatch?.qualityGrade ?? primary.qualityGrade,
      startingSugarBrix: weightedSugar === null ? null : Number(weightedSugar.toFixed(2)),
      initialVolumeL: totalVolume,
      currentVolumeL: totalVolume,
      lossVolumeL: 0,
      ...placeBatch(null, destination.id, input.occurredAt),
      status: 'active',
      startedAt: input.occurredAt,
      updatedAt: input.occurredAt,
      // Results belong to the batch they were measured on.
      analyses: primary.analyses.map((analysis) => ({ ...analysis, value: null, observedAt: null })),
      observations: [],
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: 'Blend created',
          detail: `${contributions
            .map(
              (contribution) =>
                `${formatVolume(contribution.volumeL)} from ${
                  contribution.batch.number
                }`,
            )
            .join('; ')}.${input.comment ? ` ${input.comment}` : ''}`,
          occurredAt: input.occurredAt,
          actor: ACTOR,
          mentions: contributions.map((contribution) => batchMention(contribution.batch)),
        },
      ],
    }
  }

  const sourceUpdates = new Map<string, Batch>()
  contributions.forEach((contribution) => {
    const remaining = contribution.batch.currentVolumeL - contribution.volumeL
    sourceUpdates.set(contribution.batch.id, {
      ...contribution.batch,
      currentVolumeL: remaining,
      ...placeBatch(contribution.batch, remaining > 0 ? contribution.batch.vesselId : null, input.occurredAt),
      status: remaining > 0 ? 'active' : 'finished',
      updatedAt: input.occurredAt,
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'lineage',
          title: 'Wine contributed to blend',
          detail: `${formatVolume(contribution.volumeL)} moved to ${
            nextTarget.number
          }.${input.comment ? ` ${input.comment}` : ''}`,
          occurredAt: input.occurredAt,
          actor: ACTOR,
          mentions: [batchMention(nextTarget)],
        },
        ...contribution.batch.events,
      ],
    })
  })

  const updatedBatches = batches
    .filter((batch) => batch.id !== targetBatch?.id)
    .map((batch) => sourceUpdates.get(batch.id) ?? batch)

  return {
    targetBatchId: targetId!,
    batches: [nextTarget, ...updatedBatches],
    lineage: [
      ...contributions.map((contribution) => ({
        id: crypto.randomUUID(),
        kind: 'blend' as const,
        sourceBatchId: contribution.batch.id,
        targetBatchId: targetId!,
        volumeL: contribution.volumeL,
        occurredAt: input.occurredAt,
      })),
      ...lineage,
    ],
    vessels: vessels.map((vessel) => {
      if (vessel.id === destination.id) {
        return {
          ...vessel,
          batchId: targetId,
          cleanliness: 'clean' as const,
          lastSanitizedAt:
            vessel.cleanliness === 'clean'
              ? vessel.lastSanitizedAt
              : input.occurredAt,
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
  return {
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
                detail: `${formatNumber(input.quantity)} ${lot.unit} from lot ${lot.lotNumber} at ${doseText(
                  input.dosage,
                  dosageUnit,
                  ingredient,
                )}.${input.comment ? ` ${input.comment}` : ''}`,
                occurredAt: input.appliedAt,
                actor: ACTOR,
                mentions: [{ kind: 'lot' as const, id: lot.id, label: lot.lotNumber }],
              },
              ...item.events,
            ],
          }
        : item,
    ),
  }
}
