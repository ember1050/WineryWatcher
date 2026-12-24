import { shownReading } from './density'
import { expectedCurve, planForBatch } from './fermentation'
import { formatDay, formatHour, formatMonth, formatTime } from './format'
import type {
  AnalysisDefinition,
  Batch,
  BatchLineage,
  FermentationPlan,
  Observation,
} from './types'

const MINUTE_MS = 60_000
export const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

export interface ChartReading extends Observation {
  /** Batch number the reading was taken on, when inherited through a split. */
  inheritedFrom?: string
}

export interface SeriesPoint {
  at: number
  value: number
  inheritedFrom?: string
  /** A step series has a gap before this point, such as while no target was set. */
  breakBefore?: boolean
}

export type WindowPreset = '1h' | '6h' | '12h' | '1d' | '3d' | '7d' | '14d' | '30d' | 'all'

export const windowPresets: Array<{ id: WindowPreset; label: string; ms: number }> = [
  { id: '1h', label: '1h', ms: HOUR_MS },
  { id: '6h', label: '6h', ms: 6 * HOUR_MS },
  { id: '12h', label: '12h', ms: 12 * HOUR_MS },
  { id: '1d', label: '1d', ms: DAY_MS },
  { id: '3d', label: '3d', ms: 3 * DAY_MS },
  { id: '7d', label: '7d', ms: 7 * DAY_MS },
  { id: '14d', label: '14d', ms: 14 * DAY_MS },
  { id: '30d', label: '30d', ms: 30 * DAY_MS },
]

/**
 * A batch's own readings plus, for a batch created by a split, the parent's
 * readings up to the split. Blends start fresh: their sources were different
 * wines.
 */
export function readingsWithLineage(
  batch: Batch,
  batches: Batch[],
  lineage: BatchLineage[],
): ChartReading[] {
  const readings: ChartReading[] = [...batch.observations]
  const visited = new Set([batch.id])
  let current = batch
  let cutoff = Number.POSITIVE_INFINITY
  for (;;) {
    const edge = lineage.find(
      (item) => item.kind === 'split' && item.targetBatchId === current.id,
    )
    if (!edge || visited.has(edge.sourceBatchId)) break
    const parent = batches.find((item) => item.id === edge.sourceBatchId)
    if (!parent) break
    visited.add(parent.id)
    cutoff = Math.min(cutoff, Date.parse(edge.occurredAt))
    parent.observations
      .filter((observation) => Date.parse(observation.observedAt) <= cutoff)
      .forEach((observation) =>
        readings.push({ ...observation, inheritedFrom: parent.number }),
      )
    current = parent
  }
  return readings.sort(
    (left, right) => Date.parse(left.observedAt) - Date.parse(right.observedAt),
  )
}

export function metricSeries(
  readings: ChartReading[],
  metricId: string,
): SeriesPoint[] {
  return readings
    .filter((reading) => reading.metricId === metricId)
    .map((reading) => ({
      at: Date.parse(reading.observedAt),
      value: reading.value,
      inheritedFrom: reading.inheritedFrom,
    }))
    .sort((left, right) => left.at - right.at)
}

/**
 * Target temperature as a step series, from the plan's reached stages and the
 * targets set by hand, each holding until the next. A plan's targets end with
 * the plan and a cleared target leaves a gap. A batch with neither shows its
 * current target across the chart.
 */
export function targetSeries(
  batch: Batch,
  plan: FermentationPlan | undefined,
  extentStart: number,
  extentEnd: number,
): SeriesPoint[] {
  const planEnd =
    plan && plan.status !== 'active' && plan.completedAt ? Date.parse(plan.completedAt) : Infinity
  const changes: Array<{ at: number; value: number | null; ends: number }> = [
    ...(plan?.stages ?? []).flatMap((stage) =>
      stage.reachedAt && stage.targetTemperatureC !== null
        ? [{ at: Date.parse(stage.reachedAt), value: stage.targetTemperatureC, ends: planEnd }]
        : [],
    ),
    ...(batch.targetChanges ?? []).map((change) => ({ at: Date.parse(change.at), value: change.valueC, ends: Infinity })),
  ].sort((left, right) => left.at - right.at)
  if (changes.length === 0) {
    if (batch.targetTemperatureC === null) return []
    return [
      { at: extentStart, value: batch.targetTemperatureC },
      { at: extentEnd, value: batch.targetTemperatureC },
    ]
  }
  // Before the first change, the target that change replaced, if it came first.
  const first = batch.targetChanges?.[0]
  if (first && first.fromC !== null && Date.parse(first.at) === changes[0].at && extentStart < changes[0].at) {
    changes.unshift({ at: extentStart, value: first.fromC, ends: Infinity })
  }

  const spans = changes.flatMap((change, index) => {
    if (change.value === null) return []
    const next = changes[index + 1]
    const end = next
      ? Math.min(next.at, change.ends)
      : Number.isFinite(change.ends)
        ? Math.max(change.ends, change.at)
        : Math.max(extentEnd, change.at)
    return [{ start: change.at, end, value: change.value }]
  })
  const points: SeriesPoint[] = []
  spans.forEach((span, index) => {
    const joined = index === 0 || spans[index - 1].end === span.start
    points.push(joined ? { at: span.start, value: span.value } : { at: span.start, value: span.value, breakBefore: true })
    const following = spans[index + 1]
    if (!following || following.start !== span.end) points.push({ at: span.end, value: span.value })
  })
  return points
}

