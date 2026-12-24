import { useEffect, useRef, useState } from 'react'
import { compareLines, dayTicks, HOUR_MS, niceScale, readingsWithLineage, timeTicks, type CompareAxis } from '../../domain/chart'
import { fixed, readingUnit } from '../../domain/density'
import { formatDateTime, vesselLabel } from '../../domain/domain'
import type { AnalysisDefinition } from '../../domain/types'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { cx } from '../../ui/cx'
import { Dialog } from '../../ui/Dialog'
import { Field } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Select } from '../../ui/Input'
import { Note } from '../../ui/Note'
import styles from './CompareChart.module.css'

const t = strings.chart.compare
/** Lines are told apart by colour, so as many wines show at once as there are colours. */
const COLOURS = 8
const margin = { top: 20, right: 16, bottom: 28, left: 52 }

interface Line {
  id: string
  label: string
  colour: number
  points: Array<{ at: number; x: number; value: number }>
}

function Chart({ axis, definition, lines }: { axis: CompareAxis; definition: AnalysisDefinition; lines: Line[] }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  useEffect(() => {
    const element = wrapRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const compact = width < 520
  const height = compact ? 220 : 300
  const points = lines.flatMap((line) => line.points)
  let xMin = Math.min(...points.map((point) => point.x))
  let xMax = Math.max(...points.map((point) => point.x))
  if (xMax - xMin < 1e-9) {
    const pad = axis === 'day' ? 0.5 : 12 * HOUR_MS
    xMin -= pad
    xMax += pad
  }
  const yScale = niceScale(Math.min(...points.map((point) => point.value)), Math.max(...points.map((point) => point.value)), 5)
  const plotLeft = margin.left
  const plotRight = width - margin.right
  const plotTop = margin.top
  const plotBottom = height - margin.bottom
  const x = (value: number) => plotLeft + ((value - xMin) / (xMax - xMin)) * (plotRight - plotLeft)
  const y = (value: number) => plotBottom - ((value - yScale.min) / Math.max(1e-9, yScale.max - yScale.min)) * (plotBottom - plotTop)
  const xTicks = axis === 'day' ? dayTicks(xMin, xMax, compact ? 4 : 7).map((day) => ({ at: day, label: t.day(day) })) : timeTicks(xMin, xMax, compact ? 4 : 7)
  const decimals = Math.max(yScale.decimals, Math.min(definition.decimals, 3))
  const unit = readingUnit(definition)
  const when = (point: Line['points'][number]) => {
    const time = formatDateTime(new Date(point.at).toISOString())
    return axis === 'day' ? `${t.day(Math.floor(point.x))}, ${time}` : time
  }
  return (
    <div className={styles.canvas} ref={wrapRef}>
      <svg aria-label={t.label(definition.name, lines.length)} height={height} role="img" viewBox={`0 0 ${width} ${height}`} width={width}>
        {yScale.ticks.map((tick) => (
          <g key={`y-${tick}`}>
            <line className={styles.grid} x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} />
            <text className={styles.axis} textAnchor="end" x={plotLeft - 6} y={y(tick) + 3}>
              {tick.toFixed(decimals)}
            </text>
          </g>
        ))}
        {unit && (
          <text className={styles.unit} textAnchor="end" x={plotLeft - 6} y={plotTop - 9}>
            {unit}
          </text>
        )}
        {xTicks.map((tick) => (
          <g key={`x-${tick.at}`}>
            <line className={cx(styles.grid, styles.vertical)} x1={x(tick.at)} x2={x(tick.at)} y1={plotTop} y2={plotBottom} />
            <text className={styles.axis} textAnchor="middle" x={x(tick.at)} y={plotBottom + 17}>
              {tick.label}
            </text>
          </g>
        ))}
        {lines.map((line) => (
          <g className={styles[`colour${line.colour + 1}`]} key={line.id}>
            <polyline className={styles.line} points={line.points.map((point) => `${x(point.x)},${y(point.value)}`).join(' ')} />
            {line.points.map((point) => (
              <circle className={styles.dot} cx={x(point.x)} cy={y(point.value)} key={point.at} r={3}>
                <title>{t.point(line.label, when(point), `${fixed(point.value, definition.decimals)} ${unit}`.trim())}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
    </div>
  )
}

/**
 * Several wines' readings of one measurement on one chart, a line each, to
 * see which is ahead or lagging. Along the fermentation day, wines started on
 * different days line up. Wines are hidden and shown from the legend.
 */
export function CompareDialog({ batchIds, eyebrow, metricId, onClose }: { batchIds: string[]; eyebrow?: string; metricId?: string; onClose: () => void }) {
  const { state } = useWinery().data
  const wines = batchIds.flatMap((id) => state.batches.filter((batch) => batch.id === id))
  const readings = wines.flatMap((wine) => readingsWithLineage(wine, state.batches, state.lineage))
  const measured = state.analysisDefinitions.filter((definition) => !definition.hidden && readings.some((reading) => reading.metricId === definition.id))
  const [chosenId, setChosenId] = useState(() => [metricId, 'density'].find((id) => measured.some((definition) => definition.id === id)) ?? measured[0]?.id)
  const definition = measured.find((item) => item.id === chosenId) ?? measured[0]
  const [axis, setAxis] = useState<CompareAxis>('date')
  // A shown wine keeps its colour while others are hidden or shown.
  const [colours, setColours] = useState<Record<string, number>>(() => Object.fromEntries(wines.slice(0, COLOURS).map((wine, index) => [wine.id, index])))
  const full = Object.keys(colours).length >= COLOURS
  const toggle = (id: string) =>
    setColours((current) => {
      if (current[id] !== undefined) return Object.fromEntries(Object.entries(current).filter(([key]) => key !== id))
      const used = Object.values(current)
      const free = Array.from({ length: COLOURS }, (_, index) => index).find((index) => !used.includes(index))
      return free === undefined ? current : { ...current, [id]: free }
    })
  const label = (wine: (typeof wines)[number]) => {
    const vessel = state.vessels.find((item) => item.id === wine.vesselId)
    return vessel ? `${vesselLabel(vessel)} · ${wine.number}` : wine.number
  }
  const lines = definition ? compareLines({ wines, batches: state.batches, lineage: state.lineage, plans: state.fermentationPlans, definition, axis }) : []
  const shown: Line[] = lines.flatMap(({ batch, points }) =>
    colours[batch.id] === undefined || points.length === 0 ? [] : [{ id: batch.id, label: label(batch), colour: colours[batch.id], points }],
  )
  return (
    <Dialog eyebrow={eyebrow ?? t.eyebrow} onClose={onClose} size="wide" title={t.title(wines.length)}>
      {definition ? (
        <div className={styles.body}>
          <FormGrid>
            <Field label={t.measurement}>
              <Select onChange={(event) => setChosenId(event.target.value)} value={definition.id}>
                {measured.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t.along}>
              <Select onChange={(event) => setAxis(event.target.value as CompareAxis)} value={axis}>
                <option value="date">{t.axis.date}</option>
                <option value="day">{t.axis.day}</option>
              </Select>
            </Field>
          </FormGrid>
          <div className={styles.legend}>
            {lines.map(({ batch, points }) => {
              const colour = colours[batch.id]
              const last = points.at(-1)
              return (
                <button
                  aria-pressed={colour !== undefined}
                  className={cx(styles.chip, colour !== undefined && styles[`colour${colour + 1}`])}
                  disabled={colour === undefined && full}
                  key={batch.id}
                  onClick={() => toggle(batch.id)}
                  type="button"
                >
                  <span aria-hidden="true" className={styles.swatch} />
                  <b>{label(batch)}</b>
                  <small>{last ? `${fixed(last.value, definition.decimals)} ${readingUnit(definition)}`.trim() : t.noReading}</small>
                </button>
              )
            })}
          </div>
          {wines.length > COLOURS && <small className={styles.hint}>{t.limit(COLOURS)}</small>}
          {shown.length > 0 ? <Chart axis={axis} definition={definition} lines={shown} /> : <Note>{t.noneShown(definition.name)}</Note>}
        </div>
      ) : (
        <Note>{t.noMeasurements}</Note>
      )}
    </Dialog>
  )
}
