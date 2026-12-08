import { useState, type FormEvent } from 'react'
import { formatDateTime, formatVolume, isOutsideRange, localDateTimeValue, nextBatchNumber, startBatch } from '../../domain/domain'
import { downloadWorkbook } from '../../lib/download'
import type {
  AnalysisDefinition,
  Batch,
  CategoryDefinition,
  MetricId,
  Observation,
  QualityGradeDefinition,
  VarietyDefinition,
  Vessel,
  WinerySettings,
} from '../../domain/types'
import { GradeOptions } from './OperationDialogs'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Note } from '../../ui/Note'
import { CorrectReading } from './CorrectReading'
import { Icon, ModalFrame } from '../../ui/ui'

export function StartBatchModal({
  batches,
  categories,
  onClose,
  onMarkClean,
  onSubmit,
  qualityGrades,
  settings,
  varieties,
  vessel,
}: {
  batches: Batch[]
  categories: CategoryDefinition[]
  onClose: () => void
  onMarkClean: (vesselId: string) => string | null
  onSubmit: (values: Parameters<typeof startBatch>[2]) => string | null
  qualityGrades: QualityGradeDefinition[]
  settings: WinerySettings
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
  const [batchNumber, setBatchNumber] = useState(() =>
    settings.autoBatchNumbers ? nextBatchNumber(batches, settings.batchNumberFormat) : '',
  )
  const [startingVolume, setStartingVolume] = useState(
    String(Math.round(vessel.capacityL * 0.9)),
  )
  const [qualityGrade, setQualityGrade] = useState(
    () => qualityGrades.find((grade) => grade.active)?.name ?? '',
  )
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
          <button
            aria-label={strings.common.close}
            className="icon-button"
            onClick={onClose}
            title={strings.common.close}
            type="button"
          >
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
              <small>
                {settings.autoBatchNumbers
                  ? 'Generated automatically; you can override it.'
                  : 'Enter this batch’s number.'}
              </small>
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
                <GradeOptions current={qualityGrade} grades={qualityGrades} />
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
  submitLabel,
}: {
  batch: Batch
  definitions: AnalysisDefinition[]
  onClose: () => void
  onSubmit: (metricId: MetricId, value: number, observedAt: string) => string | null
  /** Replaces "Save reading", for example when finalizing a work order. */
  submitLabel?: string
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
        data-surface="dark"
        role="dialog"
      >
        <div className="modal-header">
          <div>
            <p>{batch.number}</p>
            <h2 id="observation-title">Record a reading</h2>
          </div>
          <button
            aria-label={strings.common.close}
            className="icon-button"
            onClick={onClose}
            title={strings.common.close}
            type="button"
          >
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
            {selectedMetric && value !== '' && isOutsideRange(Number(value), selectedMetric) && (
              <Note>
                {strings.readings.outsideRange(
                  selectedMetric.name,
                  strings.readings.range(selectedMetric.min, selectedMetric.max, selectedMetric.unit),
                )}
              </Note>
            )}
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
              {submitLabel ?? 'Save reading'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

/** A reading's value, flagged when outside its range, with the value first recorded if corrected. */
function readingText(observation: Observation, definition: AnalysisDefinition) {
  const format = (value: number) => value.toFixed(definition.decimals)
  const value = format(observation.value)
  const shown = isOutsideRange(observation.value, definition) ? strings.readings.flagged(value) : value
  const original = observation.corrections?.[0]?.from
  return original === undefined ? shown : strings.readings.wasValue(shown, format(original))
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
  const { can } = useWinery()
  const [correctingId, setCorrectingId] = useState<string | null>(null)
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
  const correcting = observations.find((observation) => observation.id === correctingId)

  return (
    <ModalFrame
      eyebrow={batch.number}
      onClose={onClose}
      title={`${definition.name} history`}
      wide
    >
      <div className="modal-toolbar">
        <span>{strings.readings.count(observations.length)}</span>
        <button
          className="secondary-button"
          onClick={() =>
            downloadWorkbook(
              `${batch.number}-${definition.id}.xlsx`,
              strings.exports.sheets.readings,
              observations.map((observation) => ({
                Batch: batch.number,
                Measurement: definition.name,
                Value: observation.value,
                Unit: definition.unit,
                'Observed at': new Date(observation.observedAt),
                Actor: observation.actor,
                Corrections: (observation.corrections ?? [])
                  .map((correction) => `${correction.from} by ${correction.actor}: ${correction.reason}`)
                  .join('; '),
              })),
            )
          }
          type="button"
        >
          <Icon name="download" size={16} />
          {strings.exports.button}
        </button>
      </div>
      {correcting && (
        <CorrectReading
          batch={batch}
          definition={definition}
          key={correcting.id}
          onDone={() => setCorrectingId(null)}
          reading={correcting}
        />
      )}
      <div className="table-scroll modal-table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Value</th>
              <th>Unit</th>
              <th>Recorded by</th>
              {can.manage && <th>{strings.readings.correctionColumn}</th>}
            </tr>
          </thead>
          <tbody>
            {observations.map((observation) => (
              <tr key={observation.id}>
                <td>{formatDateTime(observation.observedAt)}</td>
                <td>{readingText(observation, definition)}</td>
                <td>{definition.unit || '—'}</td>
                <td>{observation.actor}</td>
                {can.manage && (
                  <td>
                    <Button
                      aria-label={strings.readings.correctItem(formatDateTime(observation.observedAt))}
                      onClick={() => setCorrectingId(observation.id)}
                      size="small"
                    >
                      {strings.readings.correct}
                    </Button>
                  </td>
                )}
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
