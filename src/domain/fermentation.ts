import { gravityFromBrix, sgWords, type DensityWords } from './density'
import { formatNumber } from './format'
import { formatVolume, inPartsReason, initialsFor, isWorkable, nextWorkOrderCode } from './domain'
import { additionUnit, amountText, doseText, doseTotal, dosageUnitsFor, gramsText, measuresIngredient, quantityFromDosage } from './dosage'
import { isLotUsable } from './inventory'
import type {
  Batch,
  FermentationPlan,
  FermentationPlanTemplate,
  FermentationStage,
  FermentationStageTemplate,
  InventoryLot,
  Observation,
  TimelineEvent,
  TreatmentProduct,
  Vessel,
  WorkOrder,
} from './types'

export const DAY_MS = 86_400_000

type StagedPlan = {
  startDensity: number
  endDensity: number
  stages: FermentationStageTemplate[]
}

export interface CurvePoint {
  at: number
  density: number
}

export type PlanState =
  | 'waiting'
  | 'on-plan'
  | 'behind'
  | 'ahead'
  | 'completed'
  | 'cancelled'

export const planStateLabels: Record<PlanState, string> = {
  waiting: 'Waiting for a density reading',
  'on-plan': 'On plan',
  behind: 'Behind plan',
  ahead: 'Ahead of plan',
  completed: 'Plan complete',
  cancelled: 'Plan stopped',
}

export interface PlanProgress {
  state: PlanState
  stageIndex: number
  day: number
  actual: number | null
  expected: number | null
  /** Recorded minus expected density; positive means slower than planned. */
  lag: number | null
  reading: Observation | null
}

const formatAmount = (value: number) => formatNumber(value, 2)

/** The deepest stage whose density threshold a reading has reached. */
export function stageIndexForDensity(
  stages: FermentationStageTemplate[],
  density: number,
) {
  let index = 0
  stages.forEach((stage, stageIndex) => {
    if (stage.startsAtDensity === null || density <= stage.startsAtDensity) {
      index = stageIndex
    }
  })
  return index
}

export function stageEndDensity(plan: StagedPlan, index: number) {
  return plan.stages[index + 1]?.startsAtDensity ?? plan.endDensity
}

/**
 * Piecewise-linear expected density from the plan start, using each stage's
 * planned duration. A plan started part-way through a stage gets the
 * remaining share of that stage's days.
 */
export function expectedCurve(
  plan: StagedPlan & { startedAt: string },
): CurvePoint[] {
  const start = Date.parse(plan.startedAt)
  const points: CurvePoint[] = [{ at: start, density: plan.startDensity }]
  if (plan.stages.length === 0 || plan.startDensity <= plan.endDensity) {
    return points
  }
  const first = stageIndexForDensity(plan.stages, plan.startDensity)
  let at = start
  for (let index = first; index < plan.stages.length; index += 1) {
    const stage = plan.stages[index]
    const end = stageEndDensity(plan, index)
    const nominalStart = stage.startsAtDensity ?? plan.startDensity
    const from = index === first ? plan.startDensity : nominalStart
    const span = nominalStart - end
    const share = span > 0 ? Math.min(1, Math.max(0, (from - end) / span)) : 1
    at += Math.max(0, stage.expectedDays) * share * DAY_MS
    points.push({ at, density: end })
  }
  return points
}

export function expectedDensityAt(curve: CurvePoint[], at: number) {
  if (curve.length === 0) return null
  if (at <= curve[0].at) return curve[0].density
  for (let index = 1; index < curve.length; index += 1) {
    const previous = curve[index - 1]
    const next = curve[index]
    if (at <= next.at) {
      const span = next.at - previous.at
      if (span <= 0) return next.density
      return (
        previous.density +
        ((next.density - previous.density) * (at - previous.at)) / span
      )
    }
  }
  return curve[curve.length - 1].density
}

/** A dry wine's usual specific gravity, once all its sugar has fermented. */
const dryGravity = 0.993

