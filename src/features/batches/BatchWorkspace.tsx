import { useState } from 'react'
import { mentionParts } from '../../domain/activity'
import { fixed, readingUnit, shownReading, startingSugarText } from '../../domain/density'
import { describePackaging, finishedAt, lastVesselId } from '../../domain/packaging'
import { wineryFields } from '../../domain/fields'
import {
  comparedWines,
  formatDate,
  formatDateTime,
  formatVolume,
  isOrderFor,
  isWaiting,
  isWorkable,
  partsOf,
  vesselLabel,
  vesselSince,
  wineVolume,
  winerySettings,
  workOrderStatus,
  workOrderStatusLabel,
} from '../../domain/domain'
import { FermentationPanel } from '../fermentation/FermentationPlans'
import { MeasurementChart } from '../measurements/MeasurementChart'
import type {
  AnalysisDefinition,
  Batch,
  BatchBuiltIn,
  BatchLineage,
  EventMention,
  FermentationPlan,
  InventoryLot,
  TimelineEvent,
  TreatmentApplication,
  TreatmentProduct,
  Vessel,
  WorkOrder,
} from '../../domain/types'
import { LinkList } from '../../ui/LinkList'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/ui'
import type { BatchDialogType } from '../../app/Workspace'
import { batchLabel, fieldValueText } from '../../systems/fields'
import { useDensityScale, useWinery, type Permissions } from '../../systems/winery'
import { strings } from '../../strings'
import { TankHistoryDialog } from '../tanks/TankHistoryDialog'
import styles from './BatchWorkspace.module.css'

