import { formatNumber } from '../../domain/format'
import { lotName } from '../../domain/inventory'
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  HOUR_MS,
  clampWindow,
  metricSeries,
  niceScale,
  planSeries,
  projectSeries,
  readingsWithLineage,
  stackLabels,
  targetSeries,
  timeTicks,
  valueAt,
  windowPresets,
  type SeriesPoint,
  type WindowPreset,
} from '../../domain/chart'
import { densityScale, fixed, fromSg, readingUnit, shownReading, wineryDensityUnit } from '../../domain/density'
import { formatDateTime } from '../../domain/domain'
import { downloadWorkbook } from '../../lib/download'
import { estimatedSugar, fermentationDay, planProgress, planStateLabels } from '../../domain/fermentation'
import { strings } from '../../strings'
import { Icon } from '../../ui/ui'
import type {
  AnalysisDefinition,
  Batch,
  BatchLineage,
  FermentationPlan,
  InventoryLot,
  TreatmentApplication,
} from '../../domain/types'
import './MeasurementChart.css'

type SeriesKey =
  | 'temperature'
  | 'target'
  | 'metric'
  | 'plan'
  | 'additions'
  | 'operations'

type RangeState =
  | { preset: 'all' }
  | { preset: Exclude<WindowPreset, 'all'> | 'custom'; start: number; end: number }

interface ChartMarker {
  at: number
  label: string
  detail: string
  tone: 'addition' | 'operation' | 'alert' | 'lineage'
}

const SNAP_TOLERANCE_MS = 30 * 60_000
/** How far past the first or last reading or event, in pixels, the pointer still shows its values. */
const HOVER_SLACK_PX = 16
const MIN_WINDOW_MS = HOUR_MS
/** Extra lab series each get their own scale and colour; more would be unreadable. */
const MAX_EXTRAS = 4
const REPORT_WIDTH = 720

const pad = (value: number) => String(value).padStart(2, '0')