/**
 * Sugar left in a fermenting wine, estimated in g/L from its density: the
 * starting sugar, scaled by how far the density has fallen from where it
 * started towards dry. Brix counts every dissolved solid; about 95% is sugar.
 * Null without a starting sugar or a starting density above dry.
 */
export function estimatedSugar(density: number, startDensity: number, startBrix: number | null): number | null {
  if (startBrix === null || !(startBrix > 0) || !(startDensity > dryGravity)) return null
  const startSugar = startBrix * 10 * gravityFromBrix(startBrix) * 0.95
  const share = Math.min(1, Math.max(0, (density - dryGravity) / (startDensity - dryGravity)))
  return Math.round(startSugar * share)
}

/** The coldest and warmest target temperatures, in °C, for a plan stage or a batch. */
export const targetLimitsC = { min: -5, max: 40 }

/** Day 1 is the first 24 hours after the start. */
export function fermentationDay(startedAt: string, at: number) {
  return Math.max(1, Math.floor((at - Date.parse(startedAt)) / DAY_MS) + 1)
}

export function densityReadings(observations: Observation[], since?: string) {
  const sinceAt = since ? Date.parse(since) : Number.NEGATIVE_INFINITY
  return observations
    .filter(
      (observation) =>
        observation.metricId === 'density' &&
        Date.parse(observation.observedAt) >= sinceAt,
    )
    .sort(
      (left, right) =>
        Date.parse(left.observedAt) - Date.parse(right.observedAt),
    )
}

export function currentStageIndex(plan: FermentationPlan) {
  let index = 0
  plan.stages.forEach((stage, stageIndex) => {
    if (stage.reachedAt) index = stageIndex
  })
  return index
}

/** The active plan for a batch, or else its most recent finished plan. */
export function planForBatch(plans: FermentationPlan[], batchId: string) {
  const batchPlans = plans
    .filter((plan) => plan.batchId === batchId)
    .sort(
      (left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt),
    )
  return (
    batchPlans.find((plan) => plan.status === 'active') ?? batchPlans[0]
  )
}

export function planProgress(
  plan: FermentationPlan,
  observations: Observation[],
  now: number,
): PlanProgress {
  const stageIndex = currentStageIndex(plan)
  const endAt =
    plan.status !== 'active' && plan.completedAt
      ? Date.parse(plan.completedAt)
      : now
  const day = fermentationDay(plan.startedAt, endAt)
  const reading = densityReadings(observations, plan.startedAt).at(-1) ?? null
  const expected = reading
    ? expectedDensityAt(expectedCurve(plan), Date.parse(reading.observedAt))
    : null
  const lag =
    reading && expected !== null ? reading.value - expected : null
  const base = {
    stageIndex,
    day,
    actual: reading?.value ?? null,
    expected,
    lag,
    reading,
  }
  if (plan.status === 'completed') return { ...base, state: 'completed' }
  if (plan.status === 'cancelled') return { ...base, state: 'cancelled' }
  if (lag === null) return { ...base, state: 'waiting' }
  if (lag > plan.toleranceSg) return { ...base, state: 'behind' }
  if (lag < -plan.toleranceSg) return { ...base, state: 'ahead' }
  return { ...base, state: 'on-plan' }
}

