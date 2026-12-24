import { Fragment, useState, type FormEvent, type ReactNode } from 'react'
import { formatDateTime, formatVolume, isOutsideRange, localDateTimeValue, nextBatchNumber, startBatch, winerySettings } from '../../domain/domain'
import { densityScale, fixed, keptReading, readingUnit, shownReading, sugarToBrix, sugarUnit } from '../../domain/density'
import { choiceOptions, formValues, valueFromDraft, type FieldDraft } from '../../domain/fields'
import { batchFormRows, batchForms, readingSetRows, setMeasurements, type ReadingRow } from '../../domain/forms'
import { downloadWorkbook } from '../../lib/download'
import type {
  AnalysisDefinition,
  Batch,
  BatchBuiltIn,
  CategoryDefinition,
  FieldValue,
  MetricId,
  Observation,
  QualityGradeDefinition,
  ReadingSet,
  VarietyDefinition,
  Vessel,
  WinerySettings,
} from '../../domain/types'
import type { BarrelStorage } from '../../domain/barrels'
import { storageText } from '../barrels/storageText'
import { GradeOptions } from './OperationDialogs'
import { strings } from '../../strings'
import { batchLabel } from '../../systems/fields'
import { useDensityScale, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Note } from '../../ui/Note'
import { CorrectReading } from './CorrectReading'
import { FieldInput } from './FieldInput'
import { useOptionAdder } from './useOptionAdder'
import { Icon, ModalFrame } from '../../ui/ui'

/** Later than now, allowing a minute for a clock that runs ahead. */
const isFuture = (ms: number) => ms > Date.now() + 60_000

