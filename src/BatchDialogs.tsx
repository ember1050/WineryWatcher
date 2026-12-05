import { useState, type FormEvent } from 'react'
import {
  currentActor,
  dosageFromQuantity,
  formatDateTime,
  formatVolume,
  nextBatchNumber,
  localDateTimeValue,
  proposeSplitVolumes,
  quantityFromDosage,
  startBatch,
} from './domain'
import { downloadCsv } from './export'
import type {
  AnalysisDefinition,
  Batch,
  BlendBatchesInput,
  CategoryDefinition,
  InventoryLot,
  MetricId,
  RackBatchInput,
  SplitBatchInput,
  TreatmentApplicationInput,
  TreatmentProduct,
  VarietyDefinition,
  Vessel,
  VolumeChangeInput,
  WorkOrder,
} from './types'
import { Icon, ModalFrame } from './ui'
import { WorkOrderModal, type WorkOrderDraft } from './WorkOrderDialogs'
import type { BatchDialogType, WorkspaceMember } from './Workspace'

export function StartBatchModal({
  batches,
  categories,
  onClose,
  onMarkClean,
  onSubmit,
  varieties,
  vessel,
}: {
  batches: Batch[]
  categories: CategoryDefinition[]
  onClose: () => void
  onMarkClean: (vesselId: string) => string | null
  onSubmit: (values: Parameters<typeof startBatch>[2]) => string | null
  varieties: VarietyDefinition[]
  vessel: Vessel
}) {
  const activeCategories = categories.filter((item) => item.active)
  const activeVarieties = varieties.filter((item) => item.active)
  // Varieties belong to a category; one without its own varieties offers them all.
  const varietiesFor = (categoryName: string) => {
    const categoryId = activeCategories.find((item) => item.name === categoryName)?.id
    const matching = activeVarieties.filter((item) => item.categoryId === categoryId)
    return matching.length > 0 ? matching : activeVarieties
  }
  const [category, setCategory] = useState(
    activeCategories[0]?.name ?? 'White',
  )
  const [variety, setVariety] = useState(
    () => varietiesFor(activeCategories[0]?.name ?? '')[0]?.name ?? 'Chardonnay',
  )
  const [startedAt, setStartedAt] = useState(() => localDateTimeValue())
  const [startUnclean, setStartUnclean] = useState(false)
  const [uncleanReason, setUncleanReason] = useState('')
  const varietyOptions = varietiesFor(category)
  const [batchNumber, setBatchNumber] = useState(nextBatchNumber(batches))
  const [startingVolume, setStartingVolume] = useState(
    String(Math.round(vessel.capacityL * 0.9)),
  )
  const [qualityGrade, setQualityGrade] = useState('Estate')
  const [startingSugar, setStartingSugar] = useState('22.4')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const startedMs = Date.parse(startedAt)
    if (!Number.isFinite(startedMs)) {
      setError('Enter when the batch started.')
      return
    }
    if (startedMs > Date.now() + 60_000) {
      setError("The start can't be in the future.")
      return
    }
    const result = onSubmit({
      vesselId: vessel.id,
      category,
      variety,
      batchNumber: batchNumber.trim(),
      startingVolumeL: Number(startingVolume),
      qualityGrade,
      startingSugarBrix: Number(startingSugar),
      startedAt: new Date(startedMs).toISOString(),
      confirmClean: false,
      uncleanReason: vessel.cleanliness !== 'clean' && startUnclean ? uncleanReason : undefined,
    })
    setError(result)
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        aria-labelledby="start-batch-title"
        aria-modal="true"
        className="modal"
        role="dialog"
      >
        <div className="modal-header">
          <div>
            <p>START IN {vessel.name}</p>
            <h2 id="start-batch-title">New wine batch</h2>
          </div>
          <button aria-label="Close" className="icon-button" onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          {vessel.cleanliness !== 'clean' && (
            <div className="cleaning-warning">
              <Icon name="alert" size={19} />
              <div>
                <strong>{vessel.name} needs cleaning.</strong>
                <p>Record the cleaning first, or start without it and say why.</p>
                <button
                  className="secondary-button"
                  onClick={() => setError(onMarkClean(vessel.id))}
                  type="button"
                >
                  <Icon name="spark" size={15} />
                  Mark as cleaned now
                </button>
                <label>
                  <input
                    checked={startUnclean}
                    onChange={(event) => setStartUnclean(event.target.checked)}
                    type="checkbox"
                  />
                  Start without cleaning
                </label>
                {startUnclean && (
                  <input
                    aria-label="Reason for starting without cleaning"
                    className="unclean-reason"
                    onChange={(event) => setUncleanReason(event.target.value)}
                    placeholder="Reason, kept in the batch record"
                    required
                    value={uncleanReason}
                  />
                )}
              </div>
            </div>
          )}

          <div className="form-grid">
            <label>
              <span>Category</span>
              <select
                onChange={(event) => {
                  setCategory(event.target.value)
                  const options = varietiesFor(event.target.value)
                  if (!options.some((option) => option.name === variety)) {
                    setVariety(options[0]?.name ?? '')
                  }
                }}
                value={category}
              >
                {activeCategories.map((option) => (
                  <option key={option.id}>{option.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Variety</span>
              <select
                onChange={(event) => setVariety(event.target.value)}
                value={variety}
              >
                {varietyOptions.map((option) => (
                  <option key={option.id}>{option.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Started</span>
              <input
                onChange={(event) => setStartedAt(event.target.value)}
                required
                type="datetime-local"
                value={startedAt}
              />
            </label>
            <label>
              <span>Batch number</span>
              <input
                onChange={(event) => setBatchNumber(event.target.value)}
                required
                value={batchNumber}
              />
              <small>Generated automatically; you can override it.</small>
            </label>
            <label>
              <span>Starting volume</span>
              <div className="input-suffix">
                <input
                  max={vessel.capacityL}
                  min="1"
                  onChange={(event) => setStartingVolume(event.target.value)}
                  required
                  type="number"
                  value={startingVolume}
                />
                <b>L</b>
              </div>
              <small>{formatVolume(vessel.capacityL)} vessel capacity</small>
            </label>
            <label>
              <span>Quality grade</span>
              <select
                onChange={(event) => setQualityGrade(event.target.value)}
                value={qualityGrade}
              >
                <option>Estate</option>
                <option>Reserve</option>
                <option>Single vineyard</option>
                <option>Cellar selection</option>
              </select>
            </label>
            <label>
              <span>Starting sugar</span>
              <div className="input-suffix">
                <input
                  min="0"
                  onChange={(event) => setStartingSugar(event.target.value)}
                  required
                  step="0.1"
                  type="number"
                  value={startingSugar}
                />
                <b>°Bx</b>
              </div>
            </label>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              Cancel
            </button>
            <button className="primary-button" type="submit">
              <Icon name="check" size={17} />
              Start batch
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export function ObservationModal({
  batch,
  definitions,
  onClose,
  onSubmit,
}: {
  batch: Batch
  definitions: AnalysisDefinition[]
  onClose: () => void
  onSubmit: (metricId: MetricId, value: number, observedAt: string) => string | null
}) {
  const visibleDefinitions = definitions.filter((item) => !item.hidden)
  const initialDefinition =
    visibleDefinitions.find((item) => item.id === 'density') ??
    visibleDefinitions[0]
  const [metricId, setMetricId] = useState<MetricId>(
    initialDefinition?.id ?? '',
  )
  const [value, setValue] = useState(
    initialDefinition?.defaultValue?.toString() ?? '',
  )
  const [observedAt, setObservedAt] = useState(localDateTimeValue())
  const [error, setError] = useState<string | null>(null)
  const selectedMetric = visibleDefinitions.find(
    (metric) => metric.id === metricId,
  )

  const selectMetric = (nextMetricId: MetricId) => {
    setMetricId(nextMetricId)
    const metric = visibleDefinitions.find((item) => item.id === nextMetricId)
    setValue(metric?.defaultValue?.toString() ?? '')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const result = onSubmit(
      metricId,
      Number(value),
      new Date(observedAt).toISOString(),
    )
    setError(result)
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        aria-labelledby="observation-title"
        aria-modal="true"
        className="modal modal-compact"
        role="dialog"
      >
        <div className="modal-header">
          <div>
            <p>{batch.number}</p>
            <h2 id="observation-title">Record a reading</h2>
          </div>
          <button aria-label="Close" className="icon-button" onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-stack">
            <label>
              <span>Measurement</span>
              <select
                onChange={(event) =>
                  selectMetric(event.target.value as MetricId)
                }
                value={metricId}
              >
                {visibleDefinitions.map((metric) => (
                  <option key={metric.id} value={metric.id}>
                    {metric.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Value</span>
              <div className="input-suffix">
                <input
                  onChange={(event) => setValue(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={value}
                />
                <b>{selectedMetric?.unit ?? ''}</b>
              </div>
            </label>
            <label>
              <span>Observed at</span>
              <input
                onChange={(event) => setObservedAt(event.target.value)}
                required
                type="datetime-local"
                value={observedAt}
              />
            </label>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              Cancel
            </button>
            <button className="primary-button" type="submit">
              <Icon name="check" size={17} />
              Save reading
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

const compositionColours = ['#5f7a3a', '#a9ca2d', '#ad3438', '#c46a14', '#536457', '#829086']

/** Shows what share of the finished blend each batch makes up. */
function BlendComposition({ parts }: { parts: Array<{ label: string; volumeL: number }> }) {
  const total = parts.reduce((sum, part) => sum + part.volumeL, 0)
  if (total <= 0) return null
  const shares = parts
    .filter((part) => part.volumeL > 0)
    .map((part, index) => ({
      ...part,
      colour: compositionColours[index % compositionColours.length],
      percent: (part.volumeL / total) * 100,
    }))
  return (
    <div className="blend-composition">
      <div aria-hidden="true" className="blend-bar">
        {shares.map((share, index) => (
          <span key={index} style={{ background: share.colour, width: `${share.percent}%` }} />
        ))}
      </div>
      <ul>
        {shares.map((share, index) => (
          <li key={index}>
            <i style={{ background: share.colour }} />
            {share.label} · {share.percent.toFixed(1)}%
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BatchOperationModal({
  batch,
  batches,
  currentUserId,
  members,
  inventoryLots,
  onBlend,
  onClose,
  onFinish,
  onRack,
  onSplit,
  onTreatment,
  onUpdateDetails,
  onVolumeChange,
  onWorkOrder,
  products,
  type,
  vessels,
  workOrders,
}: {
  batch: Batch
  batches: Batch[]
  inventoryLots: InventoryLot[]
  onBlend: (input: BlendBatchesInput) => string | null
  onClose: () => void
  onFinish: (
    batchId: string,
    occurredAt: string,
    comment: string,
  ) => string | null
  onRack: (input: RackBatchInput) => string | null
  onSplit: (input: SplitBatchInput) => string | null
  onTreatment: (input: TreatmentApplicationInput) => string | null
  onUpdateDetails: (
    batchId: string,
    designation: string,
    qualityGrade: string,
  ) => string | null
  onVolumeChange: (input: VolumeChangeInput) => string | null
  onWorkOrder: (drafts: WorkOrderDraft[]) => string | null
  currentUserId?: string
  members?: WorkspaceMember[]
  products: TreatmentProduct[]
  type: BatchDialogType
  vessels: Vessel[]
  workOrders: WorkOrder[]
}) {
  const sourceVessel = vessels.find((vessel) => vessel.id === batch.vesselId)
  const emptyVessels = vessels.filter(
    (vessel) => !vessel.batchId && vessel.id !== sourceVessel?.id,
  )
  const transferTargets = vessels.filter(
    (vessel) => vessel.id !== sourceVessel?.id,
  )
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue())
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)

  const [designation, setDesignation] = useState(batch.designation)
  const [qualityGrade, setQualityGrade] = useState(batch.qualityGrade)

  const [rackDestinationId, setRackDestinationId] = useState(
    emptyVessels[0]?.id ?? '',
  )
  const [rackLoss, setRackLoss] = useState('0')
  const [rackCleanConfirmed, setRackCleanConfirmed] = useState(
    emptyVessels[0]?.cleanliness === 'clean',
  )

  const firstChildNumber = nextBatchNumber(batches)
  const initialSplitVessels = emptyVessels.slice(0, Math.min(2, emptyVessels.length))
  const initialSplitVolumes = proposeSplitVolumes(
    batch.currentVolumeL,
    initialSplitVessels.map((vessel) => vessel.capacityL),
  )
  const [splitRows, setSplitRows] = useState<
    Array<{
      key: string
      destinationVesselId: string
      volumeL: string
      childBatchNumber: string
      designation: string
      confirmClean: boolean
    }>
  >(() =>
    initialSplitVessels.map(
      (vessel, index) => ({
        key: crypto.randomUUID(),
        destinationVesselId: vessel.id,
        volumeL: String(initialSplitVolumes[index]),
        childBatchNumber:
          index === 0 ? firstChildNumber : `${firstChildNumber}-${index + 1}`,
        designation: `${batch.designation} split ${index + 1}`,
        confirmClean: vessel.cleanliness === 'clean',
      }),
    ),
  )

  const initialBlendTarget =
    emptyVessels[0] ??
    vessels.find(
      (vessel) =>
        vessel.batchId &&
        vessel.batchId !== batch.id &&
        batches.some(
          (candidate) =>
            candidate.id === vessel.batchId && candidate.status === 'active',
        ),
    )
  const [blendTargetVesselId, setBlendTargetVesselId] = useState(
    initialBlendTarget?.id ?? '',
  )
  const [blendContributions, setBlendContributions] = useState<
    Array<{ key: string; batchId: string; volumeL: string }>
  >([
    {
      key: crypto.randomUUID(),
      batchId: batch.id,
      volumeL: String(batch.currentVolumeL),
    },
  ])
  const [blendBatchNumber, setBlendBatchNumber] = useState(
    nextBatchNumber(batches),
  )
  const [blendCategory, setBlendCategory] = useState(batch.category)
  const [blendVariety, setBlendVariety] = useState('Blend')
  const [blendDesignation, setBlendDesignation] = useState(
    `${batch.designation} blend`,
  )
  const [blendQualityGrade, setBlendQualityGrade] = useState(
    batch.qualityGrade,
  )
  const [blendCleanConfirmed, setBlendCleanConfirmed] = useState(
    initialBlendTarget?.cleanliness === 'clean',
  )

  const [newVolume, setNewVolume] = useState(
    String(batch.currentVolumeL),
  )
  const [volumeReason, setVolumeReason] =
    useState<VolumeChangeInput['reason']>('Correction')

  const availableProducts = products.filter(
    (product) =>
      product.active &&
      inventoryLots.some(
        (lot) => lot.productId === product.id && lot.currentQuantity > 0,
      ),
  )
  const initialProduct = availableProducts[0]
  const initialLot = inventoryLots.find(
    (lot) => lot.productId === initialProduct?.id && lot.currentQuantity > 0,
  )
  const [treatmentProductId, setTreatmentProductId] = useState(
    initialProduct?.id ?? '',
  )
  const [treatmentLotId, setTreatmentLotId] = useState(initialLot?.id ?? '')
  const [dosage, setDosage] = useState(
    initialProduct?.standardDosage.toString() ?? '',
  )
  const initialQuantity =
    initialProduct && initialLot
      ? quantityFromDosage(
          batch.currentVolumeL,
          initialProduct.standardDosage,
          initialProduct.dosageUnit,
          initialLot.unit,
        )
      : 0
  const [treatmentQuantity, setTreatmentQuantity] = useState(
    initialQuantity ? initialQuantity.toFixed(3) : '',
  )

  if (type === 'work-order') {
    return (
      <WorkOrderModal
        batch={batch}
        currentUserId={currentUserId}
        members={members}
        onClose={onClose}
        onSubmit={onWorkOrder}
        orders={workOrders}
        vessels={vessels}
      />
    )
  }

  if (type === 'details') {
    return (
      <ModalFrame
        eyebrow={batch.number}
        onClose={onClose}
        title="Edit batch details"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setError(
              onUpdateDetails(
                batch.id,
                designation,
                qualityGrade,
              ),
            )
          }}
        >
          <div className="form-stack">
            <label>
              <span>Designation</span>
              <input
                onChange={(event) => setDesignation(event.target.value)}
                required
                value={designation}
              />
            </label>
            <label>
              <span>Quality grade</span>
              <select
                onChange={(event) => setQualityGrade(event.target.value)}
                value={qualityGrade}
              >
                <option>Estate</option>
                <option>Reserve</option>
                <option>Single vineyard</option>
                <option>Cellar selection</option>
              </select>
            </label>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              Cancel
            </button>
            <button className="primary-button" type="submit">
              Save details
            </button>
          </div>
        </form>
      </ModalFrame>
    )
  }

  if (type === 'rack') {
    const rackDestination = vessels.find(
      (vessel) => vessel.id === rackDestinationId,
    )
    return (
      <ModalFrame
        eyebrow={`${batch.number} · ${sourceVessel?.name ?? 'NO TANK'}`}
        onClose={onClose}
        title="Rack batch"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setError(
              onRack({
                batchId: batch.id,
                destinationVesselId: rackDestinationId,
                lossVolumeL: Number(rackLoss),
                occurredAt: new Date(occurredAt).toISOString(),
                comment: comment.trim(),
                confirmClean: rackCleanConfirmed,
              }),
            )
          }}
        >
          {emptyVessels.length === 0 ? (
            <p className="empty-modal-copy">
              No empty destination tanks are available.
            </p>
          ) : (
            <div className="form-stack">
              <label>
                <span>Destination tank</span>
                <select
                  onChange={(event) => {
                    const id = event.target.value
                    setRackDestinationId(id)
                    setRackCleanConfirmed(
                      vessels.find((vessel) => vessel.id === id)
                        ?.cleanliness === 'clean',
                    )
                  }}
                  value={rackDestinationId}
                >
                  {emptyVessels.map((vessel) => (
                    <option key={vessel.id} value={vessel.id}>
                      {vessel.name} · {formatVolume(vessel.capacityL)} ·{' '}
                      {vessel.cleanliness === 'clean'
                        ? 'clean'
                        : 'needs cleaning'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Racking loss</span>
                <div className="input-suffix">
                  <input
                    min="0"
                    onChange={(event) => setRackLoss(event.target.value)}
                    required
                    step="any"
                    type="number"
                    value={rackLoss}
                  />
                  <b>L</b>
                </div>
                <small>
                  {formatVolume(Math.max(0, batch.currentVolumeL - (Number(rackLoss) || 0)))} arrives in{' '}
                  {rackDestination?.name ?? 'the destination'}
                </small>
              </label>
              <label>
                <span>Occurred at</span>
                <input
                  onChange={(event) => setOccurredAt(event.target.value)}
                  required
                  type="datetime-local"
                  value={occurredAt}
                />
              </label>
              {rackDestination?.cleanliness !== 'clean' && (
                <label className="confirmation-row">
                  <input
                    checked={rackCleanConfirmed}
                    onChange={(event) =>
                      setRackCleanConfirmed(event.target.checked)
                    }
                    type="checkbox"
                  />
                  Sanitation completed before this transfer
                </label>
              )}
              <label>
                <span>Comment</span>
                <textarea
                  onChange={(event) => setComment(event.target.value)}
                  rows={3}
                  value={comment}
                />
              </label>
            </div>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="operation-preview">
            <strong>Result</strong>
            <span>
              {sourceVessel?.name ?? 'Source'} becomes empty and needs cleaning.
              The same batch identity moves to {rackDestination?.name ?? '—'}.
            </span>
          </div>
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              Cancel
            </button>
            <button
              className="primary-button"
              disabled={emptyVessels.length === 0}
              type="submit"
            >
              Rack batch
            </button>
          </div>
        </form>
      </ModalFrame>
    )
  }

  if (type === 'split') {
    const totalSplit = splitRows.reduce(
      (sum, row) => sum + (Number(row.volumeL) || 0),
      0,
    )
    const remainder = batch.currentVolumeL - totalSplit
    const updateSplitRow = (
      key: string,
      patch: Partial<(typeof splitRows)[number]>,
    ) => {
      setSplitRows((current) =>
        current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
      )
    }

    return (
      <ModalFrame
        eyebrow={`${batch.number} · ${formatVolume(batch.currentVolumeL)}`}
        onClose={onClose}
        title="Split batch"
        wide
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setError(
              onSplit({
                batchId: batch.id,
                destinations: splitRows.map((row) => ({
                  vesselId: row.destinationVesselId,
                  volumeL: Number(row.volumeL),
                  batchNumber: row.childBatchNumber.trim(),
                  designation: row.designation.trim(),
                  confirmClean: row.confirmClean,
                })),
                occurredAt: new Date(occurredAt).toISOString(),
                comment: comment.trim(),
              }),
            )
          }}
        >
          {emptyVessels.length === 0 ? (
            <p className="empty-modal-copy">
              No empty destination tanks are available.
            </p>
          ) : (
            <div className="split-destination-list">
              {splitRows.map((row, index) => {
                const destination = vessels.find(
                  (vessel) => vessel.id === row.destinationVesselId,
                )
                return (
                  <fieldset key={row.key}>
                    <legend>Child batch {index + 1}</legend>
                    <div className="form-grid">
                      <label>
                        <span>Destination tank</span>
                        <select
                          onChange={(event) => {
                            const id = event.target.value
                            const nextVessel = vessels.find(
                              (vessel) => vessel.id === id,
                            )
                            updateSplitRow(row.key, {
                              destinationVesselId: id,
                              confirmClean:
                                nextVessel?.cleanliness === 'clean',
                            })
                          }}
                          value={row.destinationVesselId}
                        >
                          {emptyVessels.map((vessel) => (
                            <option key={vessel.id} value={vessel.id}>
                              {vessel.name} · {formatVolume(vessel.capacityL)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>Volume</span>
                        <div className="input-suffix">
                          <input
                            max={destination?.capacityL}
                            min="0.01"
                            onChange={(event) =>
                              updateSplitRow(row.key, {
                                volumeL: event.target.value,
                              })
                            }
                            required
                            step="any"
                            type="number"
                            value={row.volumeL}
                          />
                          <b>L</b>
                        </div>
                      </label>
                      <label>
                        <span>Child batch number</span>
                        <input
                          onChange={(event) =>
                            updateSplitRow(row.key, {
                              childBatchNumber: event.target.value,
                            })
                          }
                          required
                          value={row.childBatchNumber}
                        />
                      </label>
                      <label>
                        <span>Designation</span>
                        <input
                          onChange={(event) =>
                            updateSplitRow(row.key, {
                              designation: event.target.value,
                            })
                          }
                          required
                          value={row.designation}
                        />
                      </label>
                    </div>
                    {destination?.cleanliness !== 'clean' && (
                      <label className="confirmation-row">
                        <input
                          checked={row.confirmClean}
                          onChange={(event) =>
                            updateSplitRow(row.key, {
                              confirmClean: event.target.checked,
                            })
                          }
                          type="checkbox"
                        />
                        Sanitation completed before filling {destination?.name}
                      </label>
                    )}
                    {splitRows.length > 1 && (
                      <button
                        className="text-button danger-text"
                        onClick={() =>
                          setSplitRows((current) =>
                            current.filter((item) => item.key !== row.key),
                          )
                        }
                        type="button"
                      >
                        Remove destination
                      </button>
                    )}
                  </fieldset>
                )
              })}
              {splitRows.length < emptyVessels.length && (
                <button
                  className="secondary-button add-row-button"
                  onClick={() => {
                    const used = new Set(
                      splitRows.map((row) => row.destinationVesselId),
                    )
                    const destination = emptyVessels.find(
                      (vessel) => !used.has(vessel.id),
                    )
                    if (!destination) return
                    const index = splitRows.length
                    setSplitRows((current) => [
                      ...current,
                      {
                        key: crypto.randomUUID(),
                        destinationVesselId: destination.id,
                        volumeL: String(Math.floor(Math.max(0, Math.min(destination.capacityL, remainder)))),
                        childBatchNumber: `${firstChildNumber}-${index + 1}`,
                        designation: `${batch.designation} split ${index + 1}`,
                        confirmClean:
                          destination.cleanliness === 'clean',
                      },
                    ])
                  }}
                  type="button"
                >
                  <Icon name="plus" size={16} />
                  Add destination
                </button>
              )}
              <button
                className="secondary-button add-row-button"
                onClick={() => {
                  const volumes = proposeSplitVolumes(
                    batch.currentVolumeL,
                    splitRows.map(
                      (row) => vessels.find((vessel) => vessel.id === row.destinationVesselId)?.capacityL ?? 0,
                    ),
                  )
                  setSplitRows((current) =>
                    current.map((row, index) => ({ ...row, volumeL: String(volumes[index] ?? 0) })),
                  )
                }}
                type="button"
              >
                Propose volumes by capacity
              </button>
            </div>
          )}
          <div className="form-grid operation-meta-grid">
            <label>
              <span>Occurred at</span>
              <input
                onChange={(event) => setOccurredAt(event.target.value)}
                required
                type="datetime-local"
                value={occurredAt}
              />
            </label>
            <label>
              <span>Comment</span>
              <input
                onChange={(event) => setComment(event.target.value)}
                value={comment}
              />
            </label>
          </div>
          <div
            className={`operation-preview ${remainder < 0 ? 'error' : ''}`}
          >
            <strong>Split preview</strong>
            <span>
              {formatVolume(totalSplit)} assigned ·{' '}
              {remainder >= 0
                ? `${formatVolume(remainder)} remains in ${sourceVessel?.name ?? 'source tank'}`
                : `${formatVolume(Math.abs(remainder))} over available volume`}
            </span>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              Cancel
            </button>
            <button
              className="primary-button"
              disabled={splitRows.length === 0 || remainder < 0}
              type="submit"
            >
              Split batch
            </button>
          </div>
        </form>
      </ModalFrame>
    )
  }

  if (type === 'blend') {
    const targetVessel = vessels.find(
      (vessel) => vessel.id === blendTargetVesselId,
    )
    const targetBatch = batches.find(
      (candidate) => candidate.id === targetVessel?.batchId,
    )
    const activeSources = batches.filter(
      (candidate) =>
        candidate.status === 'active' && candidate.id !== targetBatch?.id,
    )
    const contributionTotal = blendContributions.reduce(
      (sum, contribution) => sum + (Number(contribution.volumeL) || 0),
      0,
    )
    const resultingVolume =
      (targetBatch?.currentVolumeL ?? 0) + contributionTotal
    const updateContribution = (
      key: string,
      patch: Partial<(typeof blendContributions)[number]>,
    ) => {
      setBlendContributions((current) =>
        current.map((item) =>
          item.key === key ? { ...item, ...patch } : item,
        ),
      )
    }

    return (
      <ModalFrame
        eyebrow={batch.number}
        onClose={onClose}
        title="Blend batches"
        wide
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setError(
              onBlend({
                targetVesselId: blendTargetVesselId,
                targetBatchId: targetBatch?.id,
                newBatch: targetBatch
                  ? undefined
                  : {
                      batchNumber: blendBatchNumber.trim(),
                      category: blendCategory,
                      variety: blendVariety,
                      designation: blendDesignation.trim(),
                      productionYear: batch.productionYear,
                      qualityGrade: blendQualityGrade,
                    },
                contributions: blendContributions.map((contribution) => ({
                  batchId: contribution.batchId,
                  volumeL: Number(contribution.volumeL),
                })),
                occurredAt: new Date(occurredAt).toISOString(),
                actor: currentActor(),
                comment: comment.trim(),
                confirmTargetClean: blendCleanConfirmed,
              }),
            )
          }}
        >
          {transferTargets.length === 0 ? (
            <p className="empty-modal-copy">
              No destination tank is available.
            </p>
          ) : (
            <>
              <div className="form-stack">
                <label>
                  <span>Target tank</span>
                  <select
                    onChange={(event) => {
                      const id = event.target.value
                      setBlendTargetVesselId(id)
                      setBlendCleanConfirmed(
                        vessels.find((vessel) => vessel.id === id)
                          ?.cleanliness === 'clean',
                      )
                    }}
                    value={blendTargetVesselId}
                  >
                    {transferTargets.map((vessel) => {
                      const existing = batches.find(
                        (candidate) => candidate.id === vessel.batchId,
                      )
                      return (
                        <option key={vessel.id} value={vessel.id}>
                          {vessel.name} ·{' '}
                          {existing
                            ? `${existing.number} (${formatVolume(
                                existing.currentVolumeL,
                              )})`
                            : `empty (${formatVolume(vessel.capacityL)})`}
                        </option>
                      )
                    })}
                  </select>
                </label>
              </div>

              {!targetBatch && (
                <fieldset>
                  <legend>New blend identity</legend>
                  <div className="form-grid">
                    <label>
                      <span>Batch number</span>
                      <input
                        onChange={(event) =>
                          setBlendBatchNumber(event.target.value)
                        }
                        required
                        value={blendBatchNumber}
                      />
                    </label>
                    <label>
                      <span>Category</span>
                      <input
                        onChange={(event) =>
                          setBlendCategory(event.target.value)
                        }
                        required
                        value={blendCategory}
                      />
                    </label>
                    <label>
                      <span>Variety</span>
                      <input
                        onChange={(event) =>
                          setBlendVariety(event.target.value)
                        }
                        required
                        value={blendVariety}
                      />
                    </label>
                    <label>
                      <span>Designation</span>
                      <input
                        onChange={(event) =>
                          setBlendDesignation(event.target.value)
                        }
                        required
                        value={blendDesignation}
                      />
                    </label>
                    <label>
                      <span>Quality grade</span>
                      <input
                        onChange={(event) =>
                          setBlendQualityGrade(event.target.value)
                        }
                        required
                        value={blendQualityGrade}
                      />
                    </label>
                  </div>
                </fieldset>
              )}

              <div className="blend-source-list">
                <h3>Source contributions</h3>
                {blendContributions.map((contribution) => {
                  const source = batches.find(
                    (candidate) => candidate.id === contribution.batchId,
                  )
                  return (
                    <div className="blend-source-row" key={contribution.key}>
                      <label>
                        <span>Batch</span>
                        <select
                          onChange={(event) =>
                            updateContribution(contribution.key, {
                              batchId: event.target.value,
                              volumeL: String(
                                batches.find(
                                  (candidate) =>
                                    candidate.id === event.target.value,
                                )?.currentVolumeL ?? 0,
                              ),
                            })
                          }
                          value={contribution.batchId}
                        >
                          {activeSources.map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {candidate.number} ·{' '}
                              {formatVolume(candidate.currentVolumeL)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>Contribution</span>
                        <div className="input-suffix">
                          <input
                            max={source?.currentVolumeL}
                            min="0.01"
                            onChange={(event) =>
                              updateContribution(contribution.key, {
                                volumeL: event.target.value,
                              })
                            }
                            required
                            step="any"
                            type="number"
                            value={contribution.volumeL}
                          />
                          <b>L</b>
                        </div>
                      </label>
                      {blendContributions.length > 1 && (
                        <button
                          aria-label="Remove source"
                          className="row-button"
                          onClick={() =>
                            setBlendContributions((current) =>
                              current.filter(
                                (item) => item.key !== contribution.key,
                              ),
                            )
                          }
                          type="button"
                        >
                          <Icon name="close" size={16} />
                        </button>
                      )}
                    </div>
                  )
                })}
                {blendContributions.length < activeSources.length && (
                  <button
                    className="secondary-button add-row-button"
                    onClick={() => {
                      const used = new Set(
                        blendContributions.map((item) => item.batchId),
                      )
                      const source = activeSources.find(
                        (candidate) => !used.has(candidate.id),
                      )
                      if (!source) return
                      setBlendContributions((current) => [
                        ...current,
                        {
                          key: crypto.randomUUID(),
                          batchId: source.id,
                          volumeL: String(source.currentVolumeL),
                        },
                      ])
                    }}
                    type="button"
                  >
                    <Icon name="plus" size={16} />
                    Add source
                  </button>
                )}
              </div>

              {targetVessel?.cleanliness !== 'clean' && !targetBatch && (
                <label className="confirmation-row">
                  <input
                    checked={blendCleanConfirmed}
                    onChange={(event) =>
                      setBlendCleanConfirmed(event.target.checked)
                    }
                    type="checkbox"
                  />
                  Sanitation completed before filling {targetVessel?.name}
                </label>
              )}
            </>
          )}
          <div className="form-grid operation-meta-grid">
            <label>
              <span>Occurred at</span>
              <input
                onChange={(event) => setOccurredAt(event.target.value)}
                required
                type="datetime-local"
                value={occurredAt}
              />
            </label>
            <label>
              <span>Comment</span>
              <input
                onChange={(event) => setComment(event.target.value)}
                value={comment}
              />
            </label>
          </div>
          <div
            className={`operation-preview ${
              targetVessel && resultingVolume > targetVessel.capacityL
                ? 'error'
                : ''
            }`}
          >
            <strong>Blend preview</strong>
            <span>
              {formatVolume(contributionTotal)} added ·{' '}
              {formatVolume(resultingVolume)} final in{' '}
              {targetVessel?.name ?? '—'}
            </span>
            {resultingVolume > 0 && (
              <BlendComposition
                parts={[
                  ...(targetBatch ? [{ label: targetBatch.number, volumeL: targetBatch.currentVolumeL }] : []),
                  ...blendContributions.map((contribution) => ({
                    label: batches.find((candidate) => candidate.id === contribution.batchId)?.number ?? 'Source',
                    volumeL: Number(contribution.volumeL) || 0,
                  })),
                ]}
              />
            )}
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              Cancel
            </button>
            <button
              className="primary-button"
              disabled={!targetVessel}
              type="submit"
            >
              Complete blend
            </button>
          </div>
        </form>
      </ModalFrame>
    )
  }

  if (type === 'volume') {
    return (
      <ModalFrame
        eyebrow={`${batch.number} · ${formatVolume(batch.currentVolumeL)}`}
        onClose={onClose}
        title="Change batch volume"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setError(
              onVolumeChange({
                batchId: batch.id,
                newVolumeL: Number(newVolume),
                reason: volumeReason,
                occurredAt: new Date(occurredAt).toISOString(),
                comment: comment.trim(),
              }),
            )
          }}
        >
          <div className="form-stack">
            <label>
              <span>New volume</span>
              <div className="input-suffix">
                <input
                  max={sourceVessel?.capacityL}
                  min="0.01"
                  onChange={(event) => setNewVolume(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={newVolume}
                />
                <b>L</b>
              </div>
            </label>
            <label>
              <span>Reason</span>
              <select
                onChange={(event) =>
                  setVolumeReason(
                    event.target.value as VolumeChangeInput['reason'],
                  )
                }
                value={volumeReason}
              >
                <option>Correction</option>
                <option>Evaporation</option>
                <option>Sampling</option>
                <option>Spillage</option>
                <option>Processing loss</option>
                <option>Unrecorded transfer</option>
                <option>Other</option>
              </select>
              <small>Evaporation, spillage, and processing loss count as recorded loss.</small>
            </label>
            <label>
              <span>Occurred at</span>
              <input
                onChange={(event) => setOccurredAt(event.target.value)}
                required
                type="datetime-local"
                value={occurredAt}
              />
            </label>
            <label>
              <span>Comment</span>
              <textarea
                onChange={(event) => setComment(event.target.value)}
                rows={3}
                value={comment}
              />
            </label>
          </div>
          <div className="operation-preview">
            <strong>Volume delta</strong>
            <span>
              {(Number(newVolume) || 0) - batch.currentVolumeL >= 0 ? '+' : ''}
              {formatVolume((Number(newVolume) || 0) - batch.currentVolumeL)}
            </span>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              Cancel
            </button>
            <button className="primary-button" type="submit">
              Update volume
            </button>
          </div>
        </form>
      </ModalFrame>
    )
  }

  if (type === 'treatment') {
    const selectedProduct = products.find(
      (product) => product.id === treatmentProductId,
    )
    const productLots = inventoryLots.filter(
      (lot) =>
        lot.productId === treatmentProductId && lot.currentQuantity > 0,
    )
    const selectedLot = inventoryLots.find(
      (lot) => lot.id === treatmentLotId,
    )

    const calculateQuantity = (
      dosageValue: string,
      product = selectedProduct,
      lot = selectedLot,
    ) => {
      if (!product || !lot || !dosageValue) return ''
      return quantityFromDosage(
        batch.currentVolumeL,
        Number(dosageValue),
        product.dosageUnit,
        lot.unit,
      ).toFixed(3)
    }

    return (
      <ModalFrame
        eyebrow={`${batch.number} · ${formatVolume(batch.currentVolumeL)}`}
        onClose={onClose}
        title="Apply treatment"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setError(
              onTreatment({
                batchId: batch.id,
                productId: treatmentProductId,
                lotId: treatmentLotId,
                dosage: Number(dosage),
                quantity: Number(treatmentQuantity),
                appliedAt: new Date(occurredAt).toISOString(),
                comment: comment.trim(),
              }),
            )
          }}
        >
          {availableProducts.length === 0 ? (
            <p className="empty-modal-copy">
              Receive an active product lot before applying a treatment.
            </p>
          ) : (
            <div className="form-stack">
              <label>
                <span>Product</span>
                <select
                  onChange={(event) => {
                    const product = products.find(
                      (item) => item.id === event.target.value,
                    )
                    const lot = inventoryLots.find(
                      (item) =>
                        item.productId === product?.id &&
                        item.currentQuantity > 0,
                    )
                    setTreatmentProductId(product?.id ?? '')
                    setTreatmentLotId(lot?.id ?? '')
                    const nextDosage =
                      product?.standardDosage.toString() ?? ''
                    setDosage(nextDosage)
                    if (product && lot) {
                      setTreatmentQuantity(
                        quantityFromDosage(
                          batch.currentVolumeL,
                          product.standardDosage,
                          product.dosageUnit,
                          lot.unit,
                        ).toFixed(3),
                      )
                    }
                  }}
                  value={treatmentProductId}
                >
                  {availableProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} · {product.producer}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Supplier lot</span>
                <select
                  onChange={(event) => {
                    const lot = inventoryLots.find(
                      (item) => item.id === event.target.value,
                    )
                    setTreatmentLotId(event.target.value)
                    setTreatmentQuantity(
                      calculateQuantity(dosage, selectedProduct, lot),
                    )
                  }}
                  value={treatmentLotId}
                >
                  {productLots.map((lot) => (
                    <option key={lot.id} value={lot.id}>
                      {lot.lotNumber} · {lot.currentQuantity.toLocaleString()}{' '}
                      {lot.unit} available
                    </option>
                  ))}
                </select>
              </label>
              <div className="form-grid">
                <label>
                  <span>Dosage</span>
                  <div className="input-suffix">
                    <input
                      min="0.001"
                      onChange={(event) => {
                        setDosage(event.target.value)
                        setTreatmentQuantity(
                          calculateQuantity(event.target.value),
                        )
                      }}
                      required
                      step="any"
                      type="number"
                      value={dosage}
                    />
                    <b>{selectedProduct?.dosageUnit ?? ''}</b>
                  </div>
                </label>
                <label>
                  <span>Inventory quantity</span>
                  <div className="input-suffix">
                    <input
                      min="0.001"
                      onChange={(event) => {
                        setTreatmentQuantity(event.target.value)
                        if (selectedProduct && selectedLot) {
                          setDosage(
                            dosageFromQuantity(
                              batch.currentVolumeL,
                              Number(event.target.value),
                              selectedProduct.dosageUnit,
                              selectedLot.unit,
                            ).toFixed(3),
                          )
                        }
                      }}
                      required
                      step="any"
                      type="number"
                      value={treatmentQuantity}
                    />
                    <b>{selectedLot?.unit ?? ''}</b>
                  </div>
                </label>
              </div>
              <label>
                <span>Applied at</span>
                <input
                  onChange={(event) => setOccurredAt(event.target.value)}
                  required
                  type="datetime-local"
                  value={occurredAt}
                />
              </label>
              <label>
                <span>Comment</span>
                <textarea
                  onChange={(event) => setComment(event.target.value)}
                  rows={3}
                  value={comment}
                />
              </label>
            </div>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="modal-footer">
            <button className="secondary-button" onClick={onClose} type="button">
              Cancel
            </button>
            <button
              className="primary-button"
              disabled={availableProducts.length === 0}
              type="submit"
            >
              Apply treatment
            </button>
          </div>
        </form>
      </ModalFrame>
    )
  }

  return (
    <ModalFrame eyebrow={batch.number} onClose={onClose} title="Finish batch">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setError(
            onFinish(
              batch.id,
              new Date(occurredAt).toISOString(),
              comment.trim(),
            ),
          )
        }}
      >
        <div className="cleaning-warning finish-warning">
          <Icon name="alert" size={19} />
          <div>
            <strong>This closes the active batch.</strong>
            <p>
              {sourceVessel?.name ?? 'The current tank'} will become empty and
              require sanitation. The batch record and traceability history
              remain available.
            </p>
          </div>
        </div>
        <div className="form-stack">
          <label>
            <span>Finished at</span>
            <input
              onChange={(event) => setOccurredAt(event.target.value)}
              required
              type="datetime-local"
              value={occurredAt}
            />
          </label>
          <label>
            <span>Final comment</span>
            <textarea
              onChange={(event) => setComment(event.target.value)}
              rows={3}
              value={comment}
            />
          </label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="danger-button" type="submit">
            Finish batch
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

export function AnalysisHistoryModal({
  batch,
  definition,
  onClose,
}: {
  batch?: Batch
  definition?: AnalysisDefinition
  onClose: () => void
}) {
  if (!batch || !definition) {
    return (
      <ModalFrame
        eyebrow="ANALYSIS"
        onClose={onClose}
        title="Record unavailable"
      >
        <p className="empty-modal-copy">
          This analysis definition or batch no longer exists.
        </p>
      </ModalFrame>
    )
  }
  const observations = (batch.observations ?? [])
    .filter((observation) => observation.metricId === definition.id)
    .sort(
      (left, right) =>
        new Date(right.observedAt).getTime() -
        new Date(left.observedAt).getTime(),
    )

  return (
    <ModalFrame
      eyebrow={batch.number}
      onClose={onClose}
      title={`${definition.name} history`}
      wide
    >
      <div className="modal-toolbar">
        <span>
          {observations.length} immutable reading
          {observations.length === 1 ? '' : 's'}
        </span>
        <button
          className="secondary-button"
          onClick={() =>
            downloadCsv(
              `${batch.number}-${definition.id}.csv`,
              observations.map((observation) => ({
                Batch: batch.number,
                Measurement: definition.name,
                Value: observation.value,
                Unit: definition.unit,
                ObservedAt: observation.observedAt,
                Actor: observation.actor,
              })),
            )
          }
          type="button"
        >
          <Icon name="download" size={16} />
          Export CSV
        </button>
      </div>
      <div className="table-scroll modal-table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Value</th>
              <th>Unit</th>
              <th>Recorded by</th>
            </tr>
          </thead>
          <tbody>
            {observations.map((observation) => (
              <tr key={observation.id}>
                <td>{formatDateTime(observation.observedAt)}</td>
                <td>{observation.value.toFixed(definition.decimals)}</td>
                <td>{definition.unit || '—'}</td>
                <td>{observation.actor}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {observations.length === 0 && (
          <p className="empty-modal-copy">No readings have been recorded.</p>
        )}
      </div>
    </ModalFrame>
  )
}
