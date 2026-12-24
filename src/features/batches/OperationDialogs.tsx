import { formatNumber } from '../../domain/format'
import { useState, type FormEvent } from 'react'
import {
  currentActor,
  dosageFromQuantity,
  formatVolume,
  isWorkable,
  localDateTimeValue,
  nextBatchNumber,
  nextBatchNumbers,
  nextPartNumbers,
  fillInOrder,
  proposeSplitVolumes,
  quantityFromDosage,
  winerySettings,
} from '../../domain/domain'
import {
  amountText,
  convertDosage,
  dosageUnitsFor,
  doseTotal,
  gramsText,
  isWeightDose,
  measuresIngredient,
} from '../../domain/dosage'
import type {
  Batch,
  BlendBatchesInput,
  DosageUnit,
  FieldValue,
  InventoryLot,
  PackagedOutput,
  PackageKind,
  QualityGradeDefinition,
  RackBatchInput,
  SplitBatchInput,
  TreatmentApplicationInput,
  TreatmentProduct,
  Vessel,
  VolumeChangeInput,
  WebLink,
  WinerySettings,
} from '../../domain/types'
import { choiceOptions, draftFromValue, formValues, wineryFields, type FieldDraft } from '../../domain/fields'
import { isLotUsable, lotLabel } from '../../domain/inventory'
import { containerSizes, formatSize, isContainer, packageKinds, packagedVolume } from '../../domain/packaging'
import { emptyTankState, fillCheck } from '../tanks/fillCheck'
import { strings } from '../../strings'
import { batchLabel } from '../../systems/fields'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import footerStyles from './OperationFooter.module.css'
import { LinkEditor } from '../../ui/LinkEditor'
import { LinkList } from '../../ui/LinkList'
import { Note } from '../../ui/Note'
import { Icon, ModalFrame } from '../../ui/ui'
import { ChooseOnMap, ChooseSeveralOnMap } from '../cellar/TankPicker'
import { FieldInput } from './FieldInput'
import { FiltrationFields } from './FiltrationFields'
import { TankRows } from './TankRows'
import { proposeRows, reachedRows, rowsVolume, tankRow, type TankRow } from './tankRowVolumes'
import { useFiltration } from './useFiltration'
import { useOptionAdder } from './useOptionAdder'

/** How an operation dialog is used: done now, planned as a work order, or finishing an order's plan. */
type PlanProps<Input> = {
  /** Values to start from, such as a work order's plan. */
  initial?: Input
  /** Shows "Plan as work order", which hands over the operation instead of doing it. */
  onPlan?: (input: Input) => void
  /** Only plans, for a work order being made: the main button hands the operation over. */
  planOnly?: boolean
  /** Replaces the main button's label, for example when finalizing an order. */
  submitLabel?: string
}

/** True when the form was sent with the "Plan as work order" button. */
const isPlanSubmit = (event: FormEvent<HTMLFormElement>) =>
  ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'plan'

/** Cancel, an optional "Plan as work order", and the main button of an operation dialog. */
function OperationFooter({
  disabled = false,
  label,
  onClose,
  planning,
  planOnly = false,
  submitLabel,
}: {
  disabled?: boolean
  label: string
  onClose: () => void
  planning: boolean
  planOnly?: boolean
  submitLabel?: string
}) {
  return (
    <div className="modal-footer">
      <Button onClick={onClose}>{strings.common.cancel}</Button>
      <Button
        className={footerStyles.main}
        disabled={disabled}
        icon="check"
        type="submit"
        value={planOnly ? 'plan' : undefined}
        variant="primary"
      >
        {submitLabel ?? label}
      </Button>
      {planning && !planOnly && (
        <Button disabled={disabled} name="intent" type="submit" value="plan">
          {strings.workOrders.planInstead}
        </Button>
      )}
    </div>
  )
}

const compositionColours = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
]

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

/** The active quality grades, plus `current` if it has since been switched off. */
export function GradeOptions({ current, grades }: { current?: string; grades: QualityGradeDefinition[] }) {
  const names = grades.filter((grade) => grade.active).map((grade) => grade.name)
  if (current && !names.includes(current)) names.push(current)
  if (names.length === 0) return <option value="">No grades set up</option>
  // A batch started with a form that doesn't ask for a grade has none until one is chosen.
  const none = current === '' && (
    <option key="none" value="">
      {strings.batches.start.noChoice}
    </option>
  )
  return [none, ...names.map((name) => <option key={name}>{name}</option>)]
}

/** Edits a batch's designation, quality grade, links, and the winery's own fields (#9). */
export function BatchDetailsDialog({
  batch,
  onClose,
  onUpdateDetails,
  qualityGrades,
}: {
  batch: Batch
  onClose: () => void
  onUpdateDetails: (
    batchId: string,
    designation: string,
    qualityGrade: string,
    links: WebLink[],
    fields: Record<string, FieldValue>,
  ) => string | null
  qualityGrades: QualityGradeDefinition[]
}) {
  const { state } = useWinery().data
  const settings = winerySettings(state.settings)
  // The fields in use; values of those turned off stay as they are.
  const fields = wineryFields(settings, 'batch').filter((field) => field.active)
  const [designation, setDesignation] = useState(batch.designation)
  const [qualityGrade, setQualityGrade] = useState(batch.qualityGrade)
  const [links, setLinks] = useState(batch.links ?? [])
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>(() =>
    Object.fromEntries(fields.map((field) => [field.id, draftFromValue(field, batch.fields?.[field.id])])),
  )
  const addOption = useOptionAdder()
  const [error, setError] = useState<string | null>(null)

  return (
    <ModalFrame
      eyebrow={batch.number}
      onClose={onClose}
      title="Edit batch details"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const { values, invalid } = formValues(fields.map((field) => ({ field, required: false })), drafts)
          if (invalid) {
            setError(strings.batches.start.numberInvalid(invalid))
            return
          }
          const kept = Object.entries(batch.fields ?? {}).filter(([id]) => !fields.some((field) => field.id === id))
          setError(
            onUpdateDetails(
              batch.id,
              designation,
              qualityGrade,
              links,
              { ...Object.fromEntries(kept), ...values },
            ),
          )
        }}
      >
        <div className="form-stack">
          <label>
            <span>{batchLabel(settings, 'designation')}</span>
            <input
              onChange={(event) => setDesignation(event.target.value)}
              required
              value={designation}
            />
          </label>
          <label>
            <span>{batchLabel(settings, 'grade')}</span>
            <select
              onChange={(event) => setQualityGrade(event.target.value)}
              value={qualityGrade}
            >
              <GradeOptions current={qualityGrade} grades={qualityGrades} />
            </select>
          </label>
          {fields.map((field) => (
            <FieldInput
              addError={addOption.error}
              draft={drafts[field.id]}
              field={field}
              key={field.id}
              onAddOption={addOption.adder(field)}
              onChange={(next) => setDrafts((current) => ({ ...current, [field.id]: next }))}
              options={choiceOptions(field.source, state)}
              required={false}
            />
          ))}
          <LinkEditor links={links} onChange={setLinks} />
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" type="submit">
            <Icon name="check" size={16} />
            Save details
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