export function validatePlanTemplate(
  template: Pick<
    FermentationPlanTemplate,
    'name' | 'endDensity' | 'toleranceSg' | 'stages'
  >,
  /** When given, each addition's unit must suit its product. */
  products?: TreatmentProduct[],
  /** How densities read in the messages, in the winery's unit (#6). */
  words: DensityWords = sgWords,
): string | null {
  if (!template.name.trim()) return 'Enter a plan name.'
  if (template.stages.length === 0) return 'Add at least one stage.'
  if (
    !Number.isFinite(template.endDensity) ||
    template.endDensity < 0.98 ||
    template.endDensity > 1.05
  ) {
    return `End density must be between ${words.value(0.98)} and ${words.value(1.05)}.`
  }
  if (
    !Number.isFinite(template.toleranceSg) ||
    template.toleranceSg <= 0 ||
    template.toleranceSg > 0.05
  ) {
    return `Allowed lag must be greater than 0 and at most ${words.difference(0.05)}.`
  }
  let previousThreshold = Number.POSITIVE_INFINITY
  for (const [index, stage] of template.stages.entries()) {
    const label = stage.name.trim() || `Stage ${index + 1}`
    if (!stage.name.trim()) return `Name stage ${index + 1}.`
    if (index === 0 && stage.startsAtDensity !== null) {
      return 'The first stage starts when the plan starts.'
    }
    if (index > 0) {
      const threshold = stage.startsAtDensity
      if (threshold === null || !Number.isFinite(threshold)) {
        return `Enter the density that starts ${label}.`
      }
      if (threshold >= previousThreshold) {
        return 'Stage densities must decrease from one stage to the next.'
      }
      if (threshold <= template.endDensity) {
        return `${label} must start above the end density.`
      }
      if (threshold > 1.2) return `${label} starts above ${words.value(1.2)}.`
      previousThreshold = threshold
    }
    if (!Number.isFinite(stage.expectedDays) || stage.expectedDays <= 0) {
      return `Enter the planned days for ${label}.`
    }
    if (
      stage.targetTemperatureC !== null &&
      (!Number.isFinite(stage.targetTemperatureC) ||
        stage.targetTemperatureC < targetLimitsC.min ||
        stage.targetTemperatureC > targetLimitsC.max)
    ) {
      return `The target temperature for ${label} must be between ${targetLimitsC.min} and ${targetLimitsC.max} °C.`
    }
    for (const addition of stage.additions) {
      if (!addition.productId) return `Choose a product for ${label}.`
      if (!Number.isFinite(addition.dosage) || addition.dosage <= 0) {
        return `Enter a dosage above zero for ${label}.`
      }
      const product = products?.find((item) => item.id === addition.productId)
      if (product && !dosageUnitsFor(product).includes(additionUnit(addition, product))) {
        return `Choose a dosage unit that suits ${product.name} for ${label}.`
      }
    }
  }
  return null
}

interface StageOrdersInput {
  planId: string
  assignee: string
  assigneeUserId?: string
  stage: FermentationStageTemplate
  batch: Batch
  vessel?: Vessel
  products: TreatmentProduct[]
  lots: InventoryLot[]
  workOrders: WorkOrder[]
  scheduledAt: string
  actor: string
}

/**
 * One treatment order per planned addition, plus a general order for the
 * target temperature and instructions. Addition orders plan the treatment
 * from the first usable lot, so finalizing them records it.
 */