/**
 * A series with its values mapped, such as densities kept as SG drawn in °Oe. `between` adds that
 * many points along each straight stretch first, so a mapping that isn't straight bends the line
 * as it should.
 */
export function projectSeries(series: SeriesPoint[], project: (value: number) => number, between = 0): SeriesPoint[] {
  const points =
    between > 0
      ? series.flatMap((point, index) => {
          const next = series[index + 1]
          if (!next) return [point]
          const stretch = Array.from({ length: between }, (_, step) => {
            const share = (step + 1) / (between + 1)
            return { at: point.at + (next.at - point.at) * share, value: point.value + (next.value - point.value) * share }
          })
          return [point, ...stretch]
        })
      : series
  return points.map((point) => ({ ...point, value: project(point.value) }))
}

export function planSeries(plan: FermentationPlan | undefined): SeriesPoint[] {
  if (!plan || plan.status === 'cancelled') return []
  return expectedCurve(plan).map((point) => ({
    at: point.at,
    value: point.density,
  }))
}

/**
 * The value of a series at a time: exact when a point lies within the
 * tolerance, otherwise linearly interpolated between neighbours.
 */
export function valueAt(
  series: SeriesPoint[],
  at: number,
  toleranceMs: number,
  step = false,
): { value: number; exact: boolean } | null {
  if (series.length === 0) return null
  let nearest = series[0]
  series.forEach((point) => {
    if (Math.abs(point.at - at) < Math.abs(nearest.at - at)) nearest = point
  })
  if (Math.abs(nearest.at - at) <= toleranceMs && !step) {
    return { value: nearest.value, exact: true }
  }
  if (at < series[0].at || at > series[series.length - 1].at) return null
  for (let index = 1; index < series.length; index += 1) {
    const previous = series[index - 1]
    const next = series[index]
    if (at <= next.at) {
      if (step && next.breakBefore) return at === next.at ? { value: next.value, exact: true } : null
      if (step) return { value: previous.value, exact: true }
      const span = next.at - previous.at
      const value =
        span <= 0
          ? next.value
          : previous.value + ((next.value - previous.value) * (at - previous.at)) / span
      return { value, exact: false }
    }
  }
  return { value: series[series.length - 1].value, exact: step }
}

function niceStep(rough: number) {
  const exponent = Math.floor(Math.log10(rough))
  const fraction = rough / 10 ** exponent
  const nice = fraction < 1.5 ? 1 : fraction < 3 ? 2 : fraction < 7 ? 5 : 10
  return nice * 10 ** exponent
}

/** Rounded axis bounds and evenly spaced ticks covering min..max. */
export function niceScale(min: number, max: number, tickCount = 5) {
  let low = min
  let high = max
  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    low = 0
    high = 1
  }
  if (high - low < 1e-9) {
    const pad = Math.abs(low) * 0.05 || 1
    low -= pad
    high += pad
  }
  const step = niceStep((high - low) / Math.max(1, tickCount - 1))
  const decimals = Math.max(0, -Math.floor(Math.log10(step)))
  const round = (value: number) => Number(value.toFixed(decimals + 1))
  const niceMin = round(Math.floor(low / step) * step)
  const niceMax = round(Math.ceil(high / step) * step)
  const ticks: number[] = []
  for (let value = niceMin; value <= niceMax + step / 2; value += step) {
    ticks.push(round(value))
  }
  return { min: niceMin, max: niceMax, step, ticks, decimals }
}

const tickSteps = [
  { ms: 15 * MINUTE_MS, unit: 'minute' as const, count: 15 },
  { ms: 30 * MINUTE_MS, unit: 'minute' as const, count: 30 },
  { ms: HOUR_MS, unit: 'hour' as const, count: 1 },
  { ms: 3 * HOUR_MS, unit: 'hour' as const, count: 3 },
  { ms: 6 * HOUR_MS, unit: 'hour' as const, count: 6 },
  { ms: 12 * HOUR_MS, unit: 'hour' as const, count: 12 },
  { ms: DAY_MS, unit: 'day' as const, count: 1 },
  { ms: 2 * DAY_MS, unit: 'day' as const, count: 2 },
  { ms: 7 * DAY_MS, unit: 'day' as const, count: 7 },
  { ms: 14 * DAY_MS, unit: 'day' as const, count: 14 },
  { ms: 30 * DAY_MS, unit: 'month' as const, count: 1 },
  { ms: 91 * DAY_MS, unit: 'month' as const, count: 3 },
]