/**
 * Racks a batch into empty tanks. All of it into one moves the batch as it
 * is; into several, or with some left behind, it becomes parts of one wine.
 */
export function RackDialog({
  filtered,
  initial,
  onPlan,
  planOnly,
  submitLabel,
  batch,
  batches,
  onClose,
  onRack,
  vessels,
}: {
  batch: Batch
  batches: Batch[]
  onClose: () => void
  /** Starts with Filtered ticked, as a Filtration order plans it (#15). */
  filtered?: boolean
  onRack: (input: RackBatchInput) => string | null
  vessels: Vessel[]
} & PlanProps<RackBatchInput>) {
  const r = strings.rack
  const sourceVessel = vessels.find((vessel) => vessel.id === batch.vesselId)
  const emptyVessels = vessels.filter(
    (vessel) => !vessel.batchId && vessel.id !== sourceVessel?.id,
  )
  const vesselOf = (id: string) => vessels.find((vessel) => vessel.id === id)
  const capacityOf = (id: string) => vesselOf(id)?.capacityL ?? 0
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue())
  const [comment, setComment] = useState(initial?.comment ?? '')
  const [error, setError] = useState<string | null>(null)
  const [loss, setLoss] = useState(String(initial?.lossVolumeL ?? 0))
  const filtration = useFiltration(initial?.filtration ?? (filtered ? { fields: {} } : undefined))
  const [rows, setRows] = useState<TankRow[]>(() => {
    // A plan for several tanks keeps its volumes; one for a single tank takes all of it.
    if (initial?.destinations) {
      return initial.destinations.map((item) => tankRow(vesselOf(item.vesselId), item.volumeL, item.confirmClean))
    }
    const first = vesselOf(initial?.destinationVesselId ?? emptyVessels[0]?.id ?? '')
    if (!first) return []
    return proposeRows(
      [tankRow(first, undefined, initial?.confirmClean)],
      batch.currentVolumeL - (initial?.lossVolumeL ?? 0),
      vessels,
    )
  })
  // Tanks chosen together that the wine doesn't reach are left out.
  const [leftOut, setLeftOut] = useState(0)
  const lossL = Number(loss) || 0
  const change = (next: TankRow[]) => {
    // Ticking a tank keeps the note on tanks left out; changing the tanks drops it.
    if (next.map((row) => row.vesselId).join() !== rows.map((row) => row.vesselId).join()) setLeftOut(0)
    setRows(proposeRows(next, batch.currentVolumeL - lossL, vessels))
  }
  const changeLoss = (value: string) => {
    setLoss(value)
    setRows(proposeRows(rows, batch.currentVolumeL - (Number(value) || 0), vessels))
  }
  const useTanks = (ids: string[]) => {
    const chosen = ids.flatMap((id) => emptyVessels.filter((vessel) => vessel.id === id)).map((vessel) => tankRow(vessel))
    const reached = reachedRows(chosen, batch.currentVolumeL - lossL, vessels)
    if (reached.length === 0) return
    setRows(proposeRows(reached, batch.currentVolumeL - lossL, vessels))
    setLeftOut(chosen.length - reached.length)
  }

  const moved = rows.reduce((sum, row) => sum + (Number(row.volumeL) || 0), 0)
  const rest = Math.round((batch.currentVolumeL - lossL - moved) * 1000) / 1000
  const intoParts = rows.length > 1 || rest > 0
  const wine = batch.partOf ? batches.find((item) => item.id === batch.partOf) : batch
  // What stays of a whole wine is a part too; a part keeps what stays of it.
  const restPart = rest > 0 && !batch.partOf
  const numbers = intoParts && wine ? nextPartNumbers(wine, batches, rows.length + (restPart ? 1 : 0)) : []
  const tankName = (id: string) => vesselOf(id)?.name ?? '—'
  const source = sourceVessel?.name ?? 'the source'
  const full =
    rest > 0 && rows.length > 0 && rows.every((row) => !row.typed && Number(row.volumeL) >= capacityOf(row.vesselId))
  const list = [
    ...rows.map((row, index) => r.partIn(numbers[index], tankName(row.vesselId))),
    ...(restPart ? [r.partStays(numbers[rows.length], source)] : []),
  ].join(', ')
  const result =
    rest < 0
      ? r.over(formatVolume(-rest))
      : !intoParts
        ? r.moves(source, tankName(rows[0]?.vesselId ?? ''))
        : batch.partOf
          ? `${r.newParts(wine?.number ?? '', list)} ${
              rest > 0 ? r.partKeeps(batch.number, formatVolume(rest), source) : r.partEnds(batch.number, source)
            }`
          : `${r.parts(batch.number, list)}${rest > 0 ? '' : ` ${r.empties(source)}`}`

  return (
    <ModalFrame
      eyebrow={`${batch.number} · ${sourceVessel?.name ?? 'NO TANK'} · ${formatVolume(batch.currentVolumeL)}`}
      onClose={onClose}
      title="Rack batch"
      wide
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const { filtration: recorded, problem } = filtration.read()
          if (problem) {
            setError(problem)
            return
          }
          const input: RackBatchInput = {
            batchId: batch.id,
            destinationVesselId: rows[0]?.vesselId ?? '',
            lossVolumeL: Number(loss),
            occurredAt: new Date(occurredAt).toISOString(),
            comment: comment.trim(),
            confirmClean: rows[0]?.confirmClean ?? false,
            // All of it into one tank saves as a rack always has.
            ...(intoParts
              ? {
                  destinations: rows.map((row) => ({
                    vesselId: row.vesselId,
                    volumeL: Number(row.volumeL),
                    confirmClean: row.confirmClean,
                  })),
                }
              : {}),
            ...(recorded ? { filtration: recorded } : {}),
          }
          if (isPlanSubmit(event)) onPlan?.(input)
          else setError(onRack(input))
        }}
      >
        {emptyVessels.length === 0 ? (
          <p className="empty-modal-copy">
            No empty destination tanks are available.
          </p>
        ) : (
          <div className="form-stack">
            <TankRows
              label="Destination tank"
              offered={emptyVessels}
              onChange={change}
              onChooseSeveral={useTanks}
              option={(item) => `${item.name} · ${formatVolume(item.capacityL)} · ${emptyTankState(item, 'clean')}`}
              rows={rows}
              vessels={vessels}
            />
            {leftOut > 0 && <Note>{strings.split.unneeded(leftOut, formatVolume(batch.currentVolumeL - lossL))}</Note>}
            {full && (
              <Note>
                {r.full(
                  formatVolume(rows.reduce((sum, row) => sum + capacityOf(row.vesselId), 0)),
                  formatVolume(rest),
                  source,
                )}
              </Note>
            )}
            <div className="form-grid">
              <label>
                <span>Racking loss</span>
                <div className="input-suffix">
                  <input
                    min="0"
                    onChange={(event) => changeLoss(event.target.value)}
                    required
                    step="any"
                    type="number"
                    value={loss}
                  />
                  <b>L</b>
                </div>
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
            </div>
            <FiltrationFields filtration={filtration} />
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
        <div className={`operation-preview ${rest < 0 ? 'error' : ''}`}>
          <strong>Result</strong>
          <span>{result}</span>
        </div>
        <OperationFooter
          disabled={emptyVessels.length === 0 || rows.length === 0 || rest < 0}
          label="Rack batch"
          onClose={onClose}
          planning={Boolean(onPlan)}
          planOnly={planOnly}
          submitLabel={submitLabel}
        />
      </form>
    </ModalFrame>
  )
}