export function stageWorkOrders(input: StageOrdersInput): WorkOrder[] {
  const target = input.vessel
    ? `${input.batch.number} · Tank ${input.vessel.name}`
    : input.batch.number
  const created: WorkOrder[] = []
  const add = (
    order: Omit<WorkOrder, 'id' | 'code' | 'status' | 'assigneeInitials'>,
  ) => {
    created.push({
      ...order,
      id: crypto.randomUUID(),
      code: nextWorkOrderCode([...input.workOrders, ...created]),
      status: 'open',
      assigneeInitials: initialsFor(order.assignee),
    })
  }

  const instructions = input.stage.instructions.trim()
  if (input.stage.targetTemperatureC !== null || instructions) {
    add({
      type: 'General',
      name:
        input.stage.targetTemperatureC !== null
          ? `${input.stage.name}: hold ${input.stage.targetTemperatureC} °C`
          : `${input.stage.name}: stage tasks`,
      target,
      batchId: input.batch.id,
      assignee: input.assignee,
      assigneeUserId: input.assigneeUserId,
      scheduledAt: input.scheduledAt,
      comment: instructions || 'Fermentation plan stage reached.',
      createdBy: input.actor,
      planId: input.planId,
    })
  }

  input.stage.additions.forEach((addition) => {
    const product = input.products.find(
      (item) => item.id === addition.productId,
    )
    if (!product) return
    const lot = input.lots.find((item) => item.productId === product.id && isLotUsable(item))
    const dosageUnit = additionUnit(addition, product)
    const dose = doseText(addition.dosage, dosageUnit, measuresIngredient(product) ? product.ingredient : null)
    let quantity: number | undefined
    try {
      quantity = quantityFromDosage(input.batch.currentVolumeL, addition.dosage, dosageUnit, {
        ...product,
        inventoryUnit: lot?.unit ?? product.inventoryUnit,
      })
    } catch {
      quantity = undefined
    }
    const stockUnit = lot?.unit ?? product.inventoryUnit
    const ingredient = measuresIngredient(product) ? product.ingredient?.trim() : undefined
    const maths =
      quantity === undefined
        ? ''
        : ingredient
          ? ` ${formatVolume(input.batch.currentVolumeL)} × ${dose} = ${gramsText(
              doseTotal(input.batch.currentVolumeL, addition.dosage, dosageUnit),
            )} of ${ingredient}, from ${amountText(quantity, stockUnit)} at ${formatNumber(product.strength ?? 0, 2)}%.`
          : ` ${formatVolume(input.batch.currentVolumeL)} × ${dose} = ${formatAmount(quantity)} ${stockUnit}.`
    add({
      type: 'Treatment',
      name: `Add ${product.name} · ${dose}`,
      target,
      batchId: input.batch.id,
      assignee: input.assignee,
      assigneeUserId: input.assigneeUserId,
      scheduledAt: input.scheduledAt,
      comment: `${input.stage.name}.${maths}`,
      createdBy: input.actor,
      planId: input.planId,
      operation: {
        kind: 'treatment',
        input: {
          batchId: input.batch.id,
          productId: product.id,
          lotId: lot?.id ?? '',
          dosage: addition.dosage,
          dosageUnit,
          quantity: quantity ?? 0,
          appliedAt: input.scheduledAt,
          comment: input.stage.name,
        },
      },
    })
  })

  return created
}

function planEvent(
  kind: TimelineEvent['kind'],
  title: string,
  detail: string,
  occurredAt: string,
  actor: string,
): TimelineEvent {
  return { id: crypto.randomUUID(), kind, title, detail, occurredAt, actor }
}

const ordersCreated = (count: number) =>
  count === 0
    ? 'no work orders needed'
    : `${count} work order${count === 1 ? '' : 's'} created`

export interface ApplyPlanInput {
  template: FermentationPlanTemplate
  batch: Batch
  vessel?: Vessel
  plans: FermentationPlan[]
  products: TreatmentProduct[]
  lots: InventoryLot[]
  workOrders: WorkOrder[]
  startedAt: string
  startDensity: number
  assignee: string
  assigneeUserId?: string
  actor: string
  /** How densities read in the plan's messages, in the winery's unit (#6). */
  densityWords?: DensityWords
}

