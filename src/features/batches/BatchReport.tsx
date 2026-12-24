import { densityScale, fixed, readingUnit, shownReading, startingSugarText, wineryDensityUnit } from '../../domain/density'
import { formatNumber } from '../../domain/format'
import { lotLabel } from '../../domain/inventory'
import { useEffect } from 'react'
import { MeasurementChart } from '../measurements/MeasurementChart'
import {
  currentActor,
  formatDate,
  formatDateTime,
  formatVolume,
  isOrderFor,
  workOrderStatus,
} from '../../domain/domain'
import { planProgress, planStateLabels, stageEndDensity } from '../../domain/fermentation'
import { describePackaging, finishedAt } from '../../domain/packaging'
import { additionUnit, doseText, measuresIngredient } from '../../domain/dosage'
import { Icon, ModalFrame } from '../../ui/ui'
import { strings } from '../../strings'
import type {
  AnalysisDefinition,
  Batch,
  BatchLineage,
  FermentationPlan,
  InventoryLot,
  TreatmentApplication,
  TreatmentProduct,
  Vessel,
  WorkOrder,
} from '../../domain/types'
import './BatchReport.css'

const byTime = <T,>(read: (item: T) => string) => (left: T, right: T) =>
  Date.parse(read(left)) - Date.parse(read(right))

const amount = (value: number) => formatNumber(value, 2)