/**
 * Puts a batch that isn't in a tank into one. An empty tank takes it; a full
 * one combines it with its batch, or both make a new batch.
 */
export function PutInTankDialog({
  batch,
  batches,
  initialVesselId,
  onBlend,
  onClose,
  onRack,
  settings,
  vessels,
}: {
  batch: Batch
  batches: Batch[]
  /** A tank already chosen, such as the empty one clicked on the map. */
  initialVesselId?: string
  onBlend: (input: BlendBatchesInput) => string | null
  onClose: () => void
  onRack: (input: RackBatchInput) => string | null
  settings: WinerySettings
  vessels: Vessel[]
}) {
  const w = strings.batches.waiting
  const c = strings.common
  const occupantOf = (vessel?: Vessel) =>
    batches.find((item) => item.id === vessel?.batchId && item.status === 'active')
  // Empty tanks, and those whose batch it can join.
  const tanks = vessels.filter((vessel) => !vessel.batchId || occupantOf(vessel))
  const firstEmpty =
    tanks.find((vessel) => !vessel.batchId && vessel.cleanliness === 'clean') ?? tanks.find((vessel) => !vessel.batchId)
  const [vesselId, setVesselId] = useState(initialVesselId ?? firstEmpty?.id ?? tanks[0]?.id ?? '')
  const vessel = vessels.find((item) => item.id === vesselId)
  const occupant = occupantOf(vessel)
  const [loss, setLoss] = useState('0')
  const [cleaned, setCleaned] = useState(vessel?.cleanliness === 'clean')
  const [asNew, setAsNew] = useState(false)
  const [newNumber, setNewNumber] = useState(() =>
    settings.autoBatchNumbers ? nextBatchNumber(batches, settings.batchNumberFormat) : '',
  )
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue())
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const choose = (id: string) => {
    setVesselId(id)
    setCleaned(vessels.find((item) => item.id === id)?.cleanliness === 'clean')
  }
  const tankLabel = (item: Vessel) => {
    const held = occupantOf(item)
    return held
      ? `${item.name} · ${held.number} · ${formatVolume(held.currentVolumeL)}`
      : `${item.name} · ${formatVolume(item.capacityL)} · ${emptyTankState(item, 'empty')}`
  }
  // A new batch of both keeps what they share, and is a blend of what they don't.
  const shared = (key: 'category' | 'variety') => (occupant?.[key] === batch[key] ? batch[key] : 'Blend')
  const combined = (occupant?.currentVolumeL ?? 0) + batch.currentVolumeL
  const result = !occupant
    ? w.result.empty(batch.number, vessel?.name ?? '—')
    : asNew
      ? w.result.asNew(newNumber.trim() || w.newNumber, formatVolume(combined))
      : w.result.addTo(occupant.number, formatVolume(combined))

  return (
    <ModalFrame eyebrow={`${batch.number} · ${formatVolume(batch.currentVolumeL)}`} onClose={onClose} title={w.putIn}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const at = new Date(occurredAt).toISOString()
          if (!occupant) {
            setError(
              onRack({
                batchId: batch.id,
                destinationVesselId: vesselId,
                lossVolumeL: Number(loss),
                occurredAt: at,
                comment: comment.trim(),
                confirmClean: cleaned,
              }),
            )
            return
          }
          setError(
            onBlend({
              targetVesselId: vesselId,
              targetBatchId: asNew ? undefined : occupant.id,
              combineAsNew: asNew || undefined,
              contributions: [{ batchId: batch.id, volumeL: batch.currentVolumeL }],
              newBatch: asNew
                ? {
                    batchNumber: newNumber.trim(),
                    category: shared('category'),
                    variety: shared('variety'),
                    designation: `Blend of ${occupant.number}, ${batch.number}`,
                    productionYear: occupant.productionYear,
                    qualityGrade: occupant.qualityGrade,
                  }
                : undefined,
              occurredAt: at,
              actor: currentActor(),
              comment: comment.trim(),
            }),
          )
        }}
      >
        {tanks.length === 0 ? (
          <p className="empty-modal-copy">{strings.tanks.list.noTanks}</p>
        ) : (
          <div className="form-stack">
            <ChooseOnMap allowed={tanks} onPick={choose} selectedId={vesselId} title={w.pickTank}>
              <label>
                <span>{w.tank}</span>
                <select onChange={(event) => choose(event.target.value)} value={vesselId}>
                  {tanks.map((item) => (
                    <option key={item.id} value={item.id}>
                      {tankLabel(item)}
                    </option>
                  ))}
                </select>
              </label>
            </ChooseOnMap>
            {occupant && vessel ? (
              <>
                <fieldset className="radio-cards">
                  <legend>{w.holds(vessel.name, occupant.number, formatVolume(occupant.currentVolumeL))}</legend>
                  <label className={asNew ? undefined : 'active'}>
                    <input checked={!asNew} name="combine" onChange={() => setAsNew(false)} type="radio" />
                    <span>
                      <strong>{w.addTo(occupant.number)}</strong>
                      <small>{w.addToHint}</small>
                    </span>
                  </label>
                  <label className={asNew ? 'active' : undefined}>
                    <input checked={asNew} name="combine" onChange={() => setAsNew(true)} type="radio" />
                    <span>
                      <strong>{w.asNew}</strong>
                      <small>{w.asNewHint}</small>
                    </span>
                  </label>
                </fieldset>
                {asNew && (
                  <label>
                    <span>{w.newNumber}</span>
                    <input onChange={(event) => setNewNumber(event.target.value)} required value={newNumber} />
                  </label>
                )}
                <BlendComposition
                  parts={[
                    { label: occupant.number, volumeL: occupant.currentVolumeL },
                    { label: batch.number, volumeL: batch.currentVolumeL },
                  ]}
                />
              </>
            ) : (
              <label>
                <span>{w.loss}</span>
                <div className="input-suffix">
                  <input
                    min="0"
                    onChange={(event) => setLoss(event.target.value)}
                    required
                    step="any"
                    type="number"
                    value={loss}
                  />
                  <b>L</b>
                </div>
                <small>
                  {w.arrives(formatVolume(Math.max(0, batch.currentVolumeL - (Number(loss) || 0))), vessel?.name ?? '—')}
                </small>
              </label>
            )}
            <label>
              <span>{c.occurredAt}</span>
              <input onChange={(event) => setOccurredAt(event.target.value)} required type="datetime-local" value={occurredAt} />
            </label>
            {!occupant && vessel && vessel.cleanliness !== 'clean' && (
              <label className="confirmation-row">
                <input checked={cleaned} onChange={(event) => setCleaned(event.target.checked)} type="checkbox" />
                {fillCheck(vessel, w.cleaned)}
              </label>
            )}
            <label>
              <span>{c.comment}</span>
              <textarea onChange={(event) => setComment(event.target.value)} rows={3} value={comment} />
            </label>
          </div>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="operation-preview">
          <strong>{c.result}</strong>
          <span>{result}</span>
        </div>
        <OperationFooter disabled={tanks.length === 0} label={w.putIn} onClose={onClose} planning={false} />
      </form>
    </ModalFrame>
  )
}