/** Local-time axis ticks with at most maxTicks labels. */
export function timeTicks(start: number, end: number, maxTicks = 7) {
  const span = Math.max(1, end - start)
  const step =
    tickSteps.find((candidate) => span / candidate.ms <= maxTicks) ??
    tickSteps[tickSteps.length - 1]
  const cursor = new Date(start)
  if (step.unit === 'minute') {
    cursor.setSeconds(0, 0)
    while (cursor.getMinutes() % step.count !== 0 || cursor.getTime() < start) {
      cursor.setMinutes(cursor.getMinutes() + 1)
    }
  } else if (step.unit === 'hour') {
    cursor.setMinutes(0, 0, 0)
    while (cursor.getHours() % step.count !== 0 || cursor.getTime() < start) {
      cursor.setHours(cursor.getHours() + 1)
    }
  } else if (step.unit === 'day') {
    cursor.setHours(0, 0, 0, 0)
    if (cursor.getTime() < start) cursor.setDate(cursor.getDate() + 1)
  } else {
    cursor.setHours(0, 0, 0, 0)
    cursor.setDate(1)
    if (cursor.getTime() < start) cursor.setMonth(cursor.getMonth() + 1)
  }
  const ticks: Array<{ at: number; label: string }> = []
  while (cursor.getTime() <= end && ticks.length < 60) {
    const at = cursor.getTime()
    const midnight = cursor.getHours() === 0 && cursor.getMinutes() === 0
    ticks.push({
      at,
      label:
        step.unit === 'month'
          ? formatMonth(cursor)
          : step.unit === 'day' || midnight
            ? formatDay(cursor)
            : step.unit === 'minute'
              ? formatTime(cursor)
              : formatHour(cursor),
    })
    if (step.unit === 'minute') cursor.setMinutes(cursor.getMinutes() + step.count)
    else if (step.unit === 'hour') cursor.setHours(cursor.getHours() + step.count)
    else if (step.unit === 'day') cursor.setDate(cursor.getDate() + step.count)
    else cursor.setMonth(cursor.getMonth() + step.count)
  }
  return ticks
}

/**
 * Assigns each label a row so labels in the same row don't overlap. Items
 * are centred on x; returns the row index for each item in input order.
 */
export function stackLabels(
  items: Array<{ x: number; width: number }>,
  maxRows: number,
  gap = 6,
) {
  const rowEnds: number[] = []
  const rows = new Array<number>(items.length).fill(0)
  items
    .map((item, index) => ({ ...item, index }))
    .sort((left, right) => left.x - right.x)
    .forEach((item) => {
      const start = item.x - item.width / 2
      let row = rowEnds.findIndex((end) => end + gap <= start)
      if (row === -1) {
        if (rowEnds.length < maxRows) {
          row = rowEnds.length
          rowEnds.push(Number.NEGATIVE_INFINITY)
        } else {
          row = rowEnds.indexOf(Math.min(...rowEnds))
        }
      }
      rowEnds[row] = item.x + item.width / 2
      rows[item.index] = row
    })
  return rows
}

/** Keeps a window inside the data extent when the extent is wide enough. */
export function clampWindow(
  window: { start: number; end: number },
  extent: { start: number; end: number },
) {
  const length = window.end - window.start
  if (length >= extent.end - extent.start) return { ...extent }
  if (window.start < extent.start) {
    return { start: extent.start, end: extent.start + length }
  }
  if (window.end > extent.end) {
    return { start: extent.end - length, end: extent.end }
  }
  return window
}

/** Where a time sits on a day axis: 1 on the day the wine started, 1.5 half a day later. */
export const daysIn = (startedAt: string, at: number) => 1 + (at - Date.parse(startedAt)) / DAY_MS

/** Whole days to mark along a day axis, at most maxTicks of them. */
export function dayTicks(min: number, max: number, maxTicks = 7) {
  const span = Math.max(1, max - min)
  const step = [1, 2, 3, 5, 7, 14, 28, 56].find((candidate) => span / candidate <= maxTicks) ?? Math.ceil(span / maxTicks)
  const ticks: number[] = []
  for (let day = Math.ceil(min / step) * step; day <= max; day += step) ticks.push(day)
  return ticks
}

export type CompareAxis = 'date' | 'day'

/**
 * One line per wine for one measurement, in the winery's unit. Along the date
 * each reading sits at its time; along the fermentation day, at the days since
 * the wine's fermentation started (its plan's start, else the batch's), so
 * wines started apart line up. As on a wine's own chart, a split-off wine
 * brings the readings from before the split.
 */
export function compareLines(input: {
  wines: Batch[]
  batches: Batch[]
  lineage: BatchLineage[]
  plans: FermentationPlan[]
  definition: Pick<AnalysisDefinition, 'id' | 'unit'>
  axis: CompareAxis
}) {
  return input.wines.map((batch) => {
    const startedAt = planForBatch(input.plans, batch.id)?.startedAt ?? batch.startedAt
    const points = metricSeries(readingsWithLineage(batch, input.batches, input.lineage), input.definition.id).map((point) => ({
      ...point,
      x: input.axis === 'day' ? daysIn(startedAt, point.at) : point.at,
      value: shownReading(input.definition, point.value),
    }))
    return { batch, points }
  })
}