export function StartBatchModal({
  batches,
  categories,
  onClose,
  onEditTank,
  onMarkClean,
  onSubmit,
  qualityGrades,
  settings,
  storage,
  varieties,
  vessel,
}: {
  batches: Batch[]
  categories: CategoryDefinition[]
  onClose: () => void
  /** Owners: leaves for the tank's own dialog, to fix or remove it. */
  onEditTank?: () => void
  onMarkClean: (vesselId: string) => string | null
  onSubmit: (values: Parameters<typeof startBatch>[2]) => string | null
  qualityGrades: QualityGradeDefinition[]
  settings: WinerySettings
  varieties: VarietyDefinition[]
  /** The tank it starts in; without one, the batch waits to be put in a tank. */
  vessel?: Vessel
  /** How the tank is kept, when it's a barrel in storage. */
  storage?: BarrelStorage | null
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
  const stored = vessel?.cleanliness === 'stored'
  const rinse = strings.barrels.rinseStart
  const [uncleanReason, setUncleanReason] = useState('')
  const varietyOptions = varietiesFor(category)
  const [batchNumber, setBatchNumber] = useState(() =>
    settings.autoBatchNumbers ? nextBatchNumber(batches, settings.batchNumberFormat) : '',
  )
  const [startingVolume, setStartingVolume] = useState(
    vessel ? String(Math.round(vessel.capacityL * 0.9)) : '',
  )
  const [qualityGrade, setQualityGrade] = useState(
    () => qualityGrades.find((grade) => grade.active)?.name ?? '',
  )
  // Left blank rather than guessed; a batch can start without it.
  const [startingSugar, setStartingSugar] = useState('')
  // Typed in the winery's unit as the dialog opened, and kept as °Brix.
  const live = useDensityScale()
  const [densityUnit] = useState(live.unit)
  const sugar = densityScale(sugarUnit(densityUnit))
  const [error, setError] = useState<string | null>(null)
  const { data } = useWinery()
  // What the chosen batch form asks for (#9), in its order.
  const forms = batchForms(settings)
  const [formId, setFormId] = useState(forms[0].id)
  const form = forms.find((item) => item.id === formId) ?? forms[0]
  const rows = batchFormRows(form, settings.fields ?? [])
  const label = (key: BatchBuiltIn) => batchLabel(settings, key)
  const asks = (key: BatchBuiltIn) => rows.find((row) => 'builtIn' in row && row.builtIn === key)
  const [designation, setDesignation] = useState('')
  // The winery's fields as typed, by field id; kept while another form is tried.
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>({})
  const addOption = useOptionAdder()

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const startedMs = Date.parse(startedAt)
    if (!Number.isFinite(startedMs)) {
      setError('Enter when the batch started.')
      return
    }
    if (isFuture(startedMs)) {
      setError("The start can't be in the future.")
      return
    }
    const fieldRows = rows.flatMap((row) => ('field' in row ? [row] : []))
    const { values, invalid } = formValues(fieldRows, drafts)
    if (invalid) {
      setError(strings.batches.start.numberInvalid(invalid))
      return
    }
    const empty = { designation: designation.trim() === '', sugar: startingSugar.trim() === '' } as Partial<Record<BatchBuiltIn, boolean>>
    const missing = rows
      .filter((row) => row.required && ('field' in row ? valueFromDraft(row.field, drafts[row.field.id]) === undefined : empty[row.builtIn]))
      .map((row) => ('field' in row ? row.field.label : label(row.builtIn)))
    if (missing.length > 0) {
      setError(strings.batches.start.required(missing))
      return
    }
    const result = onSubmit({
      vesselId: vessel?.id ?? null,
      category,
      variety,
      batchNumber: batchNumber.trim(),
      startingVolumeL: Number(startingVolume),
      // A form without a grade starts the batch without one.
      qualityGrade: asks('grade') ? qualityGrade : '',
      startingSugarBrix: !asks('sugar') || startingSugar.trim() === '' ? null : sugarToBrix(Number(startingSugar), densityUnit),
      startedAt: new Date(startedMs).toISOString(),
      confirmClean: false,
      uncleanReason: vessel && vessel.cleanliness !== 'clean' && startUnclean ? uncleanReason : undefined,
      designation: asks('designation') ? designation : undefined,
      fields: Object.keys(values).length > 0 ? values : undefined,
    })
    setError(result)
  }

  // The app's fields, as the form names them.
  const builtIns: Record<BatchBuiltIn, (required: boolean) => ReactNode> = {
    category: () => (
      <label>
        <span>{label('category')}</span>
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
    ),
    variety: () => (
      <label>
        <span>{label('variety')}</span>
        <select
          onChange={(event) => setVariety(event.target.value)}
          value={variety}
        >
          {varietyOptions.map((option) => (
            <option key={option.id}>{option.name}</option>
          ))}
        </select>
      </label>
    ),
    started: () => (
      <label>
        <span>{label('started')}</span>
        <input
          onChange={(event) => setStartedAt(event.target.value)}
          required
          type="datetime-local"
          value={startedAt}
        />
      </label>
    ),
    number: () => (
      <label>
        <span>{label('number')}</span>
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
    ),
    volume: () => (
      <label>
        <span>{label('volume')}</span>
        <div className="input-suffix">
          <input
            max={vessel?.capacityL}
            min="1"
            onChange={(event) => setStartingVolume(event.target.value)}
            required
            type="number"
            value={startingVolume}
          />
          <b>L</b>
        </div>
        {vessel && <small>{strings.batches.tankCapacity(formatVolume(vessel.capacityL))}</small>}
      </label>
    ),
    grade: () => (
      <label>
        <span>{label('grade')}</span>
        <select
          onChange={(event) => setQualityGrade(event.target.value)}
          value={qualityGrade}
        >
          <GradeOptions current={qualityGrade} grades={qualityGrades} />
        </select>
      </label>
    ),
    sugar: (required) => (
      <label>
        <span>{label('sugar')}</span>
        <div className="input-suffix">
          <input
            min="0"
            onChange={(event) => setStartingSugar(event.target.value)}
            placeholder={required ? undefined : strings.common.optional}
            required={required}
            step={sugar.step}
            type="number"
            value={startingSugar}
          />
          <b>{sugar.label}</b>
        </div>
      </label>
    ),
    designation: (required) => (
      <label>
        <span>{label('designation')}</span>
        <input onChange={(event) => setDesignation(event.target.value)} required={required} value={designation} />
        {!required && <small>{strings.batches.start.designationHint}</small>}
      </label>
    ),
  }

  return (
    <ModalFrame
      eyebrow={vessel ? `START IN ${vessel.name}` : strings.batches.waiting.startEyebrow}
      onClose={onClose}
      title="New wine batch"
      wide
    >
      <form onSubmit={handleSubmit}>
        {vessel && vessel.cleanliness !== 'clean' && (
          <div className="cleaning-warning">
            <Icon name="alert" size={19} />
            <div>
              {stored ? (
                <>
                  <strong>{rinse.title(vessel.name)}</strong>
                  <p>{rinse.detail(storage ? storageText(storage) : strings.barrels.storage.unknown)}</p>
                </>
              ) : (
                <>
                  <strong>{vessel.name} needs cleaning.</strong>
                  <p>Record the cleaning first, or start without it and say why.</p>
                </>
              )}
              <button
                className="secondary-button"
                onClick={() => setError(onMarkClean(vessel.id))}
                type="button"
              >
                <Icon name="spark" size={15} />
                {stored ? rinse.done : 'Mark as cleaned now'}
              </button>
              <label>
                <input
                  checked={startUnclean}
                  onChange={(event) => setStartUnclean(event.target.checked)}
                  type="checkbox"
                />
                {stored ? rinse.skip : 'Start without cleaning'}
              </label>
              {startUnclean && (
                <input
                  aria-label={stored ? rinse.reason : 'Reason for starting without cleaning'}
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
          {forms.length > 1 && (
            <label>
              <span>{strings.batches.start.form}</span>
              <select onChange={(event) => setFormId(event.target.value)} value={form.id}>
                {forms.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {rows.map((row) =>
            'field' in row ? (
              <FieldInput
                addError={addOption.error}
                draft={drafts[row.field.id] ?? (row.field.type === 'choice' && row.field.multiple ? [] : '')}
                field={row.field}
                key={row.field.id}
                onAddOption={addOption.adder(row.field)}
                onChange={(next) => setDrafts((current) => ({ ...current, [row.field.id]: next }))}
                options={choiceOptions(row.field.source, data.state)}
                required={row.required}
              />
            ) : (
              <Fragment key={row.builtIn}>{builtIns[row.builtIn](row.required)}</Fragment>
            ),
          )}
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          {onEditTank && (
            <button className="secondary-button footer-start" onClick={onEditTank} type="button">
              <Icon name="pencil" size={16} />
              {strings.tanks.editTitle}
            </button>
          )}
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" type="submit">
            <Icon name="check" size={17} />
            Start batch
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

export function ObservationModal({
  batch,
  definitions,
  initialSetId,
  onClose,
  onSubmit,
  sets,
  submitLabel,
}: {
  batch: Batch
  definitions: AnalysisDefinition[]
  /** A reading set to start with, such as the one a work order asks for (#15). */
  initialSetId?: string
  onClose: () => void
  /** The readings, when they were taken, and the values of the set's fields given with them (#8). */
  onSubmit: (readings: Array<{ metricId: MetricId; value: number }>, observedAt: string, fields?: Record<string, FieldValue>) => string | null
  /** The winery's reading sets, offered before single measurements (#8). */
  sets: ReadingSet[]
  /** Replaces "Save reading", for example when finalizing a work order. */
  submitLabel?: string
}) {
  const r = strings.readings
  const { data } = useWinery()
  const fields = winerySettings(data.state.settings).fields ?? []
  const visibleDefinitions = definitions.filter((item) => !item.hidden)
  const offeredSets = sets.filter((set) => setMeasurements(set, definitions).length > 0)
  const initialDefinition =
    visibleDefinitions.find((item) => item.id === 'density') ??
    visibleDefinitions[0]
  // A measurement's id, or "set:" and a reading set's.
  const [choice, setChoice] = useState(
    initialSetId && offeredSets.some((set) => set.id === initialSetId) ? `set:${initialSetId}` : (initialDefinition?.id ?? ''),
  )
  // Measurements added to those chosen, as for a lab report with more values than a set (#8).
  const [added, setAdded] = useState<MetricId[]>([])
  const rowsFor = (next: string) => {
    const set = offeredSets.find((item) => `set:${item.id}` === next)
    return set ? setMeasurements(set, definitions) : visibleDefinitions.filter((item) => item.id === next)
  }
  const defaultText = (item: AnalysisDefinition) => item.defaultValue?.toString() ?? ''
  // One measurement starts at its default; several start empty, so nothing untaken is saved.
  const startValues = (next: string, several: boolean) =>
    Object.fromEntries(rowsFor(next).map((item) => [item.id, item.id === next && !several ? defaultText(item) : '']))
  // The unit each value is typed in, kept from when it was chosen: a unit changed
  // meanwhile on another device can't change what the typed number means (#6).
  const startUnits = (next: string) => Object.fromEntries(rowsFor(next).map((item) => [item.id, item.unit]))
  const [values, setValues] = useState<Record<MetricId, string>>(() => startValues(choice, false))
  const [entryUnits, setEntryUnits] = useState<Record<MetricId, string>>(() => startUnits(choice))
  const [observedAt, setObservedAt] = useState(localDateTimeValue())
  const [error, setError] = useState<string | null>(null)
  const chosen = rowsFor(choice)
  const rows = [
    ...chosen,
    ...added.flatMap((id) => visibleDefinitions.filter((item) => item.id === id && !chosen.includes(item))),
  ]
  const single = !choice.startsWith('set:') && rows.length === 1
  const addable = visibleDefinitions.filter((item) => !rows.includes(item))
  // What the dialog asks, in order: a set's measurements and fields, then the measurements added.
  const chosenSet = offeredSets.find((item) => `set:${item.id}` === choice)
  const shown: ReadingRow[] = [
    ...(chosenSet ? readingSetRows(chosenSet, definitions, fields) : chosen.map((definition) => ({ definition }))),
    ...rows.filter((item) => !chosen.includes(item)).map((definition) => ({ definition })),
  ]
  const fieldRows = shown.flatMap((row) => ('field' in row ? [row] : []))
  // The set's fields as typed, by field id; kept while another set is tried.
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>({})
  const addOption = useOptionAdder()

  const choose = (next: string) => {
    setChoice(next)
    // Measurements added stay, with what was typed for them and its unit.
    const kept = <T,>(current: Record<MetricId, T>) => Object.fromEntries(added.flatMap((id) => (id in current ? [[id, current[id]]] : [])))
    setValues((current) => ({ ...startValues(next, added.some((id) => id !== next)), ...kept(current) }))
    setEntryUnits((current) => ({ ...startUnits(next), ...kept(current) }))
  }

  const add = (id: MetricId) => {
    const definition = visibleDefinitions.find((item) => item.id === id)
    if (!definition) return
    setAdded((current) => [...current, id])
    setValues((current) => {
      // A lone measurement still at its default empties: with several, only what's typed is saved.
      const lone = single ? rows[0] : undefined
      const emptied = lone && current[lone.id] === defaultText(lone) ? { [lone.id]: '' } : {}
      return { ...current, ...emptied, [id]: '' }
    })
    setEntryUnits((current) => ({ ...current, [id]: definition.unit }))
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const filled = rows.filter((item) => (values[item.id] ?? '').trim() !== '')
    if (filled.length === 0) {
      setError(r.noneEntered)
      return
    }
    const answers = formValues(fieldRows, drafts)
    if (answers.missing.length > 0) {
      setError(strings.batches.start.required(answers.missing))
      return
    }
    // A density is kept as SG whatever unit it's read in.
    const result = onSubmit(
      filled.map((item) => ({
        metricId: item.id,
        value: keptReading({ id: item.id, unit: entryUnits[item.id] ?? item.unit }, Number(values[item.id])),
      })),
      new Date(observedAt).toISOString(),
      Object.keys(answers.values).length > 0 ? answers.values : undefined,
    )
    setError(result)
  }

  return (
    <ModalFrame eyebrow={batch.number} onClose={onClose} title={r.title}>
      <form onSubmit={handleSubmit}>
        <div className="form-stack">
          <label>
            <span>Measurement</span>
            <select onChange={(event) => choose(event.target.value)} value={choice}>
              {offeredSets.length > 0 && (
                <optgroup label={r.sets}>
                  {offeredSets.map((set) => (
                    <option key={set.id} value={`set:${set.id}`}>
                      {set.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label={r.one}>
                {visibleDefinitions.map((metric) => (
                  <option key={metric.id} value={metric.id}>
                    {metric.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          {shown.map((row) => {
            if ('field' in row) {
              return (
                <FieldInput
                  addError={addOption.error}
                  draft={drafts[row.field.id] ?? (row.field.type === 'choice' && row.field.multiple ? [] : '')}
                  field={row.field}
                  key={row.field.id}
                  onAddOption={addOption.adder(row.field)}
                  onChange={(next) => setDrafts((current) => ({ ...current, [row.field.id]: next }))}
                  options={choiceOptions(row.field.source, data.state)}
                  required={row.required}
                />
              )
            }
            const item = row.definition
            const entry = { id: item.id, unit: entryUnits[item.id] ?? item.unit }
            const value = values[item.id] ?? ''
            return (
              <Fragment key={item.id}>
                <label>
                  <span>{single ? 'Value' : item.name}</span>
                  <div className="input-suffix">
                    <input
                      onChange={(event) => setValues((current) => ({ ...current, [item.id]: event.target.value }))}
                      required={single}
                      step="any"
                      type="number"
                      value={value}
                    />
                    <b>{readingUnit(entry)}</b>
                  </div>
                </label>
                {item.unit === entry.unit && value !== '' && isOutsideRange(Number(value), item) && (
                  <Note>{r.outsideRange(item.name, r.range(item.min, item.max, readingUnit(item)))}</Note>
                )}
              </Fragment>
            )
          })}
          {addable.length > 0 && (
            <label>
              <span>{r.addMeasurement}</span>
              <select onChange={(event) => event.target.value && add(event.target.value)} value="">
                <option value="">{r.chooseMeasurement}</option>
                {addable.map((metric) => (
                  <option key={metric.id} value={metric.id}>
                    {metric.name}
                  </option>
                ))}
              </select>
            </label>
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
            {submitLabel ?? (rows.length === 1 ? r.saveOne : r.saveSeveral)}
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

/** A reading's value, flagged when outside its range, with the value first recorded if corrected. */
function readingText(observation: Observation, definition: AnalysisDefinition) {
  const format = (kept: number) => fixed(shownReading(definition, kept), definition.decimals)
  const value = format(observation.value)
  const shown = isOutsideRange(shownReading(definition, observation.value), definition) ? strings.readings.flagged(value) : value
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
                Value: shownReading(definition, observation.value),
                Unit: readingUnit(definition),
                'Observed at': new Date(observation.observedAt),
                Actor: observation.actor,
                Corrections: (observation.corrections ?? [])
                  .map((correction) => `${shownReading(definition, correction.from)} by ${correction.actor}: ${correction.reason}`)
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
                <td>{readingUnit(definition) || '—'}</td>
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