/** Splits part of a batch into new child batches in empty tanks. */
export function SplitDialog({
  filtered,
  initial,
  onPlan,
  planOnly,
  submitLabel,
  batch,
  batches,
  onClose,
  onSplit,
  settings,
  vessels,
}: {
  batch: Batch
  batches: Batch[]
  onClose: () => void
  /** Starts with Filtered ticked, for an order with a Filtration step (#15). */
  filtered?: boolean
  onSplit: (input: SplitBatchInput) => string | null
  settings: WinerySettings
  vessels: Vessel[]
} & PlanProps<SplitBatchInput>) {
  const sourceVessel = vessels.find((vessel) => vessel.id === batch.vesselId)
  const emptyVessels = vessels.filter(
    (vessel) => !vessel.batchId && vessel.id !== sourceVessel?.id,
  )
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue())
  const [comment, setComment] = useState(initial?.comment ?? '')
  const [error, setError] = useState<string | null>(null)
  // Wine lost on the way, such as to a filter, as racks and blends record it (#15).
  const [loss, setLoss] = useState(String(initial?.lossVolumeL ?? 0))
  const lossL = Number(loss) || 0
  const filtration = useFiltration(initial?.filtration ?? (filtered ? { fields: {} } : undefined))
  // One number for every tank that could take part, so added rows always get a free one.
  const childNumbers = settings.autoBatchNumbers
    ? nextBatchNumbers(batches, settings.batchNumberFormat, emptyVessels.length)
    : []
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
    initial?.destinations.map((destination) => ({
      key: crypto.randomUUID(),
      destinationVesselId: destination.vesselId,
      volumeL: String(destination.volumeL),
      childBatchNumber: destination.batchNumber,
      designation: destination.designation ?? '',
      confirmClean: destination.confirmClean,
    })) ??
    initialSplitVessels.map(
      (vessel, index) => ({
        key: crypto.randomUUID(),
        destinationVesselId: vessel.id,
        volumeL: String(initialSplitVolumes[index]),
        childBatchNumber: childNumbers[index] ?? '',
        designation: `${batch.designation} split ${index + 1}`,
        confirmClean: vessel.cleanliness === 'clean',
      }),
    ),
  )

  const totalSplit = splitRows.reduce(
    (sum, row) => sum + (Number(row.volumeL) || 0),
    0,
  )
  const remainder = batch.currentVolumeL - totalSplit - lossL
  const updateSplitRow = (
    key: string,
    patch: Partial<(typeof splitRows)[number]>,
  ) => {
    setSplitRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }
  const chooseSplitDestination = (key: string, id: string) =>
    updateSplitRow(key, {
      destinationVesselId: id,
      confirmClean: vessels.find((vessel) => vessel.id === id)?.cleanliness === 'clean',
    })
  // Tanks chosen together fill in the order chosen, each up to its capacity; any the wine doesn't reach are left out.
  const [leftOut, setLeftOut] = useState(0)
  const useTanks = (ids: string[]) => {
    const chosen = ids.flatMap((id) => emptyVessels.filter((vessel) => vessel.id === id))
    const volumes = fillInOrder(batch.currentVolumeL - lossL, chosen.map((vessel) => vessel.capacityL))
    const reached = chosen.filter((_, index) => volumes[index] > 0)
    setSplitRows(
      reached.map((vessel, index) => ({
        key: crypto.randomUUID(),
        destinationVesselId: vessel.id,
        volumeL: String(volumes[index]),
        childBatchNumber: childNumbers[index] ?? '',
        designation: `${batch.designation} split ${index + 1}`,
        confirmClean: vessel.cleanliness === 'clean',
      })),
    )
    setLeftOut(chosen.length - reached.length)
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
          const { filtration: recorded, problem } = filtration.read()
          if (problem) {
            setError(problem)
            return
          }
          const input: SplitBatchInput = {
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
            ...(lossL > 0 ? { lossVolumeL: lossL } : {}),
            ...(recorded ? { filtration: recorded } : {}),
          }
          if (isPlanSubmit(event)) onPlan?.(input)
          else setError(onSplit(input))
        }}
      >
        {emptyVessels.length === 0 ? (
          <p className="empty-modal-copy">
            No empty destination tanks are available.
          </p>
        ) : (
          <div className="split-destination-list">
            <div className="split-choose-several">
              <ChooseSeveralOnMap allowed={emptyVessels} onPick={useTanks} title={strings.map.pickSeveralTitle} />
            </div>
            {leftOut > 0 && <Note>{strings.split.unneeded(leftOut, formatVolume(batch.currentVolumeL))}</Note>}
            {splitRows.map((row, index) => {
              const destination = vessels.find(
                (vessel) => vessel.id === row.destinationVesselId,
              )
              return (
                <fieldset key={row.key}>
                  <legend>Child batch {index + 1}</legend>
                  <div className="form-grid">
                    <ChooseOnMap
                      allowed={emptyVessels.filter(
                        (vessel) =>
                          vessel.id === row.destinationVesselId ||
                          !splitRows.some((other) => other.destinationVesselId === vessel.id),
                      )}
                      onPick={(id) => chooseSplitDestination(row.key, id)}
                      selectedId={row.destinationVesselId}
                      title={strings.map.pickDestination}
                    >
                      <label>
                        <span>Destination tank</span>
                        <select
                          onChange={(event) => chooseSplitDestination(row.key, event.target.value)}
                          value={row.destinationVesselId}
                        >
                          {emptyVessels.map((vessel) => (
                            <option key={vessel.id} value={vessel.id}>
                              {vessel.name} · {formatVolume(vessel.capacityL)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </ChooseOnMap>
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
                      {fillCheck(destination, `Sanitation completed before filling ${destination?.name}`)}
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
                      childBatchNumber:
                        childNumbers.find((number) => !splitRows.some((row) => row.childBatchNumber === number)) ?? '',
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
                  batch.currentVolumeL - lossL,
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
            <span>Splitting loss</span>
            <div className="input-suffix">
              <input min="0" onChange={(event) => setLoss(event.target.value)} required step="any" type="number" value={loss} />
              <b>L</b>
            </div>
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
            <input
              onChange={(event) => setComment(event.target.value)}
              value={comment}
            />
          </label>
        </div>
        <FiltrationFields filtration={filtration} />
        <div
          className={`operation-preview ${remainder < 0 ? 'error' : ''}`}
        >
          <strong>Split preview</strong>
          <span>
            {formatVolume(totalSplit)} assigned ·{' '}
            {lossL > 0 && `${formatVolume(lossL)} loss · `}
            {remainder >= 0
              ? sourceVessel
                ? `${formatVolume(remainder)} remains in ${sourceVessel.name}`
                : strings.batches.waiting.remains(formatVolume(remainder))
              : `${formatVolume(Math.abs(remainder))} over available volume`}
          </span>
        </div>
        {error && <p className="form-error">{error}</p>}
        <OperationFooter
          disabled={splitRows.length === 0 || remainder < 0}
          label="Split batch"
          onClose={onClose}
          planning={Boolean(onPlan)}
          planOnly={planOnly}
          submitLabel={submitLabel}
        />
      </form>
    </ModalFrame>
  )
}

/** Blends batches into a tank, creating a new batch or adding to the one there. */
export function BlendDialog({
  filtered,
  initial,
  onPlan,
  planOnly,
  submitLabel,
  batch,
  batches,
  onBlend,
  onClose,
  qualityGrades,
  settings,
  vessels,
}: {
  batch: Batch
  batches: Batch[]
  /** Starts with Filtered ticked, for an order with a Filtration step (#15). */
  filtered?: boolean
  onBlend: (input: BlendBatchesInput) => string | null
  onClose: () => void
  qualityGrades: QualityGradeDefinition[]
  settings: WinerySettings
  vessels: Vessel[]
} & PlanProps<BlendBatchesInput>) {
  const sourceVessel = vessels.find((vessel) => vessel.id === batch.vesselId)
  const emptyVessels = vessels.filter(
    (vessel) => !vessel.batchId && vessel.id !== sourceVessel?.id,
  )
  // The batch's own tank comes first: choosing it blends other batches into this one.
  const transferTargets = [
    ...(sourceVessel ? [sourceVessel] : []),
    ...vessels.filter((vessel) => vessel.id !== sourceVessel?.id),
  ]
  const otherSource = batches.find(
    (candidate) => candidate.status === 'active' && candidate.id !== batch.id && candidate.vesselId,
  )
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue())
  const [comment, setComment] = useState(initial?.comment ?? '')
  const [error, setError] = useState<string | null>(null)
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
  // The first tank is the target; with more, each is an empty tank taking a share of the blend.
  const [targets, setTargets] = useState<TankRow[]>(() =>
    initial?.targets && initial.targets.length > 1
      ? initial.targets.map((item) =>
          tankRow(vessels.find((vessel) => vessel.id === item.vesselId), item.volumeL, item.confirmClean),
        )
      : [
          tankRow(
            vessels.find(
              (vessel) => vessel.id === (initial?.targetVesselId ?? initial?.destinationVesselId ?? initialBlendTarget?.id),
            ),
            undefined,
            initial?.confirmTargetClean ?? initialBlendTarget?.cleanliness === 'clean',
          ),
        ],
  )
  const [loss, setLoss] = useState(String(initial?.lossVolumeL ?? 0))
  const filtration = useFiltration(initial?.filtration ?? (filtered ? { fields: {} } : undefined))
  // Tanks chosen together that the blend doesn't reach are left out.
  const [leftOut, setLeftOut] = useState(0)
  const blendTargetVesselId = targets[0]?.vesselId ?? ''
  const blendCleanConfirmed = targets[0]?.confirmClean ?? false
  const several = targets.length > 1
  const [blendContributions, setBlendContributions] = useState<
    Array<{ key: string; batchId: string; volumeL: string }>
  >(
    () =>
      initial?.contributions.map((contribution) => ({
        key: crypto.randomUUID(),
        batchId: contribution.batchId,
        volumeL: String(contribution.volumeL),
      })) ?? [{ key: crypto.randomUUID(), batchId: batch.id, volumeL: String(batch.currentVolumeL) }],
  )
  const [blendBatchNumber, setBlendBatchNumber] = useState(
    () =>
      initial?.newBatch?.batchNumber ??
      (settings.autoBatchNumbers ? nextBatchNumber(batches, settings.batchNumberFormat) : ''),
  )
  const [blendCategory, setBlendCategory] = useState(initial?.newBatch?.category ?? batch.category)
  const [blendVariety, setBlendVariety] = useState(initial?.newBatch?.variety ?? 'Blend')
  const [blendDesignation, setBlendDesignation] = useState(
    initial?.newBatch?.designation ?? `${batch.designation} blend`,
  )
  const [blendQualityGrade, setBlendQualityGrade] = useState(
    initial?.newBatch?.qualityGrade ?? batch.qualityGrade,
  )

  const targetVessel = vessels.find(
    (vessel) => vessel.id === blendTargetVesselId,
  )
  const targetBatch = batches.find(
    (candidate) => candidate.id === targetVessel?.batchId,
  )
  const activeSources = batches.filter(
    (candidate) =>
      isWorkable(candidate) && candidate.id !== targetBatch?.id,
  )
  const contributionTotal = blendContributions.reduce(
    (sum, contribution) => sum + (Number(contribution.volumeL) || 0),
    0,
  )
  const lossL = Number(loss) || 0
  const blendOut = contributionTotal - lossL
  const resultingVolume =
    (targetBatch?.currentVolumeL ?? 0) + blendOut
  // Parts of one wine put together stay that wine: whole again when all of it comes into one tank.
  const [onlyWine, ...otherWines] = new Set(
    blendContributions.map((contribution) => batches.find((candidate) => candidate.id === contribution.batchId)?.partOf),
  )
  const sameWine =
    !targetBatch && onlyWine && otherWines.length === 0 ? batches.find((candidate) => candidate.id === onlyWine) : undefined
  const reunites =
    sameWine !== undefined &&
    !several &&
    batches
      .filter((candidate) => candidate.partOf === sameWine.id && candidate.status === 'active')
      .every((part) =>
        blendContributions.some(
          (contribution) => contribution.batchId === part.id && Number(contribution.volumeL) === part.currentVolumeL,
        ),
      )
  // Shares of the blend for the tanks nobody typed a volume for.
  const shownTargets = several ? proposeRows(targets, blendOut, vessels) : targets
  const mismatch = several && Math.abs(rowsVolume(shownTargets) - blendOut) > 0.001
  const numbers = several
    ? nextPartNumbers(sameWine ?? { id: '', number: blendBatchNumber.trim() }, batches, shownTargets.length)
    : []
  const spread = shownTargets
    .map((row, index) => strings.rack.partIn(numbers[index], vessels.find((vessel) => vessel.id === row.vesselId)?.name ?? '—'))
    .join(', ')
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
  const changeTargets = (next: TankRow[]) => {
    if (next[0]?.vesselId !== targets[0]?.vesselId && next[0]?.vesselId === sourceVessel?.id) {
      // This batch receives the blend, so it can't also be a source.
      setBlendContributions((current) => {
        const others = current.filter((item) => item.batchId !== batch.id)
        if (others.length > 0 || !otherSource) return others
        return [{ key: crypto.randomUUID(), batchId: otherSource.id, volumeL: String(otherSource.currentVolumeL) }]
      })
    }
    if (next.map((row) => row.vesselId).join() !== targets.map((row) => row.vesselId).join()) setLeftOut(0)
    setTargets(next)
  }
  const useTargets = (ids: string[]) => {
    const chosen = ids.flatMap((id) => emptyVessels.filter((vessel) => vessel.id === id)).map((vessel) => tankRow(vessel))
    const reached = reachedRows(chosen, blendOut, vessels)
    if (reached.length === 0) return
    setTargets(reached)
    setLeftOut(chosen.length - reached.length)
  }
  const targetOption = (vessel: Vessel) => {
    if (vessel.id === sourceVessel?.id) return strings.blend.receive(vessel.name, batch.number)
    const existing = batches.find((candidate) => candidate.id === vessel.batchId)
    return `${vessel.name} · ${
      existing ? `${existing.number} (${formatVolume(existing.currentVolumeL)})` : `empty (${formatVolume(vessel.capacityL)})`
    }`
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
          const { filtration: recorded, problem } = filtration.read()
          if (problem) {
            setError(problem)
            return
          }
          const input: BlendBatchesInput = {
            targetVesselId: blendTargetVesselId,
            targetBatchId: targetBatch?.id,
            newBatch:
              targetBatch || sameWine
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
            ...(several
              ? {
                  targets: shownTargets.map((row) => ({
                    vesselId: row.vesselId,
                    volumeL: Number(row.volumeL),
                    confirmClean: row.confirmClean,
                  })),
                }
              : {}),
            lossVolumeL: Number(loss),
            occurredAt: new Date(occurredAt).toISOString(),
            actor: currentActor(),
            comment: comment.trim(),
            confirmTargetClean: blendCleanConfirmed,
            ...(recorded ? { filtration: recorded } : {}),
          }
          if (isPlanSubmit(event)) onPlan?.(input)
          else setError(onBlend(input))
        }}
      >
        {transferTargets.length === 0 ? (
          <p className="empty-modal-copy">
            No destination tank is available.
          </p>
        ) : (
          <>
            <div className="form-stack">
              <TankRows
                addable={emptyVessels}
                adding={!targetBatch}
                label="Target tank"
                offered={several ? emptyVessels : transferTargets}
                onChange={changeTargets}
                onChooseSeveral={useTargets}
                option={targetOption}
                rows={shownTargets}
                title={strings.map.pickTarget}
                vessels={vessels}
                volumes={several}
              />
              {leftOut > 0 && <Note>{strings.split.unneeded(leftOut, formatVolume(blendOut))}</Note>}
              {sameWine && (
                <Note>
                  {reunites
                    ? strings.blend.whole(sameWine.number, targetVessel?.name ?? '—')
                    : strings.blend.sameWine(sameWine.number)}
                </Note>
              )}
            </div>

            {!targetBatch && !sameWine && (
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
                    <select
                      onChange={(event) =>
                        setBlendQualityGrade(event.target.value)
                      }
                      value={blendQualityGrade}
                    >
                      <GradeOptions current={blendQualityGrade} grades={qualityGrades} />
                    </select>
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
                        aria-label={strings.blend.removeSource}
                        className="row-button"
                        onClick={() =>
                          setBlendContributions((current) =>
                            current.filter(
                              (item) => item.key !== contribution.key,
                            ),
                          )
                        }
                        title={strings.blend.removeSource}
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
          </>
        )}
        <div className="form-grid operation-meta-grid">
          <label>
            <span>{strings.blend.loss}</span>
            <div className="input-suffix">
              <input
                min="0"
                onChange={(event) => setLoss(event.target.value)}
                required
                step="any"
                type="number"
                value={loss}
              />
              <b>L</b>
            </div>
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
        </div>
        <div className="form-stack operation-meta-grid">
          <FiltrationFields filtration={filtration} />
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
            mismatch || (!several && targetVessel && resultingVolume > targetVessel.capacityL)
              ? 'error'
              : ''
          }`}
        >
          <strong>Blend preview</strong>
          <span>
            {several
              ? mismatch
                ? strings.blend.mismatch(formatVolume(rowsVolume(shownTargets)), formatVolume(blendOut))
                : sameWine
                  ? strings.rack.newParts(sameWine.number, spread)
                  : strings.blend.parts(blendBatchNumber.trim(), spread)
              : `${formatVolume(contributionTotal)} added · ${
                  lossL > 0 ? `${strings.blend.lost(formatVolume(lossL))} · ` : ''
                }${formatVolume(resultingVolume)} final in ${targetVessel?.name ?? '—'}`}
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
        <OperationFooter
          disabled={!targetVessel || mismatch}
          label="Blend batches"
          onClose={onClose}
          planning={Boolean(onPlan)}
          planOnly={planOnly}
          submitLabel={submitLabel}
        />
      </form>
    </ModalFrame>
  )
}

/** Changes a batch's volume with a recorded reason. */
export function VolumeDialog({
  initial,
  onPlan,
  planOnly,
  submitLabel,
  batch,
  onClose,
  onVolumeChange,
  vessels,
}: {
  batch: Batch
  onClose: () => void
  onVolumeChange: (input: VolumeChangeInput) => string | null
  vessels: Vessel[]
} & PlanProps<VolumeChangeInput>) {
  const sourceVessel = vessels.find((vessel) => vessel.id === batch.vesselId)
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue())
  const [comment, setComment] = useState(initial?.comment ?? '')
  const [error, setError] = useState<string | null>(null)
  const [newVolume, setNewVolume] = useState(
    String(initial?.newVolumeL ?? batch.currentVolumeL),
  )
  const [volumeReason, setVolumeReason] =
    useState<VolumeChangeInput['reason']>(initial?.reason ?? 'Correction')

  return (
    <ModalFrame
      eyebrow={`${batch.number} · ${formatVolume(batch.currentVolumeL)}`}
      onClose={onClose}
      title="Change batch volume"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const input: VolumeChangeInput = {
            batchId: batch.id,
            newVolumeL: Number(newVolume),
            reason: volumeReason,
            occurredAt: new Date(occurredAt).toISOString(),
            comment: comment.trim(),
          }
          if (isPlanSubmit(event)) onPlan?.(input)
          else setError(onVolumeChange(input))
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
        <OperationFooter
          label="Change volume"
          onClose={onClose}
          planning={Boolean(onPlan)}
          planOnly={planOnly}
          submitLabel={submitLabel}
        />
      </form>
    </ModalFrame>
  )
}

/** Applies a treatment product from a supplier lot. */
export function TreatmentDialog({
  initial,
  onPlan,
  planOnly,
  submitLabel,
  batch,
  inventoryLots,
  onClose,
  onTreatment,
  products,
}: {
  batch: Batch
  inventoryLots: InventoryLot[]
  onClose: () => void
  onTreatment: (input: TreatmentApplicationInput) => string | null
  products: TreatmentProduct[]
} & PlanProps<TreatmentApplicationInput>) {
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue())
  const [comment, setComment] = useState(initial?.comment ?? '')
  const [error, setError] = useState<string | null>(null)
  const availableProducts = products.filter(
    (product) =>
      product.active &&
      inventoryLots.some((lot) => lot.productId === product.id && isLotUsable(lot)),
  )
  const initialProduct = availableProducts[0]
  const usableLotOf = (productId?: string) =>
    inventoryLots.find((lot) => lot.productId === productId && isLotUsable(lot))
  const initialLot = usableLotOf(initialProduct?.id)
  // A planned lot may have been used up or closed since; offer the next usable one.
  const plannedLot = inventoryLots.find((lot) => lot.id === initial?.lotId && isLotUsable(lot))
  const [treatmentProductId, setTreatmentProductId] = useState(
    initial?.productId ?? initialProduct?.id ?? '',
  )
  const [treatmentLotId, setTreatmentLotId] = useState(
    (initial ? (plannedLot ?? usableLotOf(initial.productId)) : initialLot)?.id ?? '',
  )
  const [dosage, setDosage] = useState(
    initial ? String(initial.dosage) : (initialProduct?.standardDosage.toString() ?? ''),
  )
  // The dose's unit can be switched for this addition; the number converts with it.
  const [dosageUnit, setDosageUnit] = useState<DosageUnit>(
    initial?.dosageUnit ??
      products.find((product) => product.id === initial?.productId)?.dosageUnit ??
      initialProduct?.dosageUnit ??
      'g/hL',
  )
  /** The product as dosed from a lot, whose unit is its stock unit. */
  const dosed = (product: TreatmentProduct, lot: InventoryLot) => ({ ...product, inventoryUnit: lot.unit })
  /** The amount of product a dose takes, as the form shows it; empty when the units don't suit the product. */
  const quantityFor = (dosageValue: string, product?: TreatmentProduct, lot?: InventoryLot, unit = dosageUnit) => {
    if (!product || !lot || !dosageValue) return ''
    try {
      return quantityFromDosage(batch.currentVolumeL, Number(dosageValue), unit, dosed(product, lot)).toFixed(3)
    } catch {
      return ''
    }
  }
  const [treatmentQuantity, setTreatmentQuantity] = useState(() =>
    initial ? String(initial.quantity) : quantityFor(initialProduct?.standardDosage.toString() ?? '', initialProduct, initialLot, initialProduct?.dosageUnit),
  )

  const selectedProduct = products.find(
    (product) => product.id === treatmentProductId,
  )
  const productLots = inventoryLots.filter(
    (lot) => lot.productId === treatmentProductId && isLotUsable(lot),
  )
  const selectedLot = inventoryLots.find(
    (lot) => lot.id === treatmentLotId,
  )

  const calculateQuantity = (dosageValue: string, product = selectedProduct, lot = selectedLot) =>
    quantityFor(dosageValue, product, lot)
  const suited = selectedProduct && selectedLot ? dosageUnitsFor(dosed(selectedProduct, selectedLot)) : []
  // An order planned in a unit the product no longer takes still shows it, so the form matches what's saved.
  const units = suited.includes(dosageUnit) ? suited : [...suited, dosageUnit]
  const ingredient = selectedProduct && measuresIngredient(selectedProduct) ? selectedProduct.ingredient?.trim() : undefined
  const t = strings.treatments
  // For a dose of an ingredient, spells out the working: the product it takes, and the ingredient that adds.
  const adds =
    selectedProduct && selectedLot && ingredient && isWeightDose(dosageUnit) && Number(treatmentQuantity) > 0 && Number(dosage) > 0
      ? t.adds(
          amountText(Number(treatmentQuantity), selectedLot.unit),
          selectedProduct.name,
          gramsText(doseTotal(batch.currentVolumeL, Number(dosage), dosageUnit)),
          ingredient,
        )
      : null

  return (
    <ModalFrame
      eyebrow={`${batch.number} · ${formatVolume(batch.currentVolumeL)}`}
      onClose={onClose}
      title="Apply treatment"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const input: TreatmentApplicationInput = {
            batchId: batch.id,
            productId: treatmentProductId,
            lotId: treatmentLotId,
            dosage: Number(dosage),
            dosageUnit,
            quantity: Number(treatmentQuantity),
            appliedAt: new Date(occurredAt).toISOString(),
            comment: comment.trim(),
          }
          if (isPlanSubmit(event)) onPlan?.(input)
          else setError(onTreatment(input))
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
                  const lot = usableLotOf(product?.id)
                  setTreatmentProductId(product?.id ?? '')
                  setTreatmentLotId(lot?.id ?? '')
                  const nextDosage =
                    product?.standardDosage.toString() ?? ''
                  setDosage(nextDosage)
                  if (product) setDosageUnit(product.dosageUnit)
                  setTreatmentQuantity(quantityFor(nextDosage, product, lot, product?.dosageUnit))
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
                    {lotLabel(lot)} · {formatNumber(lot.currentQuantity)}{' '}
                    {lot.unit} available
                  </option>
                ))}
              </select>
            </label>
            {selectedProduct?.procedure && (
              <Note title={selectedProduct.procedureName || strings.treatments.procedure}>
                {selectedProduct.procedure}
              </Note>
            )}
            <LinkList label={strings.treatments.documents} links={selectedProduct?.documents ?? []} />
            <div className="form-grid">
              <label>
                <span>{ingredient ? t.dosageOf(ingredient) : t.dosage}</span>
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
                  <select
                    aria-label={t.unit}
                    className="unit"
                    onChange={(event) => {
                      const next = event.target.value as DosageUnit
                      // The same dose in the new unit, so the amount of product stays. A dose can't
                      // turn from weight into volume, so then only the unit changes.
                      const nextDosage =
                        dosage !== '' && isWeightDose(next) === isWeightDose(dosageUnit)
                          ? String(Number(convertDosage(Number(dosage), dosageUnit, next).toFixed(6)))
                          : dosage
                      setDosage(nextDosage)
                      setDosageUnit(next)
                      setTreatmentQuantity(quantityFor(nextDosage, selectedProduct, selectedLot, next))
                    }}
                    title={t.unit}
                    value={dosageUnit}
                  >
                    {units.map((unit) => (
                      <option key={unit}>{unit}</option>
                    ))}
                  </select>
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
                        try {
                          setDosage(
                            dosageFromQuantity(
                              batch.currentVolumeL,
                              Number(event.target.value),
                              dosageUnit,
                              dosed(selectedProduct, selectedLot),
                            ).toFixed(3),
                          )
                        } catch {
                          // Units that don't suit the product leave the dose as it was.
                        }
                      }
                    }}
                    required
                    step="any"
                    type="number"
                    value={treatmentQuantity}
                  />
                  <b>{selectedLot?.unit ?? ''}</b>
                </div>
                {adds && <small>{adds}</small>}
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
        <OperationFooter
          disabled={availableProducts.length === 0}
          label="Apply treatment"
          onClose={onClose}
          planning={Boolean(onPlan)}
          planOnly={planOnly}
          submitLabel={submitLabel}
        />
      </form>
    </ModalFrame>
  )
}

/** Finishes a batch and releases its tank for cleaning. */
/** One line of where the wine went, as typed. */
interface PackagingLine {
  key: string
  kind: PackageKind
  /** A common size in liters, or 'other' to type one. */
  size: string
  otherSize: string
  count: string
  volume: string
  description: string
}

const newPackagingLine = (kind: PackageKind = 'bottles'): PackagingLine => ({
  key: crypto.randomUUID(),
  kind,
  size: isContainer(kind) ? String(containerSizes[kind][0]) : '',
  otherSize: '',
  count: '',
  volume: '',
  description: '',
})

const toOutput = (line: PackagingLine): PackagedOutput =>
  isContainer(line.kind)
    ? { kind: line.kind, sizeL: Number(line.size === 'other' ? line.otherSize : line.size), count: Number(line.count) }
    : { kind: line.kind, volumeL: Number(line.volume), description: line.description }

export function FinishBatchDialog({
  batch,
  onClose,
  onFinish,
  vessels,
}: {
  batch: Batch
  onClose: () => void
  onFinish: (
    batchId: string,
    occurredAt: string,
    comment: string,
    packaging: { outputs: PackagedOutput[]; lot: string },
  ) => string | null
  vessels: Vessel[]
}) {
  const f = strings.batches.finish
  const sourceVessel = vessels.find((vessel) => vessel.id === batch.vesselId)
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue())
  const [lines, setLines] = useState(() => [newPackagingLine()])
  const [lot, setLot] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const change = (key: string, patch: Partial<PackagingLine>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  const packaged = packagedVolume(lines.map(toOutput))
  const total = formatVolume(batch.currentVolumeL)
  const over = packaged > batch.currentVolumeL + 0.001
  const result =
    lines.length === 0
      ? f.nothing(total)
      : over
        ? f.over(formatVolume(packaged), total)
        : f.packaged(formatVolume(packaged), total, formatVolume(Math.max(0, batch.currentVolumeL - packaged)))

  return (
    <ModalFrame eyebrow={batch.number} onClose={onClose} title={f.title}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setError(
            onFinish(batch.id, new Date(occurredAt).toISOString(), comment.trim(), {
              outputs: lines.map(toOutput),
              lot,
            }),
          )
        }}
      >
        <div className="cleaning-warning finish-warning">
          <Icon name="alert" size={19} />
          <div>
            <strong>{f.closes}</strong>
            <p>
              {sourceVessel && f.empties(sourceVessel.name)}
              {f.kept}
            </p>
          </div>
        </div>
        <div className="form-stack">
          <label>
            <span>{f.at}</span>
            <input onChange={(event) => setOccurredAt(event.target.value)} required type="datetime-local" value={occurredAt} />
          </label>
          <fieldset className="finish-outputs">
            <legend>{f.went}</legend>
            {lines.map((line, index) => (
              <div className="finish-output-row" key={line.key}>
                <label>
                  <span>{f.kind}</span>
                  <select
                    onChange={(event) => {
                      const fresh = newPackagingLine(event.target.value as PackageKind)
                      change(line.key, { kind: fresh.kind, size: fresh.size })
                    }}
                    value={line.kind}
                  >
                    {packageKinds.map((kind) => (
                      <option key={kind} value={kind}>
                        {f.kinds[kind]}
                      </option>
                    ))}
                  </select>
                </label>
                {isContainer(line.kind) ? (
                  <>
                    <label>
                      <span>{f.size}</span>
                      <select onChange={(event) => change(line.key, { size: event.target.value })} value={line.size}>
                        {containerSizes[line.kind].map((size) => (
                          <option key={size} value={String(size)}>
                            {formatSize(size)}
                          </option>
                        ))}
                        <option value="other">{f.otherSize}</option>
                      </select>
                    </label>
                    {line.size === 'other' && (
                      <label>
                        <span>{f.sizeL}</span>
                        <input
                          min="0.001"
                          onChange={(event) => change(line.key, { otherSize: event.target.value })}
                          required
                          step="any"
                          type="number"
                          value={line.otherSize}
                        />
                      </label>
                    )}
                    <label>
                      <span>{f.count}</span>
                      <input
                        min="1"
                        onChange={(event) => change(line.key, { count: event.target.value })}
                        required
                        step="1"
                        type="number"
                        value={line.count}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      <span>{f.volume}</span>
                      <div className="input-suffix">
                        <input
                          min="0.001"
                          onChange={(event) => change(line.key, { volume: event.target.value })}
                          required
                          step="any"
                          type="number"
                          value={line.volume}
                        />
                        <b>L</b>
                      </div>
                    </label>
                    {line.kind === 'other' && (
                      <label>
                        <span>{f.description}</span>
                        <input
                          onChange={(event) => change(line.key, { description: event.target.value })}
                          placeholder={f.descriptionPlaceholder}
                          value={line.description}
                        />
                      </label>
                    )}
                  </>
                )}
                <button
                  aria-label={f.remove(index + 1)}
                  className="row-button"
                  onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                  title={f.remove(index + 1)}
                  type="button"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
            <button
              className="secondary-button add-row-button"
              onClick={() => setLines((current) => [...current, newPackagingLine(current.at(-1)?.kind)])}
              type="button"
            >
              <Icon name="plus" size={15} />
              {f.add}
            </button>
            <small>{f.keepPart}</small>
          </fieldset>
          <label>
            <span>{f.lot}</span>
            <input onChange={(event) => setLot(event.target.value)} value={lot} />
            <small>{f.lotHint}</small>
          </label>
          <label>
            <span>{f.comment}</span>
            <textarea onChange={(event) => setComment(event.target.value)} rows={3} value={comment} />
          </label>
        </div>
        <div className={`operation-preview ${over ? 'over' : ''}`}>
          <strong>{strings.common.result}</strong>
          <span>{result}</span>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            {strings.common.cancel}
          </button>
          <button className="danger-button" type="submit">
            {f.submit}
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}