export function BatchReport({
  applications,
  batch,
  batches,
  definitions,
  lineage,
  lots,
  now,
  onClose,
  plan,
  products,
  vessel,
  wineryName,
  workOrders,
}: {
  applications: TreatmentApplication[]
  batch: Batch
  batches: Batch[]
  definitions: AnalysisDefinition[]
  lineage: BatchLineage[]
  lots: InventoryLot[]
  now: number
  onClose: () => void
  plan?: FermentationPlan
  products: TreatmentProduct[]
  vessel?: Vessel
  wineryName: string
  workOrders: WorkOrder[]
}) {
  useEffect(() => {
    document.body.classList.add('printing-report')
    return () => document.body.classList.remove('printing-report')
  }, [])

  const treatments = applications
    .filter((application) => application.batchId === batch.id)
    .sort(byTime((application) => application.appliedAt))
  const totals = new Map<string, { quantity: number; unit: string }>()
  treatments.forEach((application) => {
    const lot = lots.find((item) => item.id === application.lotId)
    const key = lot?.product ?? 'Unknown product'
    const current = totals.get(key)
    totals.set(key, {
      quantity: (current?.quantity ?? 0) + application.quantity,
      unit: application.unit,
    })
  })
  const sources = lineage.filter((edge) => edge.targetBatchId === batch.id)
  const sourceTotal = sources.reduce((sum, edge) => sum + edge.volumeL, 0)
  const outputs = lineage.filter((edge) => edge.sourceBatchId === batch.id)
  const numberOf = (id: string) =>
    batches.find((item) => item.id === id)?.number ?? 'Unknown batch'
  // Densities are kept as SG and read in the winery's unit (#6).
  const density = densityScale(wineryDensityUnit(definitions))
  const labDefinitions = new Map(
    definitions
      .filter((definition) => definition.group === 'analysis')
      .map((definition) => [definition.id, definition]),
  )
  const labReadings = batch.observations
    .filter((observation) => labDefinitions.has(observation.metricId))
    .sort(byTime((observation) => observation.observedAt))
  const measurementCount = batch.observations.length - labReadings.length
  const batchOrders = workOrders
    .filter((order) => isOrderFor(order, batch.id))
    .sort(byTime((order) => order.scheduledAt))
  const events = [...batch.events].sort(byTime((event) => event.occurredAt))
  const progress = plan ? planProgress(plan, batch.observations, now) : null
  const finishedOn = finishedAt(batch)
  const finished = batch.status === 'finished'
  const f = strings.batches.finish

  return (
    <ModalFrame
      className="report-backdrop"
      eyebrow={`${batch.number} · BATCH REPORT`}
      onClose={onClose}
      title="Batch report"
      wide
    >
      <div className="report-toolbar">
        <span>Use your browser's print dialog to print or save as PDF.</span>
        <button className="primary-button" onClick={() => window.print()} type="button">
          <Icon name="print" size={15} />
          {strings.print.button}
        </button>
      </div>
      <article className="batch-report">
        <header className="report-header">
          <div>
            <p>{wineryName} · Batch report</p>
            <h1>{batch.number}</h1>
            <span>
              {batch.variety} · {batch.designation}
            </span>
          </div>
          <dl>
            <div>
              <dt>Generated</dt>
              <dd>{formatDateTime(new Date(now).toISOString())}</dd>
            </div>
            <div>
              <dt>By</dt>
              <dd>{currentActor()}</dd>
            </div>
          </dl>
        </header>

        <section className="report-facts">
          {[
            ['Status', batch.status === 'active' ? 'Active' : 'Finished'],
            // A finished batch gives the tank it was last in.
            finished
              ? [strings.batches.columns.lastTank, vessel?.name ?? '—']
              : ['Tank', vessel?.name ?? strings.batches.waiting.notInTank],
            ['Category', batch.category],
            ['Vintage', String(batch.productionYear)],
            ['Quality grade', batch.qualityGrade],
            ['Starting sugar', batch.startingSugarBrix === null ? '—' : startingSugarText(batch.startingSugarBrix, density.unit)],
            ['Started', formatDate(batch.startedAt)],
            ['Finished', finishedOn ? formatDate(finishedOn) : '—'],
            ['Starting volume', formatVolume(batch.initialVolumeL)],
            [finished ? f.volumeAt : 'Current volume', formatVolume(batch.currentVolumeL)],
            ['Recorded loss', formatVolume(batch.lossVolumeL)],
            ...(batch.finish
              ? [
                  [strings.batches.columns.packaged, describePackaging(batch) ?? '—'],
                  [strings.batches.columns.lot, batch.finish.lot ?? '—'],
                  [f.lost, formatVolume(batch.finish.lossL)],
                ]
              : []),
            ['Treatments', String(treatments.length)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </section>

        <section className="report-section">
          <h2>Fermentation curve</h2>
          <MeasurementChart
            applications={applications}
            batch={batch}
            batches={batches}
            definitions={definitions}
            lineage={lineage}
            lots={lots}
            now={now}
            plan={plan}
            variant="report"
          />
        </section>

        {plan && progress && (
          <section className="report-section">
            <h2>
              Fermentation plan · {plan.name}{' '}
              <span className={`plan-chip ${progress.state}`}>
                {planStateLabels[progress.state]}
              </span>
            </h2>
            <p className="report-note">
              Started {formatDateTime(plan.startedAt)} at {density.format(plan.startDensity)} ·
              ends at {density.format(plan.endDensity)} · behind after a{' '}
              {density.approximate ? '≈ ' : ''}
              {density.differenceText(plan.toleranceSg)} {density.label} lag · work to {plan.assignee}
            </p>
            <table className="report-table">
              <thead>
                <tr>
                  <th>Stage</th>
                  <th>Density range ({density.label})</th>
                  <th>Days</th>
                  <th>Target</th>
                  <th>Planned additions</th>
                  <th>Reached</th>
                </tr>
              </thead>
              <tbody>
                {plan.stages.map((stage, index) => (
                  <tr key={stage.id}>
                    <td>{stage.name}</td>
                    <td>
                      {stage.startsAtDensity === null
                        ? 'Start'
                        : density.text(stage.startsAtDensity)}{' '}
                      → {density.text(stageEndDensity(plan, index))}
                    </td>
                    <td>{stage.expectedDays}</td>
                    <td>
                      {stage.targetTemperatureC !== null
                        ? `${stage.targetTemperatureC} °C`
                        : '—'}
                    </td>
                    <td>
                      {stage.additions
                        .map((addition) => {
                          const product = products.find(
                            (item) => item.id === addition.productId,
                          )
                          if (!product) return `Unknown ${addition.dosage}`
                          return `${product.name} ${doseText(
                            addition.dosage,
                            additionUnit(addition, product),
                            measuresIngredient(product) ? product.ingredient : null,
                          )}`
                        })
                        .join(', ') || '—'}
                    </td>
                    <td>
                      {stage.reachedAt
                        ? stage.passedAtStart
                          ? 'Before plan start'
                          : formatDateTime(stage.reachedAt)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="report-section">
          <h2>Treatments</h2>
          {treatments.length === 0 ? (
            <p className="report-note">No treatments recorded.</p>
          ) : (
            <>
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Product</th>
                    <th>Lot</th>
                    <th>Dosage</th>
                    <th>Quantity</th>
                    <th>By</th>
                    <th>Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {treatments.map((application) => {
                    const lot = lots.find((item) => item.id === application.lotId)
                    return (
                      <tr key={application.id}>
                        <td>{formatDateTime(application.appliedAt)}</td>
                        <td>{lot?.product ?? 'Unknown product'}</td>
                        <td>{lot ? lotLabel(lot) : '—'}</td>
                        <td>
                          {amount(application.dosage)} {application.dosageUnit}
                          {application.ingredient ? ` ${application.ingredient}` : ''}
                        </td>
                        <td>
                          {amount(application.quantity)} {application.unit}
                        </td>
                        <td>{application.actor}</td>
                        <td>{application.comment || '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <p className="report-note">
                Totals:{' '}
                {Array.from(totals.entries())
                  .map(([product, total]) => `${product} ${amount(total.quantity)} ${total.unit}`)
                  .join(' · ')}
              </p>
            </>
          )}
        </section>

        <section className="report-section">
          <h2>Blend and split history</h2>
          {sources.length === 0 && outputs.length === 0 ? (
            <p className="report-note">
              Not created from, and has not contributed to, another batch.
            </p>
          ) : (
            <table className="report-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Direction</th>
                  <th>Batch</th>
                  <th>Operation</th>
                  <th>Volume</th>
                  <th>Share</th>
                </tr>
              </thead>
              <tbody>
                {[...sources, ...outputs]
                  .sort(byTime((edge) => edge.occurredAt))
                  .map((edge) => {
                    const incoming = edge.targetBatchId === batch.id
                    return (
                      <tr key={edge.id}>
                        <td>{formatDateTime(edge.occurredAt)}</td>
                        <td>{incoming ? 'Created from' : 'Contributed to'}</td>
                        <td>{numberOf(incoming ? edge.sourceBatchId : edge.targetBatchId)}</td>
                        <td>{edge.kind}</td>
                        <td>{formatVolume(edge.volumeL)}</td>
                        <td>
                          {incoming && sourceTotal > 0
                            ? `${Math.round((edge.volumeL / sourceTotal) * 100)}%`
                            : '—'}
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          )}
        </section>

        <section className="report-section">
          <h2>Analyses</h2>
          <div className="report-analyses">
            {batch.analyses.map((analysis) => (
              <div key={analysis.id}>
                <dt>{analysis.label}</dt>
                <dd>
                  {analysis.value === null ? '—' : analysis.id === 'density' ? density.text(analysis.value) : analysis.value}
                  {analysis.value !== null && (analysis.id === 'density' ? ` ${density.label}` : analysis.unit ? ` ${analysis.unit}` : '')}
                </dd>
                <small>
                  {analysis.observedAt ? formatDate(analysis.observedAt) : 'No result'}
                </small>
              </div>
            ))}
          </div>
          {labReadings.length > 0 && (
            <table className="report-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Analysis</th>
                  <th>Value</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {labReadings.map((reading) => {
                  const definition = labDefinitions.get(reading.metricId)!
                  return (
                    <tr key={reading.id}>
                      <td>{formatDateTime(reading.observedAt)}</td>
                      <td>{definition.name}</td>
                      <td>
                        {fixed(shownReading(definition, reading.value), definition.decimals)} {readingUnit(definition)}
                      </td>
                      <td>{reading.actor}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <p className="report-note">
            {measurementCount} density and temperature readings are plotted on
            the curve above.
          </p>
        </section>

        {batchOrders.length > 0 && (
          <section className="report-section">
            <h2>Work orders</h2>
            <table className="report-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Scheduled</th>
                  <th>Work</th>
                  <th>Assigned to</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {batchOrders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.code}</td>
                    <td>{formatDateTime(order.scheduledAt)}</td>
                    <td>{order.name}</td>
                    <td>{order.assignee}</td>
                    <td>{workOrderStatus(order, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="report-section">
          <h2>Activity</h2>
          <table className="report-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Event</th>
                <th>Detail</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td>{formatDateTime(event.occurredAt)}</td>
                  <td>{event.title}</td>
                  <td>{event.detail}</td>
                  <td>{event.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </article>
    </ModalFrame>
  )
}