export function applyFermentationPlan(input: ApplyPlanInput) {
  const { batch, template } = input
  const words = input.densityWords ?? sgWords
  if (batch.status !== 'active') {
    throw new Error('Plans can only be applied to an active batch.')
  }
  if (batch.inParts) {
    throw new Error(inPartsReason(batch))
  }
  if (
    input.plans.some(
      (plan) => plan.batchId === batch.id && plan.status === 'active',
    )
  ) {
    throw new Error('This batch already has an active fermentation plan.')
  }
  const templateError = validatePlanTemplate(template, undefined, words)
  if (templateError) throw new Error(templateError)
  if (
    !Number.isFinite(input.startDensity) ||
    input.startDensity <= template.endDensity
  ) {
    throw new Error(`The start density must be above the plan's ${words.value(template.endDensity)} end density.`)
  }
  if (Number.isNaN(Date.parse(input.startedAt))) {
    throw new Error('Enter a valid plan start time.')
  }
  if (!input.assignee.trim()) {
    throw new Error('Choose who receives the plan work orders.')
  }

  const planId = crypto.randomUUID()
  const assignee = input.assignee.trim()
  const currentIndex = stageIndexForDensity(template.stages, input.startDensity)
  const current = template.stages[currentIndex]
  const createdOrders = stageWorkOrders({
    planId,
    assignee,
    assigneeUserId: input.assigneeUserId,
    stage: current,
    batch,
    vessel: input.vessel,
    products: input.products,
    lots: input.lots,
    workOrders: input.workOrders,
    scheduledAt: input.startedAt,
    actor: input.actor,
  })

  const stages: FermentationStage[] = template.stages.map((stage, index) => ({
    ...stage,
    additions: stage.additions.map((addition) => ({ ...addition })),
    reachedAt: index <= currentIndex ? input.startedAt : null,
    passedAtStart: index < currentIndex ? true : undefined,
    workOrderIds:
      index === currentIndex ? createdOrders.map((order) => order.id) : [],
  }))

  const plan: FermentationPlan = {
    id: planId,
    batchId: batch.id,
    templateId: template.id,
    name: template.name,
    startedAt: input.startedAt,
    startDensity: input.startDensity,
    endDensity: template.endDensity,
    toleranceSg: template.toleranceSg,
    assignee,
    assigneeUserId: input.assigneeUserId,
    stages,
    status: 'active',
  }

  const skipped = currentIndex > 0 ? ` · ${currentIndex} earlier stage${currentIndex === 1 ? '' : 's'} already passed` : ''
  const updatedBatch: Batch = {
    ...batch,
    targetTemperatureC: current.targetTemperatureC ?? batch.targetTemperatureC,
    updatedAt: new Date().toISOString(),
    events: [
      planEvent(
        'operation',
        'Fermentation plan started',
        `${template.name} from ${words.value(input.startDensity)} · stage ${
          current.name
        }${skipped} · ${ordersCreated(createdOrders.length)}.`,
        input.startedAt,
        input.actor,
      ),
      ...batch.events,
    ],
  }

  return { plan, batch: updatedBatch, createdOrders }
}

export interface AdvancePlanInput {
  plan: FermentationPlan
  /** The batch after the density reading was recorded. */
  batch: Batch
  vessel?: Vessel
  reading: { value: number; observedAt: string }
  products: TreatmentProduct[]
  lots: InventoryLot[]
  workOrders: WorkOrder[]
  actor: string
  /** How densities read in the plan's messages, in the winery's unit (#6). */
  densityWords?: DensityWords
}

/**
 * Applies a new density reading to an active plan: reaches stages whose
 * threshold it crosses (creating their work orders), completes the plan at
 * the end density, and records a "behind plan" alert when the reading lags
 * the expected curve by more than the allowed amount.
 */