export function BatchWorkspace({
  analysisDefinitions,
  batch,
  can,
  batches,
  lineage,
  lots,
  now,
  onAddObservation,
  onApplyPlan,
  onCompare,
  onOpenAnalysis,
  onOpenBatch,
  onOpenDialog,
  onOpenLot,
  onOpenReport,
  onOpenWorkOrder,
  onPutIn,
  onStopPlan,
  plan,
  products,
  treatmentApplications,
  vessel,
  workOrders,
}: {
  analysisDefinitions: AnalysisDefinition[]
  batch: Batch
  batches: Batch[]
  can: Permissions
  lineage: BatchLineage[]
  lots: InventoryLot[]
  now: number
  onAddObservation: () => void
  onApplyPlan: () => void
  /** Compares a wine's parts on one chart, each its own curve. */
  onCompare: (batchIds: string[]) => void
  onOpenAnalysis: (metricId: string) => void
  onOpenBatch: (batchId: string) => void
  onOpenDialog: (type: BatchDialogType) => void
  onOpenLot: (lotId: string) => void
  onOpenReport: () => void
  onOpenWorkOrder: (orderId: string) => void
  /** Puts a batch that isn't in a tank into one. */
  onPutIn: () => void
  onStopPlan: (planId: string) => void
  plan?: FermentationPlan
  products: TreatmentProduct[]
  treatmentApplications: TreatmentApplication[]
  vessel?: Vessel
  workOrders: WorkOrder[]
}) {
  const { state } = useWinery().data
  const { vessels } = state
  const settings = winerySettings(state.settings)
  const label = (key: BatchBuiltIn) => batchLabel(settings, key)
  // The winery's fields this batch has values for, even those now off (#9).
  // Values of the winery's fields kept on a timeline entry, under the names they have now: a filtered
  // move's (#16), or reading fields an older version recorded with readings (#8).
  const eventAnswers = (event: TimelineEvent) =>
    (settings.fields ?? []).flatMap((field) => {
      const value = event.fields?.[field.id]
      return value === undefined ? [] : [strings.readings.fieldValue(field.label, fieldValueText(field, value, state))]
    })
  const values = wineryFields(settings, 'batch').flatMap((field) => {
    const value = batch.fields?.[field.id]
    return value === undefined ? [] : [{ field, text: fieldValueText(field, value, state) }]
  })
  // Densities are kept as SG and read in the winery's unit (#6).
  const density = useDensityScale()
  const [historyVessel, setHistoryVessel] = useState<Vessel | null>(null)
  const mentioned = (mention: EventMention) =>
    mention.kind === 'batch'
      ? mention.id !== batch.id && batches.some((item) => item.id === mention.id)
      : mention.kind === 'tank'
        ? vessels.some((item) => item.id === mention.id)
        : lots.some((item) => item.id === mention.id)
  const openMention = (mention: EventMention) => {
    if (mention.kind === 'batch') onOpenBatch(mention.id)
    else if (mention.kind === 'tank') setHistoryVessel(vessels.find((item) => item.id === mention.id) ?? null)
    else onOpenLot(mention.id)
  }
  const mentionLabel = (mention: EventMention) =>
    mention.kind === 'batch'
      ? strings.activity.openBatch(mention.label)
      : mention.kind === 'tank'
        ? strings.activity.openTank(mention.label)
        : strings.activity.openLot(mention.label)
  const recentEvents = [...batch.events].sort(
    (left, right) =>
      new Date(right.occurredAt).getTime() -
      new Date(left.occurredAt).getTime(),
  )
  const latestDensity = batch.analyses.find(
    (analysis) => analysis.id === 'density',
  )
  const latestPh = batch.analyses.find(
    (analysis) => analysis.id === 'ph',
  )
  const latestFreeSo2 = batch.analyses.find(
    (analysis) => analysis.id === 'free-so2',
  )
  const visibleAnalyses = analysisDefinitions
    .filter((definition) => !definition.hidden)
    .map((definition) => ({
      definition,
      snapshot: batch.analyses.find(
        (analysis) => analysis.id === definition.id,
      ),
    }))
  const parentLinks = lineage.filter(
    (edge) => edge.targetBatchId === batch.id,
  )
  const childLinks = lineage.filter(
    (edge) => edge.sourceBatchId === batch.id,
  )
  const treatmentCount = treatmentApplications.filter(
    (application) => application.batchId === batch.id,
  ).length
  const fillPercent =
    vessel && vessel.capacityL > 0
      ? Math.round((batch.currentVolumeL / vessel.capacityL) * 100)
      : 0
  const waiting = isWaiting(batch)
  // Work is done on a wine in several tanks through its parts.
  const workable = isWorkable(batch)
  const parts = batch.inParts ? partsOf(batch, batches) : []
  const heldIn = parts.filter((part) => part.status === 'active')
  const compared = batch.inParts ? comparedWines([batch], batches) : []
  const wine = batch.partOf ? batches.find((item) => item.id === batch.partOf) : undefined
  const w = strings.batches.waiting
  const statusLabel =
    batch.status === 'active' ? 'Active batch' : 'Finished batch'
  const statusClass = batch.status === 'active' ? 'active' : 'ready'
  // A finished batch says where its wine went instead of its tank.
  const finished = batch.status === 'finished'
  const finishedOn = finishedAt(batch)
  const lastTank = finished ? vessels.find((item) => item.id === lastVesselId(batch)) : undefined

  const lineLink = (edge: BatchLineage, side: 'parent' | 'child') => {
    const otherId = side === 'parent' ? edge.sourceBatchId : edge.targetBatchId
    const other = batches.find((item) => item.id === otherId)
    const label = `${other?.number ?? 'Unknown batch'} · ${edge.kind} · ${formatVolume(edge.volumeL)}`
    return other ? (
      <button key={edge.id} onClick={() => onOpenBatch(other.id)} type="button">
        {label}
      </button>
    ) : (
      <span key={edge.id}>{label}</span>
    )
  }
  const batchOrders = workOrders
    .filter((order) => isOrderFor(order, batch.id) && order.status !== 'cancelled')
    .sort((left, right) => {
      const leftDone = left.status === 'done' ? 1 : 0
      const rightDone = right.status === 'done' ? 1 : 0
      return leftDone - rightDone || Date.parse(left.scheduledAt) - Date.parse(right.scheduledAt)
    })

  return (
    <div className="screen-stack batch-workspace">
      <section className="batch-hero">
        <div className="batch-hero-main">
          <div
            className={`batch-vessel-graphic ${
              batch.status === 'finished' ? 'finished' : waiting ? 'waiting' : ''
            }`}
          >
            <span />
            {!waiting && (
              <strong>
                {batch.inParts && !finished ? strings.parts.tanks(heldIn.length) : vessel?.name ?? lastTank?.name ?? 'ARCHIVE'}
              </strong>
            )}
            <small>
              {vessel ? `${fillPercent}%` : waiting ? w.notInTank : batch.inParts && !finished ? strings.parts.inParts : 'Closed'}
            </small>
          </div>
          <div className="batch-hero-copy">
            <span className={`status-pill ${statusClass}`}>
              <span />
              {statusLabel}
            </span>
            <h2>{batch.variety}</h2>
            <p>{finished ? `${batch.designation} · ${batch.productionYear}` : batch.designation}</p>
            {wine && (
              <button className={`text-button ${styles.partOf}`} onClick={() => onOpenBatch(wine.id)} type="button">
                {strings.parts.partOf(wine.number)}
              </button>
            )}
            {finished ? (
              <div className="batch-facts">
                <span>
                  <small>{strings.batches.finish.volumeAt}</small>
                  <strong>{formatVolume(batch.currentVolumeL)}</strong>
                </span>
                <span>
                  <small>{strings.batches.columns.packaged}</small>
                  <strong>{describePackaging(batch) ?? '—'}</strong>
                </span>
                <span>
                  <small>{strings.batches.columns.lot}</small>
                  <strong>{batch.finish?.lot ?? '—'}</strong>
                </span>
                <span>
                  <small>{strings.batches.columns.finished}</small>
                  <strong>{finishedOn ? formatDate(finishedOn) : '—'}</strong>
                </span>
              </div>
            ) : (
            <div className="batch-facts">
              <span>
                <small>Current volume</small>
                <strong>{formatVolume(wineVolume(batch, batches))}</strong>
              </span>
              <span>
                <small>{batch.inParts ? strings.parts.tanksLabel : 'Tank capacity'}</small>
                <strong>
                  {vessel
                    ? formatVolume(vessel.capacityL)
                    : waiting
                      ? w.notInTank
                      : batch.inParts
                        ? heldIn.length
                        : 'Released'}
                </strong>
              </span>
              <span>
                <small>Production year</small>
                <strong>{batch.productionYear}</strong>
              </span>
              <span>
                <small>{vessel ? 'In tank since' : 'Started'}</small>
                <strong>{formatDate(vessel ? vesselSince(batch) : batch.startedAt)}</strong>
              </span>
            </div>
            )}
          </div>
        </div>
        <div className="manual-observation-card">
          <div className="manual-observation-heading">
            <Icon name="flask" size={15} />
            <span>Latest reading</span>
          </div>
          <strong>
            {latestDensity?.value === null || latestDensity?.value === undefined ? '—' : density.text(latestDensity.value)}
            <small>{density.label}</small>
          </strong>
          <div className="manual-observation-meta">
            <span>
              <small>pH</small>
              <b>{latestPh?.value?.toFixed(2) ?? '—'}</b>
            </span>
            <span>
              <small>Free SO2</small>
              <b>
                {latestFreeSo2?.value ?? '—'}
                {latestFreeSo2?.value !== null &&
                  latestFreeSo2?.value !== undefined &&
                  ' mg/L'}
              </b>
            </span>
          </div>
          <p>
            Recorded {formatDate(latestDensity?.observedAt ?? batch.updatedAt)}
          </p>
        </div>
      </section>

      <section className="action-strip" aria-label="Batch commands">
        {can.edit && (
          <button onClick={() => onOpenDialog('details')} type="button">
            <Icon name="pencil" size={16} />
            Details
          </button>
        )}
        {can.edit && workable && (
          <>
            <button onClick={() => onOpenDialog('blend')} type="button">
              <Icon name="merge" size={16} />
              Blend
            </button>
            {waiting ? (
              <button onClick={onPutIn} type="button">
                <Icon name="vessels" size={16} />
                {w.putIn}
              </button>
            ) : (
              <button onClick={() => onOpenDialog('rack')} type="button">
                <Icon name="arrow-right" size={16} />
                Rack
              </button>
            )}
            <button onClick={() => onOpenDialog('split')} type="button">
              <Icon name="split" size={16} />
              Split
            </button>
            <button onClick={() => onOpenDialog('volume')} type="button">
              <Icon name="level" size={16} />
              Volume
            </button>
            <button onClick={() => onOpenDialog('treatment')} type="button">
              <Icon name="treatment" size={16} />
              Treatment
            </button>
            <button onClick={() => onOpenDialog('work-order')} type="button">
              <Icon name="clipboard" size={16} />
              Work order
            </button>
            {plan?.status !== 'active' && (
              <button onClick={onApplyPlan} type="button">
                <Icon name="calendar" size={16} />
                Plan
              </button>
            )}
            <button
              className="primary-action"
              onClick={onAddObservation}
              type="button"
            >
              <Icon name="flask" size={16} />
              Reading
            </button>
            <button
              className="finish-action"
              onClick={() => onOpenDialog('finish')}
              type="button"
            >
              <Icon name="check" size={16} />
              Finish
            </button>
          </>
        )}
        <button onClick={onOpenReport} type="button">
          <Icon name="file" size={16} />
          Report
        </button>
      </section>

      <div className="batch-content-grid">
        <div className="batch-main">
          <section className="panel chart-panel">
            <div className="panel-heading">
              <div>
                <p>CHART</p>
                <h2>Readings</h2>
              </div>
            </div>
            <MeasurementChart
              applications={treatmentApplications}
              batch={batch}
              batches={batches}
              definitions={analysisDefinitions}
              lineage={lineage}
              lots={lots}
              now={now}
              onEditTarget={can.edit && workable ? () => onOpenDialog('target') : undefined}
              plan={plan}
            />
          </section>
          <section className="panel timeline-panel">
            <div className="panel-heading">
              <div>
                <p>TRACEABILITY</p>
                <h2>Activity timeline</h2>
              </div>
              <span className="record-count">{recentEvents.length} events</span>
            </div>
            <div className="timeline">
              {recentEvents.map((event) => {
                const answers = eventAnswers(event)
                return (
                  <article key={event.id}>
                    <span className={`timeline-icon ${event.kind}`}>
                      <Icon
                        name={
                          event.kind === 'analysis'
                            ? 'flask'
                            : event.kind === 'treatment'
                              ? 'treatment'
                              : event.kind === 'alert'
                                ? 'alert'
                                : 'activity'
                        }
                        size={17}
                      />
                    </span>
                    <div>
                      <strong>{event.title}</strong>
                      <p>
                        {mentionParts(event.detail, event.mentions).map((part, index) =>
                          typeof part === 'string' || !mentioned(part) ? (
                            typeof part === 'string' ? part : part.label
                          ) : (
                            <button
                              aria-label={mentionLabel(part)}
                              className={styles.mention}
                              key={index}
                              onClick={() => openMention(part)}
                              type="button"
                            >
                              {part.label}
                            </button>
                          ),
                        )}
                      </p>
                      {answers.length > 0 && <p>{answers.join(' · ')}</p>}
                      <small>
                        {formatDateTime(event.occurredAt)} · {event.actor}
                      </small>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        </div>
        <div className="batch-side">
          {batch.inParts && (
            <section className="panel batch-orders-panel parts-panel">
              <div className="panel-heading">
                <div>
                  <p>{strings.parts.eyebrow}</p>
                  <h2>{strings.parts.inTanks(heldIn.length)}</h2>
                </div>
                {compared.length > 1 && (
                  <Button icon="activity" onClick={() => onCompare(compared)} size="small">
                    {strings.batches.list.compare}
                  </Button>
                )}
              </div>
              {heldIn.length === 0 && <p className="empty-list">{strings.parts.none}</p>}
              <ul className="batch-orders">
                {parts.map((part) => {
                  const tank = vessels.find((item) => item.id === part.vesselId)
                  return (
                    <li key={part.id}>
                      <button onClick={() => onOpenBatch(part.id)} type="button">
                        <strong>{part.number}</strong>
                        <small>
                          {part.status === 'active'
                            ? strings.parts.held(tank ? vesselLabel(tank) : '—', formatVolume(part.currentVolumeL))
                            : strings.parts.finished}
                        </small>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          {(plan || workable) && (
            <FermentationPanel
              batch={batch}
              now={now}
              onApply={can.edit ? onApplyPlan : undefined}
              onStop={can.edit ? onStopPlan : undefined}
              plan={plan}
              products={products}
              workOrders={workOrders}
            />
          )}
          <section className="panel analysis-panel">
            <div className="panel-heading">
              <div>
                <p>LATEST READINGS</p>
                <h2>Analyses</h2>
              </div>
              {can.edit && workable && (
                <button
                  aria-label={strings.batches.recordAnalysis}
                  className="small-add-button"
                  onClick={onAddObservation}
                  title={strings.batches.recordAnalysis}
                  type="button"
                >
                  <Icon name="plus" size={18} />
                </button>
              )}
            </div>
            <div className="analysis-grid">
              {visibleAnalyses.map(({ definition, snapshot }) => (
                <button
                  key={definition.id}
                  onClick={() => onOpenAnalysis(definition.id)}
                  type="button"
                >
                  <span>{definition.abbreviation}</span>
                  <strong>
                    {snapshot?.value === null || snapshot?.value === undefined
                      ? '—'
                      : definition.id === 'density'
                        ? fixed(shownReading(definition, snapshot.value), definition.decimals)
                        : snapshot.value}
                    {snapshot?.value !== null && snapshot?.value !== undefined && (
                      <small>{readingUnit(definition)}</small>
                    )}
                  </strong>
                  <p>
                    {snapshot?.observedAt
                      ? formatDate(snapshot.observedAt)
                      : 'No result'}
                  </p>
                </button>
              ))}
            </div>
          </section>

          <section className="panel details-panel">
            <div className="panel-heading">
              <div>
                <p>BATCH RECORD</p>
                <h2>Details and lineage</h2>
              </div>
            </div>
            <dl>
              <div>
                <dt>{label('category')}</dt>
                <dd>{batch.category}</dd>
              </div>
              <div>
                <dt>{label('grade')}</dt>
                <dd>{batch.qualityGrade || '—'}</dd>
              </div>
              <div>
                <dt>{label('sugar')}</dt>
                <dd>{batch.startingSugarBrix === null ? '—' : startingSugarText(batch.startingSugarBrix, density.unit)}</dd>
              </div>
              {values.map(({ field, text }) => (
                <div key={field.id}>
                  <dt>{field.label}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
              <div>
                <dt>{label('volume')}</dt>
                <dd>{formatVolume(batch.initialVolumeL)}</dd>
              </div>
              <div>
                <dt>Recorded loss</dt>
                <dd>{formatVolume(batch.lossVolumeL)}</dd>
              </div>
              <div>
                <dt>Treatments</dt>
                <dd>{treatmentCount}</dd>
              </div>
              <div>
                <dt>Last modified</dt>
                <dd>{formatDateTime(batch.updatedAt)}</dd>
              </div>
            </dl>
            {(parentLinks.length > 0 || childLinks.length > 0) && (
              <div className="lineage-list">
                {parentLinks.length > 0 && (
                  <div>
                    <strong>Created from</strong>
                    {parentLinks.map((edge) => lineLink(edge, 'parent'))}
                  </div>
                )}
                {childLinks.length > 0 && (
                  <div>
                    <strong>Contributed to</strong>
                    {childLinks.map((edge) => lineLink(edge, 'child'))}
                  </div>
                )}
              </div>
            )}
            {(batch.links?.length ?? 0) > 0 && (
              <div className={styles.links}>
                <strong className={styles.title}>{strings.links.title}</strong>
                <LinkList label={strings.links.title} links={batch.links ?? []} />
              </div>
            )}
          </section>
          <section className="panel batch-orders-panel">
            <div className="panel-heading">
              <div>
                <p>WORK ORDERS</p>
                <h2>Planned work</h2>
              </div>
              {can.edit && workable && (
                <button
                  aria-label={strings.batches.newOrder}
                  className="small-add-button"
                  onClick={() => onOpenDialog('work-order')}
                  title={strings.batches.newOrder}
                  type="button"
                >
                  <Icon name="plus" size={18} />
                </button>
              )}
            </div>
            {batchOrders.length === 0 ? (
              <p className="empty-list">No work orders for this batch.</p>
            ) : (
              <ul className="batch-orders">
                {batchOrders.map((order) => {
                  const status = workOrderStatus(order, now)
                  return (
                    <li key={order.id}>
                      <button onClick={() => onOpenWorkOrder(order.id)} type="button">
                        <span className={`order-status ${status}`}>{workOrderStatusLabel(status)}</span>
                        <strong>{order.name}</strong>
                        <small>
                          {order.code} · {order.assignee} · {formatDateTime(order.scheduledAt)}
                        </small>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
      {historyVessel && (
        <TankHistoryDialog
          onClose={() => setHistoryVessel(null)}
          onOpenBatch={(batchId) => {
            setHistoryVessel(null)
            onOpenBatch(batchId)
          }}
          vessel={historyVessel}
        />
      )}
    </div>
  )
}