function toTimeInput(ms: number) {
  const date = new Date(ms)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const formatAmount = (value: number) => formatNumber(value, 2)

function pointsAttribute(
  series: SeriesPoint[],
  x: (at: number) => number,
  y: (value: number) => number,
) {
  return series.map((point) => `${x(point.at)},${y(point.value)}`).join(' ')
}

export function MeasurementChart({
  applications,
  batch,
  batches,
  definitions,
  lineage,
  lots,
  now,
  onEditTarget,
  plan,
  variant = 'interactive',
}: {
  applications: TreatmentApplication[]
  batch: Batch
  batches: Batch[]
  definitions: AnalysisDefinition[]
  lineage: BatchLineage[]
  lots: InventoryLot[]
  now: number
  /** Makes the target under the chart a button that changes it. */
  onEditTarget?: () => void
  plan?: FermentationPlan
  variant?: 'interactive' | 'report'
}) {
  const isReport = variant === 'report'
  const wrapRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(REPORT_WIDTH)
  const [range, setRange] = useState<RangeState>({ preset: 'all' })
  const [hidden, setHidden] = useState<Set<SeriesKey>>(() => new Set())
  const [hoverAt, setHoverAt] = useState<number | null>(null)

  const readings = readingsWithLineage(batch, batches, lineage)
  const metricOptions = definitions.filter(
    (definition) =>
      !definition.hidden &&
      definition.id !== 'temperature' &&
      readings.some((reading) => reading.metricId === definition.id),
  )
  const [metricChoice, setMetricChoice] = useState('density')
  const metricDefinition =
    metricOptions.find((definition) => definition.id === metricChoice) ??
    metricOptions[0]
  const metricId = metricDefinition?.id ?? 'density'
  const [extraIds, setExtraIds] = useState<string[]>([])
  const extraOptions = metricOptions.filter((definition) => definition.id !== metricId)
  const extras = extraOptions
    .filter((definition) => extraIds.includes(definition.id))
    .slice(0, MAX_EXTRAS)
    .map((definition, index) => {
      const kept = metricSeries(readings, definition.id)
      return { definition, kept, series: projectSeries(kept, (value) => shownReading(definition, value)), tone: `extra-${index + 1}` }
    })
  const toggleExtra = (id: string) =>
    setExtraIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))

  const temperature = metricSeries(readings, 'temperature')
  // Densities are kept as SG, which the sugar estimate and the plan use; what's drawn and labelled is
  // in the winery's unit (#6).
  const density = densityScale(wineryDensityUnit(definitions))
  const metricKept = metricSeries(readings, metricId)
  const metric = metricDefinition ? projectSeries(metricKept, (value) => shownReading(metricDefinition, value)) : metricKept
  // A plan curve straight in SG bends a little in °Bx and °KMW, so it's drawn through points along it.
  const planCurve = projectSeries(metricId === 'density' ? planSeries(plan) : [], (value) => fromSg(value, density.unit), density.approximate ? 8 : 0)

  const additionMarkers: ChartMarker[] = applications
    .filter((application) => application.batchId === batch.id)
    .map((application) => {
      const lot = lots.find((item) => item.id === application.lotId)
      return {
        at: Date.parse(application.appliedAt),
        label: `${lot?.product ?? 'Treatment'} · ${formatAmount(
          application.dosage,
        )} ${application.dosageUnit}${application.ingredient ? ` ${application.ingredient}` : ''}`,
        detail: `${formatAmount(application.quantity)} ${application.unit}${
          lot ? ` from lot ${lotName(lot)}` : ''
        } · ${application.actor}`,
        tone: 'addition',
      }
    })
  const operationMarkers: ChartMarker[] = batch.events
    .filter(
      (event) =>
        event.kind === 'operation' ||
        event.kind === 'lineage' ||
        event.kind === 'alert',
    )
    .map((event) => ({
      at: Date.parse(event.occurredAt),
      label: event.title,
      detail: event.detail,
      tone:
        event.kind === 'alert'
          ? 'alert'
          : event.kind === 'lineage'
            ? 'lineage'
            : 'operation',
    }))
  const markers = { additions: additionMarkers, operations: operationMarkers }

  const recordTimes = [
    Date.parse(batch.startedAt),
    ...readings.map((reading) => Date.parse(reading.observedAt)),
    ...additionMarkers.map((marker) => marker.at),
    ...operationMarkers.map((marker) => marker.at),
  ].filter(Number.isFinite)
  // Window presets show the latest records; the plan may project past them.
  const latest =
    batch.status === 'active'
      ? Math.max(now, ...recordTimes)
      : Math.max(...recordTimes)

  const extent = (() => {
    const times = [latest, ...recordTimes, ...planCurve.map((point) => point.at)]
    let start = Math.min(...times)
    let end = Math.max(...times)
    if (end - start < 6 * HOUR_MS) {
      start = end - 6 * HOUR_MS
    }
    if (batch.status !== 'active') end += HOUR_MS
    return { start, end }
  })()

  const target = targetSeries(batch, plan, extent.start, extent.end)

  useEffect(() => {
    if (isReport) return
    const node = wrapRef.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(280, Math.round(entry.contentRect.width)))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [isReport])

  const view =
    isReport || range.preset === 'all'
      ? extent
      : clampWindow({ start: range.start, end: range.end }, extent)
  const span = Math.max(1, view.end - view.start)
  const visible = (key: SeriesKey) => isReport || !hidden.has(key)
  const inView = (at: number) => at >= view.start && at <= view.end

  const showTemperature = visible('temperature') && temperature.length > 0
  const showTarget = visible('target') && target.length > 0
  const showMetric = visible('metric') && metric.length > 0
  const showPlan = visible('plan') && planCurve.length > 1
  const viewAdditions = visible('additions')
    ? markers.additions.filter((marker) => inView(marker.at))
    : []
  const viewOperations = visible('operations')
    ? markers.operations.filter((marker) => inView(marker.at))
    : []
  const lanes = [
    visible('additions') && markers.additions.length > 0 ? 'additions' : null,
    visible('operations') && markers.operations.length > 0 ? 'operations' : null,
  ].filter(Boolean) as Array<'additions' | 'operations'>

  const compact = width < 520
  const leftAxis = showTemperature || showTarget
  const rightAxis = showMetric || showPlan
  const margin = {
    top: viewAdditions.length > 0 ? 48 : 24,
    left: leftAxis ? 38 : 12,
    right: rightAxis ? (metricDefinition && metricDefinition.decimals >= 3 ? 46 : 38) : 12,
  }
  const plotHeight = compact ? 170 : 210
  const plotTop = margin.top
  const plotBottom = plotTop + plotHeight
  const plotLeft = margin.left
  const plotRight = width - margin.right
  const plotWidth = Math.max(40, plotRight - plotLeft)
  const lanesTop = plotBottom + 26
  const laneHeight = 18
  const height = lanesTop + lanes.length * laneHeight + 6

  const x = (at: number) => plotLeft + ((at - view.start) / span) * plotWidth

  const inViewValues = (series: SeriesPoint[]) => {
    const values = series.filter((point) => inView(point.at)).map((point) => point.value)
    return values.length > 0 ? values : series.map((point) => point.value)
  }
  const leftValues = [
    ...(showTemperature ? inViewValues(temperature) : []),
    ...(showTarget ? inViewValues(target) : []),
  ]
  const leftScale = niceScale(
    leftValues.length ? Math.min(...leftValues) - 0.5 : 10,
    leftValues.length ? Math.max(...leftValues) + 0.5 : 30,
    5,
  )
  const rightValues = [
    ...(showMetric ? inViewValues(metric) : []),
    ...(showPlan ? inViewValues(planCurve) : []),
  ]
  const rightPad = metricDefinition?.decimals && metricDefinition.decimals >= 3 ? 0.002 : 0.05
  const rightScale = niceScale(
    rightValues.length ? Math.min(...rightValues) - rightPad : 0,
    rightValues.length ? Math.max(...rightValues) + rightPad : 1,
    5,
  )
  const yLeft = (value: number) =>
    plotBottom -
    ((value - leftScale.min) / Math.max(1e-9, leftScale.max - leftScale.min)) *
      plotHeight
  const yRight = (value: number) =>
    plotBottom -
    ((value - rightScale.min) / Math.max(1e-9, rightScale.max - rightScale.min)) *
      plotHeight
  const metricDecimals = metricDefinition?.decimals ?? 2
  const extraLines = (isReport ? [] : extras).map((extra) => {
    const values = inViewValues(extra.series)
    const scale = niceScale(Math.min(...values), Math.max(...values), 5)
    const y = (value: number) =>
      plotBottom - ((value - scale.min) / Math.max(1e-9, scale.max - scale.min)) * plotHeight
    return { ...extra, y }
  })

  const ticks = timeTicks(view.start, view.end, compact ? 4 : 7)

  const calloutRows = stackLabels(
    viewAdditions.map((marker) => ({
      x: x(marker.at),
      width: marker.label.length * 5.2 + 14,
    })),
    3,
  )

  const snapTimes = (() => {
    const times = new Set<number>()
    if (showTemperature) temperature.forEach((point) => times.add(point.at))
    if (showMetric) metric.forEach((point) => times.add(point.at))
    extraLines.forEach((extra) => extra.series.forEach((point) => times.add(point.at)))
    viewAdditions.forEach((marker) => times.add(marker.at))
    viewOperations.forEach((marker) => times.add(marker.at))
    return Array.from(times)
      .filter((at) => at >= view.start && at <= view.end)
      .sort((left, right) => left - right)
  })()

  const nearestSnap = (at: number) => {
    if (snapTimes.length === 0) return null
    return snapTimes.reduce((best, candidate) =>
      Math.abs(candidate - at) < Math.abs(best - at) ? candidate : best,
    )
  }

  /**
   * The reading or event nearest the pointer, while it's over the records.
   * Beyond them, as over the plan ahead, nothing shows, so the lines aren't covered.
   */
  const hoverFor = (at: number) => {
    const nearest = nearestSnap(at)
    if (nearest === null) return null
    const slack = (HOVER_SLACK_PX / plotWidth) * span
    return at < snapTimes[0] - slack || at > snapTimes[snapTimes.length - 1] + slack ? null : nearest
  }

  const activeHover = hoverAt !== null && inView(hoverAt) ? hoverAt : null

  const setWindow = (
    start: number,
    end: number,
    preset: Exclude<WindowPreset, 'all'> | 'custom' = 'custom',
  ) => {
    const next = clampWindow({ start, end }, extent)
    if (next.start <= extent.start && next.end >= extent.end) {
      setRange({ preset: 'all' })
    } else {
      setRange({ preset, start: next.start, end: next.end })
    }
    setHoverAt(null)
  }
  const currentPreset = range.preset
  const keepPreset = currentPreset === 'all' ? 'custom' : currentPreset
  const selectPreset = (preset: WindowPreset) => {
    if (preset === 'all') {
      setRange({ preset: 'all' })
      setHoverAt(null)
      return
    }
    // A preset longer than the records shows them all but stays selected.
    const length = windowPresets.find((item) => item.id === preset)!.ms
    const next = clampWindow({ start: latest - length, end: latest }, extent)
    setRange({ preset, start: next.start, end: next.end })
    setHoverAt(null)
  }
  const panWindow = (direction: -1 | 1) => ({
    start: view.start + (direction * span) / 2,
    end: view.end + (direction * span) / 2,
  })
  const zoomWindow = (factor: number) => {
    const center = (view.start + view.end) / 2
    const length = Math.min(
      extent.end - extent.start,
      Math.max(MIN_WINDOW_MS, span * factor),
    )
    return { start: center - length / 2, end: center + length / 2 }
  }
  const pan = (direction: -1 | 1) => {
    const next = panWindow(direction)
    setWindow(next.start, next.end, keepPreset)
  }
  const zoom = (factor: number) => {
    const next = zoomWindow(factor)
    setWindow(next.start, next.end)
  }
  // Buttons that can't move the window are disabled rather than doing nothing.
  const movesView = (window: { start: number; end: number }) => {
    const next = clampWindow(window, extent)
    return Math.abs(next.start - view.start) > 1000 || Math.abs(next.end - view.end) > 1000
  }

  const toggleSeries = (key: SeriesKey) =>
    setHidden((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const timeFromPointer = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const svgX = ((event.clientX - rect.left) / rect.width) * width
    return view.start + ((svgX - plotLeft) / plotWidth) * span
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (snapTimes.length === 0) return
    const index = activeHover === null ? -1 : snapTimes.indexOf(activeHover)
    let next: number | null | undefined
    if (event.key === 'ArrowRight') {
      next = snapTimes[index < 0 ? snapTimes.length - 1 : Math.min(snapTimes.length - 1, index + 1)]
    } else if (event.key === 'ArrowLeft') {
      next = snapTimes[index < 0 ? snapTimes.length - 1 : Math.max(0, index - 1)]
    } else if (event.key === 'Home') {
      next = snapTimes[0]
    } else if (event.key === 'End') {
      next = snapTimes[snapTimes.length - 1]
    } else if (event.key === 'Escape') {
      next = null
    } else {
      return
    }
    event.preventDefault()
    setHoverAt(next ?? null)
  }

  const progress = plan ? planProgress(plan, batch.observations, now) : null
  const latestDensity = metricSeries(readings, 'density').at(-1)
  const latestTemperature = temperature.at(-1)
  const finishedAt = batch.status === 'finished'
    ? Date.parse(
        batch.events.find((event) => event.title === 'Batch finished')
          ?.occurredAt ?? batch.updatedAt,
      )
    : now
  const dayLabel = plan
    ? `Fermentation day ${progress!.day}`
    : batch.status === 'active'
      ? `Day ${fermentationDay(batch.startedAt, now)}`
      : `${fermentationDay(batch.startedAt, finishedAt)} days`
  const stageName = plan ? plan.stages[progress!.stageIndex]?.name : undefined

  const exportReadings = () =>
    downloadWorkbook(
      `${batch.number}-readings.xlsx`,
      strings.exports.sheets.readings,
      readings.map((reading) => {
        const definition = definitions.find((item) => item.id === reading.metricId)
        return {
          Batch: batch.number,
          'Observed at': new Date(reading.observedAt),
          Measurement: definition?.name ?? reading.metricId,
          Value: definition ? shownReading(definition, reading.value) : reading.value,
          Unit: definition ? readingUnit(definition) : '',
          RecordedBy: reading.actor,
          InheritedFrom: reading.inheritedFrom ?? '',
        }
      }),
    )

  const hasData =
    readings.length > 0 || markers.additions.length > 0 || target.length > 0

  // The first density on record, from which the estimated sugar is worked out.
  const startDensity = readings
    .filter((reading) => reading.metricId === 'density')
    .reduce<{ at: number; value: number } | null>((first, reading) => {
      const at = Date.parse(reading.observedAt)
      return !first || at < first.at ? { at, value: reading.value } : first
    }, null)?.value

  const tooltipRows = (() => {
    if (activeHover === null) return []
    const rows: Array<{ key: string; label: string; value: string; tone: string }> = []
    /** Under a density, the sugar it suggests is left, as VinPilot's chart shows. */
    const addSugar = (id: string, result: { value: number } | null) => {
      if (id !== 'density' || !result || startDensity === undefined) return
      const sugar = estimatedSugar(result.value, startDensity, batch.startingSugarBrix)
      if (sugar !== null) rows.push({ key: 'sugar', label: strings.chart.sugar, value: strings.chart.sugarValue(sugar), tone: 'muted' })
    }
    const describe = (
      result: { value: number; exact: boolean } | null,
      decimals: number,
      unit: string,
    ) =>
      result
        ? `${result.exact ? '' : '≈ '}${fixed(result.value, decimals)}${unit ? ` ${unit}` : ''}`
        : null
    if (showTemperature) {
      const value = describe(valueAt(temperature, activeHover, SNAP_TOLERANCE_MS), 1, '°C')
      if (value) rows.push({ key: 'temperature', label: 'Temperature', value, tone: 'temperature' })
    }
    if (showTarget) {
      const value = describe(valueAt(target, activeHover, 0, true), 1, '°C')
      if (value) rows.push({ key: 'target', label: 'Target', value, tone: 'target' })
    }
    if (showMetric && metricDefinition) {
      const result = valueAt(metric, activeHover, SNAP_TOLERANCE_MS)
      const value = describe(result, metricDecimals, readingUnit(metricDefinition))
      if (value) rows.push({ key: 'metric', label: metricDefinition.name, value, tone: 'metric' })
      addSugar(metricDefinition.id, valueAt(metricKept, activeHover, SNAP_TOLERANCE_MS))
    }
    extraLines.forEach(({ definition, kept, series, tone }) => {
      const result = valueAt(series, activeHover, SNAP_TOLERANCE_MS)
      const value = describe(result, definition.decimals, readingUnit(definition))
      if (value) rows.push({ key: definition.id, label: definition.name, value, tone })
      addSugar(definition.id, valueAt(kept, activeHover, SNAP_TOLERANCE_MS))
    })
    if (showPlan) {
      const result = valueAt(planCurve, activeHover, 0)
      if (result) {
        rows.push({
          key: 'plan',
          label: 'Plan',
          value: `${fixed(result.value, density.decimals)} ${density.label}`,
          tone: 'plan',
        })
      }
    }
    const inherited = readings.find(
      (reading) =>
        reading.inheritedFrom &&
        Math.abs(Date.parse(reading.observedAt) - activeHover) <= SNAP_TOLERANCE_MS,
    )
    if (inherited) {
      rows.push({
        key: 'inherited',
        label: 'Recorded on',
        value: inherited.inheritedFrom!,
        tone: 'muted',
      })
    }
    ;[...viewAdditions, ...viewOperations]
      .filter((marker) => Math.abs(marker.at - activeHover) <= SNAP_TOLERANCE_MS)
      .forEach((marker, index) =>
        rows.push({
          key: `marker-${index}`,
          label: marker.label,
          value: marker.detail,
          tone: marker.tone,
        }),
      )
    return rows
  })()

  const legend: Array<{ key: SeriesKey; label: string; available: boolean }> = [
    { key: 'temperature', label: 'Temperature', available: temperature.length > 0 },
    { key: 'target', label: 'Target', available: target.length > 0 },
    {
      key: 'metric',
      label: metricDefinition?.name ?? 'Measurement',
      available: metric.length > 0,
    },
    { key: 'plan', label: 'Plan', available: planCurve.length > 1 },
    { key: 'additions', label: 'Additions', available: markers.additions.length > 0 },
    { key: 'operations', label: 'Operations', available: markers.operations.length > 0 },
  ]

  const targetText = batch.targetTemperatureC !== null ? `${batch.targetTemperatureC.toFixed(1)} °C` : null

  const hoverX = activeHover === null ? null : x(activeHover)
  const tooltipLeft =
    hoverX === null ? 0 : hoverX > width * 0.6 ? undefined : Math.min(width - 190, hoverX + 12)
  const tooltipRight =
    hoverX !== null && hoverX > width * 0.6 ? Math.max(4, width - hoverX + 12) : undefined
  const clipId = `mc-clip-${batch.id}-${variant}`

  return (
    <div className={`mc ${isReport ? 'mc-report' : ''}`}>
      {!isReport && (
        <div className="mc-toolbar">
          <div className="mc-series" role="group" aria-label="Chart series">
            {legend
              .filter((item) => item.available)
              .map((item) => (
                <button
                  aria-pressed={!hidden.has(item.key)}
                  className={`mc-chip ${item.key}`}
                  key={item.key}
                  onClick={() => toggleSeries(item.key)}
                  type="button"
                >
                  <span aria-hidden="true" />
                  {item.label}
                </button>
              ))}
            {metricOptions.length > 1 && (
              <label className="mc-metric-select">
                <span>Right axis</span>
                <select
                  onChange={(event) => setMetricChoice(event.target.value)}
                  value={metricId}
                >
                  {metricOptions.map((definition) => (
                    <option key={definition.id} value={definition.id}>
                      {definition.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {extraOptions.length > 0 && (
            <div aria-label={strings.chart.alsoShow} className="mc-series mc-extras" role="group">
              <span className="mc-extras-label">{strings.chart.alsoShow}</span>
              {extraOptions.map((definition) => {
                const shown = extras.find((extra) => extra.definition.id === definition.id)
                return (
                  <button
                    aria-pressed={Boolean(shown)}
                    className={`mc-chip ${shown?.tone ?? 'extra'}`}
                    disabled={!shown && extras.length >= MAX_EXTRAS}
                    key={definition.id}
                    onClick={() => toggleExtra(definition.id)}
                    title={!shown && extras.length >= MAX_EXTRAS ? strings.chart.extraLimit : undefined}
                    type="button"
                  >
                    <span aria-hidden="true" />
                    {definition.name}
                  </button>
                )
              })}
            </div>
          )}
          <div className="mc-time">
            <label>
              From
              <input
                aria-label={strings.chart.start}
                max={toTimeInput(view.end)}
                min={toTimeInput(extent.start)}
                onChange={(event) => {
                  const start = Date.parse(event.target.value)
                  if (Number.isNaN(start)) return
                  setWindow(start, Math.max(view.end, start + MIN_WINDOW_MS))
                }}
                type="datetime-local"
                value={toTimeInput(view.start)}
              />
            </label>
            <label>
              To
              <input
                aria-label={strings.chart.end}
                max={toTimeInput(extent.end)}
                min={toTimeInput(view.start)}
                onChange={(event) => {
                  const end = Date.parse(event.target.value)
                  if (Number.isNaN(end)) return
                  setWindow(Math.min(view.start, end - MIN_WINDOW_MS), end)
                }}
                type="datetime-local"
                value={toTimeInput(view.end)}
              />
            </label>
            <div className="quick-range" role="group" aria-label="Chart window">
              {[...windowPresets, { id: 'all' as const, label: 'All', ms: 0 }].map(
                (preset) => (
                  <button
                    aria-pressed={currentPreset === preset.id}
                    className={currentPreset === preset.id ? 'active' : undefined}
                    key={preset.id}
                    onClick={() => selectPreset(preset.id)}
                    type="button"
                  >
                    {preset.label}
                  </button>
                ),
              )}
            </div>
            <div className="mc-nav" role="group" aria-label="Move the chart window">
              <button
                aria-label="Jump to start"
                disabled={!movesView({ start: extent.start, end: extent.start + span })}
                onClick={() => setWindow(extent.start, extent.start + span, keepPreset)}
                title="Jump to start"
                type="button"
              >
                <Icon name="first" size={14} />
              </button>
              <button aria-label="Earlier" disabled={!movesView(panWindow(-1))} onClick={() => pan(-1)} title="Earlier" type="button">
                <Icon name="chevron-left" size={14} />
              </button>
              <button aria-label="Later" disabled={!movesView(panWindow(1))} onClick={() => pan(1)} title="Later" type="button">
                <Icon name="chevron-right" size={14} />
              </button>
              <button
                aria-label="Jump to latest"
                disabled={!movesView({ start: latest - span, end: latest })}
                onClick={() => setWindow(latest - span, latest, keepPreset)}
                title="Jump to latest"
                type="button"
              >
                <Icon name="last" size={14} />
              </button>
              <button aria-label="Zoom in" disabled={!movesView(zoomWindow(0.5))} onClick={() => zoom(0.5)} title="Zoom in" type="button">
                <Icon name="zoom-in" size={14} />
              </button>
              <button aria-label="Zoom out" disabled={!movesView(zoomWindow(2))} onClick={() => zoom(2)} title="Zoom out" type="button">
                <Icon name="zoom-out" size={14} />
              </button>
              <button aria-label={strings.exports.readings} onClick={exportReadings} title={strings.exports.readings} type="button">
                <Icon name="download" size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {!hasData ? (
        <p className="mc-empty">
          No readings yet. Record a density or temperature reading to start
          the chart.
        </p>
      ) : (
        <div
          aria-describedby={isReport ? undefined : `${clipId}-tooltip`}
          aria-label="Measurement chart. Use the left and right arrow keys to step through readings and events."
          aria-roledescription={isReport ? undefined : 'interactive chart'}
          className="mc-canvas"
          onKeyDown={isReport ? undefined : handleKeyDown}
          ref={wrapRef}
          role={isReport ? undefined : 'group'}
          tabIndex={isReport ? undefined : 0}
        >
          <svg
            aria-label={`${batch.number} measurements from ${formatDateTime(
              new Date(view.start).toISOString(),
            )} to ${formatDateTime(new Date(view.end).toISOString())}`}
            height={height}
            onPointerDown={(event) => {
              if (!isReport) setHoverAt(hoverFor(timeFromPointer(event)))
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') setHoverAt(null)
            }}
            onPointerMove={(event) => {
              if (!isReport) setHoverAt(hoverFor(timeFromPointer(event)))
            }}
            role="img"
            viewBox={`0 0 ${width} ${height}`}
            width={width}
          >
            <defs>
              <clipPath id={clipId}>
                <rect height={plotHeight + 2} width={plotWidth} x={plotLeft} y={plotTop - 1} />
              </clipPath>
            </defs>

            {(leftAxis ? leftScale.ticks : rightScale.ticks).map((tick) => {
              const y = leftAxis ? yLeft(tick) : yRight(tick)
              return (
                <line className="mc-grid" key={`h-${tick}`} x1={plotLeft} x2={plotRight} y1={y} y2={y} />
              )
            })}
            {ticks.map((tick) => (
              <g key={`t-${tick.at}`}>
                <line className="mc-grid vertical" x1={x(tick.at)} x2={x(tick.at)} y1={plotTop} y2={plotBottom} />
                <text className="mc-axis-label" textAnchor="middle" x={x(tick.at)} y={plotBottom + 14}>
                  {tick.label}
                </text>
              </g>
            ))}
            {leftAxis &&
              leftScale.ticks.map((tick) => (
                <text className="mc-axis-label temperature" key={`l-${tick}`} textAnchor="end" x={plotLeft - 5} y={yLeft(tick) + 3}>
                  {tick.toFixed(leftScale.decimals)}
                </text>
              ))}
            {rightAxis &&
              rightScale.ticks.map((tick) => (
                <text className="mc-axis-label metric" key={`r-${tick}`} textAnchor="start" x={plotRight + 5} y={yRight(tick) + 3}>
                  {tick.toFixed(Math.max(rightScale.decimals, Math.min(metricDecimals, 3)))}
                </text>
              ))}
            {leftAxis && (
              <text className="mc-axis-unit temperature" x={plotLeft - 5} textAnchor="end" y={plotTop - 10}>
                °C
              </text>
            )}
            {rightAxis && metricDefinition && (
              <text className="mc-axis-unit metric" x={plotRight + 5} y={plotTop - 10}>
                {readingUnit(metricDefinition)}
              </text>
            )}

            <g clipPath={`url(#${clipId})`}>
              {showTarget && (
                <path
                  className="mc-line target"
                  d={target
                    .map((point, index) =>
                      index === 0 || point.breakBefore
                        ? `M${x(point.at)},${yLeft(point.value)}`
                        : `H${x(point.at)}V${yLeft(point.value)}`,
                    )
                    .join('')}
                />
              )}
              {showPlan && (
                <polyline className="mc-line plan" points={pointsAttribute(planCurve, x, yRight)} />
              )}
              {showTemperature && (
                <>
                  <polyline className="mc-line temperature" points={pointsAttribute(temperature, x, yLeft)} />
                  {temperature.filter((point) => inView(point.at)).map((point) => (
                    <circle
                      className={`mc-dot temperature ${point.inheritedFrom ? 'inherited' : ''}`}
                      cx={x(point.at)}
                      cy={yLeft(point.value)}
                      key={`temp-${point.at}`}
                      r={2.6}
                    />
                  ))}
                </>
              )}
              {showMetric && (
                <>
                  <polyline className="mc-line metric" points={pointsAttribute(metric, x, yRight)} />
                  {metric.filter((point) => inView(point.at)).map((point) => (
                    <circle
                      className={`mc-dot metric ${point.inheritedFrom ? 'inherited' : ''}`}
                      cx={x(point.at)}
                      cy={yRight(point.value)}
                      key={`metric-${point.at}`}
                      r={2.8}
                    />
                  ))}
                </>
              )}
              {extraLines.map(({ definition, series, tone, y }) => (
                <g key={definition.id}>
                  <polyline className={`mc-line ${tone}`} points={pointsAttribute(series, x, y)} />
                  {series.filter((point) => inView(point.at)).map((point) => (
                    <circle
                      className={`mc-dot ${tone} ${point.inheritedFrom ? 'inherited' : ''}`}
                      cx={x(point.at)}
                      cy={y(point.value)}
                      key={`${definition.id}-${point.at}`}
                      r={2.6}
                    />
                  ))}
                </g>
              ))}
            </g>

            {viewAdditions.map((marker, index) => {
              const markerX = x(marker.at)
              const onCurve = showMetric ? valueAt(metric, marker.at, SNAP_TOLERANCE_MS) : null
              const markerY = onCurve ? yRight(onCurve.value) : plotTop
              const labelY = 6 + calloutRows[index] * 12
              const labelWidth = marker.label.length * 5.2 + 14
              const labelX = Math.min(
                width - labelWidth / 2 - 2,
                Math.max(labelWidth / 2 + 2, markerX),
              )
              const laneIndex = lanes.indexOf('additions')
              return (
                <g className="mc-callout" key={`add-${marker.at}-${index}`}>
                  <line className="mc-leader" x1={labelX} x2={markerX} y1={labelY + 10} y2={markerY} />
                  {laneIndex >= 0 && (
                    <line
                      className="mc-drop"
                      x1={markerX}
                      x2={markerX}
                      y1={markerY}
                      y2={lanesTop + laneIndex * laneHeight + 4}
                    />
                  )}
                  <rect className="mc-callout-pill" height={11} rx={5.5} width={labelWidth} x={labelX - labelWidth / 2} y={labelY} />
                  <text className="mc-callout-text" textAnchor="middle" x={labelX} y={labelY + 8}>
                    {marker.label}
                  </text>
                  <circle className="mc-callout-dot" cx={markerX} cy={markerY} r={4} />
                </g>
              )
            })}

            {lanes.map((lane, laneIndex) => {
              const laneY = lanesTop + laneIndex * laneHeight
              const laneMarkers = lane === 'additions' ? viewAdditions : viewOperations
              return (
                <g className={`mc-lane ${lane}`} key={lane}>
                  <line className="mc-lane-rule" x1={plotLeft} x2={plotRight} y1={laneY + laneHeight - 2} y2={laneY + laneHeight - 2} />
                  <text className="mc-lane-label" x={plotLeft - 5} textAnchor="end" y={laneY + 11}>
                    {lane === 'additions' ? 'Add.' : 'Ops'}
                  </text>
                  {laneMarkers.map((marker, index) =>
                    lane === 'additions' ? (
                      <rect
                        className="mc-lane-mark addition"
                        height={11}
                        key={`la-${marker.at}-${index}`}
                        width={5}
                        x={x(marker.at) - 2.5}
                        y={laneY + 3}
                      >
                        <title>{`${marker.label} · ${marker.detail}`}</title>
                      </rect>
                    ) : (
                      <path
                        className={`mc-lane-mark ${marker.tone}`}
                        d={`M${x(marker.at)},${laneY + 2}l5,6.5l-5,6.5l-5,-6.5Z`}
                        key={`lo-${marker.at}-${index}`}
                      >
                        <title>{`${marker.label} · ${marker.detail}`}</title>
                      </path>
                    ),
                  )}
                </g>
              )
            })}

            {batch.status === 'active' &&
              inView(now) &&
              extent.end - now > HOUR_MS && (
                <g className="mc-now">
                  <line x1={x(now)} x2={x(now)} y1={plotTop} y2={plotBottom} />
                  <text textAnchor="middle" x={x(now)} y={plotTop - 3}>
                    Now
                  </text>
                </g>
              )}

            {hoverX !== null && (
              <line className="mc-crosshair" x1={hoverX} x2={hoverX} y1={plotTop} y2={lanesTop + lanes.length * laneHeight} />
            )}
          </svg>
          {!isReport && (
            <div
              aria-live="polite"
              className={`mc-tooltip ${activeHover === null ? 'is-hidden' : ''}`}
              id={`${clipId}-tooltip`}
              role="status"
              style={{ left: tooltipLeft, right: tooltipRight, top: plotTop + 6 }}
            >
              {activeHover !== null && (
                <>
                  <strong>
                    {formatDateTime(new Date(activeHover).toISOString())} · day{' '}
                    {fermentationDay(plan?.startedAt ?? batch.startedAt, activeHover)}
                  </strong>
                  {tooltipRows.map((row) => (
                    <span className={`mc-tooltip-row ${row.tone}`} key={row.key}>
                      <i aria-hidden="true" />
                      <b>{row.label}</b>
                      <em>{row.value}</em>
                    </span>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      )}

      <dl className="mc-summary" aria-label="Fermentation summary">
        <div>
          <dt>{plan ? 'Fermentation' : 'In cellar'}</dt>
          <dd>{dayLabel}</dd>
        </div>
        <div>
          <dt>Density</dt>
          <dd>{latestDensity ? density.format(latestDensity.value) : '—'}</dd>
        </div>
        <div>
          <dt>Temperature</dt>
          <dd>{latestTemperature ? `${latestTemperature.value.toFixed(1)} °C` : '—'}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>
            {onEditTarget && !isReport ? (
              <button
                aria-label={targetText ? strings.targets.change(targetText) : strings.targets.add}
                className="mc-summary-edit"
                onClick={onEditTarget}
                type="button"
              >
                {targetText ?? strings.targets.none}
              </button>
            ) : (
              targetText ?? '—'
            )}
          </dd>
        </div>
        <div>
          <dt>Additions</dt>
          <dd>{markers.additions.length}</dd>
        </div>
        <div className="mc-summary-status">
          <dt>{stageName ? `Stage · ${stageName}` : 'Plan'}</dt>
          <dd>
            <span className={`plan-chip ${progress?.state ?? 'none'}`}>
              {progress ? planStateLabels[progress.state] : 'No plan'}
              {progress?.state === 'behind' && progress.actual !== null && progress.expected !== null
                ? ` · ${density.gap(progress.actual, progress.expected)} ${density.label}`
                : ''}
            </span>
          </dd>
        </div>
      </dl>
    </div>
  )
}