export function advanceFermentationPlan(input: AdvancePlanInput) {
  const { plan, reading } = input
  const words = input.densityWords ?? sgWords
  const readingAt = Date.parse(reading.observedAt)
  if (plan.status !== 'active' || readingAt < Date.parse(plan.startedAt)) {
    return { plan, batch: input.batch, createdOrders: [] as WorkOrder[] }
  }

  const createdOrders: WorkOrder[] = []
  const events: TimelineEvent[] = []
  let targetTemperatureC = input.batch.targetTemperatureC
  const stages = plan.stages.map((stage) => {
    if (
      stage.reachedAt ||
      stage.startsAtDensity === null ||
      reading.value > stage.startsAtDensity
    ) {
      return stage
    }
    const orders = stageWorkOrders({
      planId: plan.id,
      assignee: plan.assignee,
      assigneeUserId: plan.assigneeUserId,
      stage,
      batch: input.batch,
      vessel: input.vessel,
      products: input.products,
      lots: input.lots,
      workOrders: [...input.workOrders, ...createdOrders],
      scheduledAt: reading.observedAt,
      actor: input.actor,
    })
    createdOrders.push(...orders)
    if (stage.targetTemperatureC !== null) {
      targetTemperatureC = stage.targetTemperatureC
    }
    events.push(
      planEvent(
        'operation',
        `Plan stage reached: ${stage.name}`,
        `${words.value(reading.value)} reached the ${words.value(stage.startsAtDensity)} threshold${
          stage.targetTemperatureC !== null
            ? ` · target ${stage.targetTemperatureC} °C`
            : ''
        } · ${ordersCreated(orders.length)}.`,
        reading.observedAt,
        input.actor,
      ),
    )
    return {
      ...stage,
      reachedAt: reading.observedAt,
      workOrderIds: orders.map((order) => order.id),
    }
  })

  const day = fermentationDay(plan.startedAt, readingAt)
  let nextPlan: FermentationPlan = { ...plan, stages }
  if (reading.value <= plan.endDensity) {
    nextPlan = {
      ...nextPlan,
      status: 'completed',
      completedAt: reading.observedAt,
    }
    events.push(
      planEvent(
        'operation',
        'Fermentation plan complete',
        `${words.value(reading.value)} reached the ${words.value(plan.endDensity)} end density on fermentation day ${day}.`,
        reading.observedAt,
        input.actor,
      ),
    )
  } else {
    const curve = expectedCurve(plan)
    const lagAt = (value: number, at: number) => {
      const expected = expectedDensityAt(curve, at)
      return expected === null ? null : value - expected
    }
    const previous = densityReadings(input.batch.observations, plan.startedAt)
      .filter((observation) => Date.parse(observation.observedAt) < readingAt)
      .at(-1)
    const previousLag = previous
      ? lagAt(previous.value, Date.parse(previous.observedAt))
      : null
    const lag = lagAt(reading.value, readingAt)
    // Alert when the fermentation falls behind, not on every lagging reading.
    if (
      lag !== null &&
      lag > plan.toleranceSg &&
      !(previousLag !== null && previousLag > plan.toleranceSg)
    ) {
      events.push(
        planEvent(
          'alert',
          'Fermentation behind plan',
          `${words.value(reading.value)} on fermentation day ${day}; the plan expects ${words.value(reading.value - lag)}.`,
          reading.observedAt,
          'WineryWatcher',
        ),
      )
    }
  }

  if (events.length === 0) {
    return { plan: nextPlan, batch: input.batch, createdOrders }
  }

  return {
    plan: nextPlan,
    createdOrders,
    batch: {
      ...input.batch,
      targetTemperatureC,
      events: [...events.reverse(), ...input.batch.events],
    },
  }
}

export function cancelFermentationPlan(
  plan: FermentationPlan,
  batch: Batch,
  occurredAt: string,
  actor: string,
  reason = 'stopped',
) {
  if (plan.status !== 'active') {
    throw new Error('Only an active plan can be stopped.')
  }
  return {
    plan: { ...plan, status: 'cancelled' as const, completedAt: occurredAt },
    batch: {
      ...batch,
      updatedAt: occurredAt,
      events: [
        planEvent(
          'operation',
          'Fermentation plan stopped',
          `${plan.name} ${reason} on fermentation day ${fermentationDay(
            plan.startedAt,
            Date.parse(occurredAt),
          )}. Open plan work orders were kept.`,
          occurredAt,
          actor,
        ),
        ...batch.events,
      ],
    },
  }
}

/**
 * Stops active plans whose batch is no longer active, for example after it
 * was finished or fully used in a split or blend, or went into several tanks.
 */
export function closePlansForInactiveBatches(
  plans: FermentationPlan[],
  batches: Batch[],
  occurredAt: string,
  actor: string,
) {
  let nextBatches = batches
  let changed = false
  const nextPlans = plans.map((plan) => {
    if (plan.status !== 'active') return plan
    const batch = nextBatches.find((item) => item.id === plan.batchId)
    if (!batch || isWorkable(batch)) return plan
    const result = cancelFermentationPlan(
      plan,
      batch,
      occurredAt,
      actor,
      batch.inParts ? 'stopped when the wine went into several tanks' : 'stopped when the batch closed',
    )
    nextBatches = nextBatches.map((item) =>
      item.id === batch.id
        ? { ...result.batch, updatedAt: batch.updatedAt }
        : item,
    )
    changed = true
    return result.plan
  })
  return { plans: changed ? nextPlans : plans, batches: nextBatches, changed }
}
