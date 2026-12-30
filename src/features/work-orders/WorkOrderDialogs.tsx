import { useState, type ComponentProps } from 'react'
import {
  availableWorkOrderActions,
  awaitsBooking,
  currentActor,
  formatDateTime,
  initialsFor,
  isWorkable,
  localDateTimeValue,
  needsPlan,
  nextWorkOrderCode,
  plannedKindOf,
  plannedOrderTypes,
  planSuits,
  vesselLabel,
  workOrderStatus,
  workOrderStatusLabel,
  winerySettings,
  workOrderTypes,
  workOrderEyebrow,
  type WorkOrderAction,
  type WorkOrderEdit,
} from '../../domain/domain'
import { checkReadingSet } from '../../domain/checks'
import { setMeasurements, wineryForms } from '../../domain/forms'
import { strings } from '../../strings'
import { workOrderLabel } from '../../systems/fields'
import { useTankSections, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { LinkEditor } from '../../ui/LinkEditor'
import { LinkList } from '../../ui/LinkList'
import { Note } from '../../ui/Note'
import { Icon, ModalFrame } from '../../ui/ui'
import type {
  AdditionLine,
  Batch,
  FieldValue,
  PlannedOperation,
  Vessel,
  WorkOrder,
  WorkOrderHistoryEntry,
  WorkOrderRound,
  WorkOrderTemplate,
  WorkOrderBuiltIn,
  WorkOrderType,
} from '../../domain/types'
import { AssigneeField } from './AssigneeField'
import { WorkMenu } from './WorkMenu'
import { describeOperation } from './describeOperation'
import { parseMinutes, type Member } from './orderForm'
import { AdditionsList, PlannedTreatments } from './Additions'
import { additionLines, asPlan, lotsOf, plannedFrom, plannedTreatment, sameFor, templateTreatments, type PlannedTreatment } from './additionsDraft'
import { RoundTable } from './RoundTable'
import { OrderFields } from './OrderFields'
import { OrderSteps, StepDialog, StepFiltration, type StepStart } from './OrderSteps'
import { ChooseTargetDialog, TargetField } from './TargetPicker'
import { targetsOf, targetText, tankKey, wineKey, type TargetKey } from '../../domain/targets'
import { stillToDoOf } from '../../domain/workOrderFields'
import { forSeveralTanks } from '../../domain/rounds'
import {
  draftStepTypes,
  fittingSteps,
  ridesOnParent,
  stepsOf,
  takesSteps,
  templatesForStep,
  templateSteps,
  type StepChoice,
} from '../../domain/workOrderSteps'
import './WorkOrderDialogs.css'

export type WorkOrderDraft = Omit<WorkOrder, 'id' | 'code' | 'status'> & {
  /** Its steps (#15), made with it: brought by its template, or added as it's made. */
  steps?: StepChoice[]
}

/** A step listed while its order is made (#15): brought by the template chosen, or added by hand. */
interface DraftStep extends StepChoice {
  key: string
  brought?: boolean
}

/**
 * Creates one work order, or one per tank (for cleaning, or tanks chosen in
 * the tank list), or one per batch chosen in the batch list.
 */
export function WorkOrderModal({
  batch,
  batches,
  checks = false,
  cleanTankIds,
  currentUserId,
  members,
  onClose,
  onPlanOperation,
  onSubmit,
  orders,
  plan,
  tanks,
  vessels,
}: {
  batch?: Batch
  /** Batches chosen in the batch list; each gets its own order, an analysis unless changed. */
  batches?: Batch[]
  /** For the wines due a fermentation check: named for, and measuring, the check's reading set. */
  checks?: boolean
  /** Tanks whose cleaning was ordered from the tank (Emma 2026-12-29): a Cleaning order, with them ticked. */
  cleanTankIds?: string[]
  currentUserId?: string
  /** Shared wineries assign to members; the demo uses free text. */
  members?: Member[]
  onClose: () => void
  onSubmit: (drafts: WorkOrderDraft[]) => string | null
  /**
   * Opens an operation's dialog to plan it for this order, asking for a batch
   * first when the order has none; the plan comes back through `attach`. A
   * filtration plans a rack with Filtered ticked.
   */
  onPlanOperation?: (
    kind: PlannedOperation['kind'],
    batch: Batch | undefined,
    attach: (plan: PlannedOperation, batch: Batch) => void,
    initial?: PlannedOperation,
    filtered?: boolean,
  ) => void
  orders: WorkOrder[]
  /** An operation planned from its dialog; finalizing the order carries it out. */
  plan?: PlannedOperation
  /** Tanks chosen in the tank list; each gets its own order, of any type. */
  tanks?: Vessel[]
  vessels: Vessel[]
}) {
  const { state } = useWinery().data
  // What the winery calls the app's work-order fields, where it renamed them (#15).
  const label = (key: WorkOrderBuiltIn, own?: string) => workOrderLabel(winerySettings(state.settings), key, own)
  const sections = useTankSections()
  // A round over the wines chosen (#15): what it measures, or the product and dose each is given.
  const readingSets = wineryForms(winerySettings(state.settings), 'reading').filter(
    (set) => setMeasurements(set, state.analysisDefinitions).length > 0,
  )
  const checkSet = checks ? checkReadingSet(readingSets) : undefined
  // A barrel in storage is drained and rinsed (Emma 2026-12-30, 5A): its order is for it, not among the tanks to clean.
  const rinsing = (cleanTankIds ?? []).flatMap((id) => vessels.filter((vessel) => vessel.id === id && vessel.cleanliness === 'stored'))
  // What the order starts with, and goes back to once a template is taken off.
  const initialType: WorkOrderType = plan ? plannedOrderTypes[plan.kind] : cleanTankIds ? 'Cleaning' : batches ? 'Analysis' : 'General'
  const initialName = cleanTankIds
    ? rinsing.length > 0
      ? strings.barrels.rinsing.name
      : strings.workOrders.steps.cleanName
    : plan && batch
      ? strings.workOrders.planName[plan.kind](batch.number)
      : batch
        ? `Work on ${batch.number}`
        : batches
          ? (checkSet?.name ?? strings.workOrders.perBatch.name)
          : ''
  const [type, setType] = useState<WorkOrderType>(initialType)
  const [name, setName] = useState(initialName)
  // What it's for (Emma 2026-12-30, 7A): the tanks or wines it opened with, changed here; none for a general job.
  const initialTargets: TargetKey[] = tanks ? tanks.map(tankKey) : batches ? batches.map(wineKey) : batch ? [wineKey(batch)] : rinsing.map(tankKey)
  const [targetKeys, setTargetKeys] = useState<TargetKey[]>(initialTargets)
  const [choosingTargets, setChoosingTargets] = useState(false)
  const targets = targetsOf(targetKeys, vessels, state.batches)
  const [assignee, setAssignee] = useState(currentActor())
  const [assigneeUserId, setAssigneeUserId] = useState(
    () => members?.find((member) => member.userId === currentUserId)?.userId ?? members?.[0]?.userId ?? '',
  )
  const [scheduledAt, setScheduledAt] = useState(() =>
    localDateTimeValue(plan ? new Date(plan.kind === 'treatment' ? plan.input.appliedAt : plan.input.occurredAt) : undefined),
  )
  const [estimate, setEstimate] = useState('')
  const [comment, setComment] = useState('')
  const [tankIds, setTankIds] = useState<string[]>(() => (cleanTankIds ?? []).filter((id) => !rinsing.some((vessel) => vessel.id === id)))
  const [readingSetId, setReadingSetId] = useState(checkSet?.id ?? readingSets[0]?.id ?? '')
  // A treatment adds products to wines (Emma 2026-12-28), each planned in its wine's Treatment dialog (2026-12-30, 3A).
  const catalog = { products: state.treatmentProducts, lots: state.inventoryLots }
  const [treatments, setTreatments] = useState<PlannedTreatment[]>(() => plannedFrom(plan, catalog))
  // A treatment is named for what it adds until a name is typed.
  const [nameTyped, setNameTyped] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Steps made with it (#15): its template's, and any added here, with or without a template.
  const [steps, setSteps] = useState<DraftStep[]>([])
  // The step window, over this one: for a new step, or one listed (by its key) to change.
  const [stepWindow, setStepWindow] = useState<{ key?: string } | null>(null)
  const st = strings.workOrders.steps

  // A plan made from an operation's dialog, or here for an order of a type that can carry one out.
  const [attached, setAttached] = useState<{ plan: PlannedOperation; batch: Batch } | null>(null)
  // The name and target the plan filled in, which go with it unless changed since.
  const [filled, setFilled] = useState<{ name?: string; target?: TargetKey }>({})
  const planned = plan ?? attached?.plan
  // A plan is for the one wine chosen, or asks for one.
  const forBatch = attached?.batch ?? (targets.length === 1 ? targets[0].wine : undefined)
  const several = targets.length > 1
  const kind = plannedKindOf(type)
  /** What a plan names the order: a filtration is named as one, though its plan is a rack. */
  const planNamed = (forType: WorkOrderType, next: PlannedOperation, nextBatch: Batch) =>
    forType === 'Filtration' ? strings.workOrders.filterName(nextBatch.number) : strings.workOrders.planName[next.kind](nextBatch.number)
  const attach = (next: PlannedOperation, nextBatch: Batch) => {
    setError(null)
    const key = wineKey(nextBatch)
    setAttached({ plan: next, batch: nextBatch })
    const named = planNamed(type, next, nextBatch)
    const fillName = !name.trim() || name === initialName || name === filled.name || name.startsWith('Work on ')
    const fillTarget = targetKeys.length === 0 || (targetKeys.length === 1 && targetKeys[0] === filled.target)
    if (fillName) setName(named)
    setTargetKeys([key])
    setFilled({ name: fillName ? named : undefined, target: fillTarget ? key : undefined })
  }
  /** Chooses what the order is for; a plan made for another wine goes, with the name it gave, as do treatments for wines taken out. */
  const changeTargets = (keys: TargetKey[]) => {
    setError(null)
    setTargetKeys(keys)
    const chosen = targetsOf(keys, vessels, state.batches).flatMap((item) => (item.wine ? [item.wine] : []))
    const wineIds = chosen.map((wine) => wine.id)
    // A treatment template's products go to wines chosen after it too (1A).
    const joined = chosen.filter((wine) => isWorkable(wine) && !roundBatches.some((item) => item.id === wine.id))
    const added = type === 'Treatment' ? templateTreatments(startedFrom?.products ?? [], joined, catalog) : []
    setTreatments((current) => [...current.filter((line) => wineIds.includes(line.batchId)), ...added])
    if (attached && !keys.includes(wineKey(attached.batch))) {
      setAttached(null)
      if (name === filled.name) setName(initialName)
      setFilled({})
    }
  }
  /**
   * Plans a treatment in its wine's dialog (3A): for the order's wines, the first's dialog, and it goes to each, its
   * amount for that wine's volume; for an order with none, the wine asked for, which joins it.
   */
  const addTreatment = () =>
    onPlanOperation?.('treatment', roundBatches[0], (next, wine) => {
      if (next.kind !== 'treatment') return
      const line = plannedTreatment(next.input, catalog)
      const forOrder = roundBatches.some((item) => item.id === wine.id)
      const others = forOrder ? roundBatches.filter((item) => item.id !== wine.id).flatMap((item) => sameFor(line, item, catalog) ?? []) : []
      // A wine asked for joins the order, with its template's products (1A), less the one just planned for it.
      const joining = forOrder ? [] : templateTreatments(startedFrom?.products ?? [], [wine], catalog).filter((row) => row.productId !== line.productId)
      if (!forOrder) setTargetKeys((current) => [...current, wineKey(wine)])
      setTreatments((current) => [...current, ...joining, line, ...others])
      setError(null)
    })
  /** Opens a planned treatment's dialog again; what's planned there takes its place. */
  const changeTreatment = (line: PlannedTreatment) =>
    onPlanOperation?.(
      'treatment',
      state.batches.find((item) => item.id === line.batchId),
      (next) => {
        if (next.kind === 'treatment') setTreatments((current) => current.map((item) => (item.key === line.key ? plannedTreatment(next.input, catalog, line.key) : item)))
      },
      asPlan(line),
    )
  const changeType = (next: WorkOrderType, fromName = name) => {
    setType(next)
    setError(null)
    // Steps it may no longer have, such as a Filtration once it moves no wine, go.
    setSteps((current) => fittingSteps(next, current))
    // A plan belongs to its kind of work; a filtration's has Filtered ticked.
    const dropped = attached !== null && !planSuits(next, attached.plan)
    // A plan kept, from Racking to Filtration or back, renames the order it named.
    const renamed = attached !== null && !dropped && fromName === filled.name ? planNamed(next, attached.plan, attached.batch) : undefined
    const nextName = dropped && fromName === filled.name ? initialName : (renamed ?? fromName)
    if (dropped) {
      setAttached(null)
      setFilled({})
      if (filled.target && targetKeys.length === 1 && targetKeys[0] === filled.target) setTargetKeys(initialTargets)
    }
    if (renamed) setFilled({ ...filled, name: renamed })
    setName(next === 'Cleaning' && (!nextName.trim() || nextName.startsWith('Work on ')) ? strings.workOrders.steps.cleanName : nextName)
  }

  // Several orders at once can't move wine, so neither can their templates.
  const templates = state.workOrderTemplates.filter((template) => template.active && !(several && needsPlan(template.type)))
  const [templateId, setTemplateId] = useState('')
  const minutesOf = (template: WorkOrderTemplate) =>
    template.estimatedMinutes === undefined ? '' : String(template.estimatedMinutes)
  /**
   * The work menu (Emma 2026-12-30, 2A): a template fills in the order; a kind of work on its own takes out what
   * the last template filled in, keeping anything changed since, so nothing of one kind of work is left in another.
   */
  const choose = (value: string) => {
    const previous = templates.find((item) => item.id === templateId)
    const template = templates.find((item) => item.id === value)
    const nextType = template?.type ?? (value as WorkOrderType)
    setTemplateId(template?.id ?? '')
    if (template) {
      changeType(nextType)
      setName(template.name)
      setEstimate(minutesOf(template))
      setComment(template.description)
      // A table for several wines measures what the template does (#15).
      if (template.readingSetId && readingSets.some((set) => set.id === template.readingSetId)) setReadingSetId(template.readingSetId)
    } else {
      if (previous && estimate === minutesOf(previous)) setEstimate('')
      if (previous && comment === previous.description) setComment('')
      changeType(nextType, previous && name === previous.name ? initialName : name)
    }
    // The template's steps come in place of the last one's; those added here stay, where they fit.
    const brought = template ? templateSteps(template, state.workOrderTemplates).map((step) => ({ ...step, key: crypto.randomUUID(), brought: true })) : []
    setSteps((current) => fittingSteps(nextType, [...current.filter((step) => !step.brought), ...brought]))
    // Its products too, for each wine chosen (1A), in place of the last template's; those planned here stay, and a
    // product planned here for a wine isn't added to it again.
    const products = nextType === 'Treatment' ? (template?.products ?? []) : []
    setTreatments((current) => {
      const kept = current.filter((line) => !line.brought)
      const fresh = templateTreatments(products, roundBatches, catalog).filter((line) => !kept.some((other) => other.batchId === line.batchId && other.productId === line.productId))
      return [...kept, ...fresh]
    })
  }

  // Barrels in storage are kept, not dirty; they're rinsed when filled.
  const dirtyTanks = vessels
    .filter((vessel) => !vessel.batchId && vessel.cleanliness !== 'clean' && vessel.cleanliness !== 'stored')
    .sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
  // A cleaning with no tank chosen lists those to clean.
  const cleaning = type === 'Cleaning' && targets.length === 0
  const perTank = strings.workOrders.perTank
  const batchTarget = (item: Batch) => {
    const vessel = vessels.find((candidate) => candidate.id === item.vesselId)
    return vessel ? perTank.target(vesselLabel(vessel), item.number) : item.number
  }
  const assignedMember = members?.find((member) => member.userId === assigneeUserId)
  // The wines chosen, alone or in their tanks; tanks without wine are left out.
  const roundBatches = targets.flatMap((item) => (item.wine && isWorkable(item.wine) ? [item.wine] : []))
  // An analysis is one order, a row per wine, its readings typed into it (Emma 2026-12-30, 4A).
  const asRound = type === 'Analysis' && roundBatches.length > 0
  // A treatment is one order of additions, for the wines chosen.
  const treating = type === 'Treatment'
  const productNames = [...new Set(treatments.flatMap((line) => state.treatmentProducts.filter((item) => item.id === line.productId).map((item) => item.name)))]
  const startedFrom = templates.find((item) => item.id === templateId)
  // Named for what it adds, unless a template named it; with nothing planned yet, not for the work it opened as.
  const shownName =
    treating && !nameTyped && !startedFrom ? (productNames.length > 0 ? strings.workOrders.additions.name(productNames) : name === initialName ? '' : name) : name
  // A treatment template's products with no lot in stock, so planned for no wine (1A).
  const unstocked = treating
    ? (startedFrom?.products ?? []).flatMap((row) =>
        lotsOf(state.inventoryLots, row.productId).length > 0 ? [] : state.treatmentProducts.filter((item) => item.id === row.productId).map((item) => item.name),
      )
    : []
  // A template for several tanks (#15) makes one order, a row per tank: those chosen, or those to clean.
  const together = Boolean(startedFrom?.severalTanks) && forSeveralTanks(type)
  const rowTanks = cleaning ? dirtyTanks.filter((vessel) => tankIds.includes(vessel.id)) : targets.flatMap((item) => (item.vessel ? [item.vessel] : []))
  const asTanks = together && rowTanks.length > 1
  const rs = strings.workOrders.round
  const tt = strings.workOrders.targets
  // Tanks chosen for an analysis with no wine to measure.
  const noWine = type === 'Analysis' || treating ? targets.filter((item) => !item.wine || !isWorkable(item.wine)) : []
  // Under several chosen, the orders they make; and any left out.
  const targetHint =
    [!several || treating ? undefined : asRound ? rs.note : asTanks ? tt.rowPerTank : tt.each, noWine.length > 0 ? tt.leftOut(noWine.map(targetText).join(', ')) : undefined]
      .filter(Boolean)
      .join(' · ') || undefined
  // Work that moves wine is for one wine; an analysis or a treatment, for wines.
  const winesOnly = needsPlan(type) || type === 'Analysis' || treating
  // A Filtration step (#15), from the template or added here, plans its move with Filtered ticked.
  const bringsFiltration = steps.some((step) => step.type === 'Filtration')
  // What the step in the window may be, beside the order's other steps.
  const changingStep = steps.find((step) => step.key === stepWindow?.key)
  const stepTypes = draftStepTypes(
    type,
    steps.filter((step) => step !== changingStep),
  )
  // What a step starts with (6A): the order's tanks or wines (a cleaning, the tanks they're in), person, and date.
  const scheduledMs = Date.parse(scheduledAt)
  const stepStart: StepStart = {
    targets: cleaning ? rowTanks.map(tankKey) : targetKeys,
    cleanTargets: cleaning
      ? rowTanks.map(tankKey)
      : targets.flatMap((item) => (item.wine?.vesselId ? [tankKey({ id: item.wine.vesselId })] : item.vessel ? [item.key] : [])),
    assignee: assignedMember?.displayName ?? assignee,
    assigneeUserId: assignedMember?.userId,
    scheduledAt: Number.isFinite(scheduledMs) ? new Date(scheduledMs).toISOString() : '',
  }

  return (
    <ModalFrame eyebrow={batch?.number ?? nextWorkOrderCode(orders)} onClose={onClose} title="New work order">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const { minutes, error: minutesError } = parseMinutes(estimate)
          if (minutesError) {
            setError(minutesError)
            return
          }
          if (cleaning && tankIds.length === 0) {
            setError('Choose at least one tank to clean.')
            return
          }
          if (needsPlan(type) && !planned) {
            setError(strings.workOrders.planFirst(type))
            return
          }
          if (planned && needsPlan(type) && !planSuits(type, planned)) {
            setError(strings.workOrders.filteredFirst)
            return
          }
          if (type === 'Analysis' && roundBatches.length === 0) {
            setError(rs.chooseWines)
            return
          }
          const assigneeName = assignedMember?.displayName ?? assignee
          const chosenTemplate = templates.find((item) => item.id === templateId)
          const common = {
            type,
            name,
            batchId: forBatch?.id,
            assignee: assigneeName,
            assigneeUserId: assignedMember?.userId,
            assigneeInitials: initialsFor(assigneeName),
            scheduledAt: new Date(scheduledAt).toISOString(),
            estimatedMinutes: minutes,
            comment: comment.trim() || undefined,
            operation: planned,
            // What the template asks the worker to fill in (#15); what an analysis measures, as chosen.
            items: chosenTemplate?.items?.length ? chosenTemplate.items : undefined,
            readingSetId: type === 'Analysis' ? readingSetId || undefined : chosenTemplate?.readingSetId,
            // What each step's window set; the rest it has from the order it's under (6A).
            steps: steps.length > 0 ? steps.map(({ key: _key, brought: _brought, ...choice }): StepChoice => choice) : undefined,
          }
          if (treating) {
            const made = additionLines(treatments, catalog)
            if ('error' in made) return setError(made.error)
            // One order, for the wine it treats or, over several, for how many.
            const wines = [...new Set(made.lines.map((line) => line.batchId))].flatMap((id) => state.batches.filter((item) => item.id === id))
            const only = wines.length === 1 ? wines[0] : undefined
            setError(
              onSubmit([
                {
                  ...common,
                  name: shownName,
                  operation: undefined,
                  batchId: only?.id,
                  target: only ? batchTarget(only) : rs.target(wines.length),
                  additions: made.lines,
                },
              ]),
            )
            return
          }
          if (asTanks) {
            const vesselIds = rowTanks.map((vessel) => vessel.id)
            const batchIds = rowTanks.flatMap((vessel) => (vessel.batchId ? [vessel.batchId] : []))
            const round: WorkOrderRound = { kind: 'tanks', vesselIds, batchIds }
            setError(onSubmit([{ ...common, batchId: undefined, readingSetId: undefined, target: rs.tanksTarget(vesselIds.length), round }]))
            return
          }
          if (asRound) {
            const set = readingSets.find((item) => item.id === readingSetId)
            if (!set) return setError(rs.noSets)
            const batchIds = roundBatches.map((item) => item.id)
            const round: WorkOrderRound = { kind: 'analysis', batchIds, metricIds: setMeasurements(set, state.analysisDefinitions).map((item) => item.id) }
            const target = roundBatches.length === 1 ? batchTarget(roundBatches[0]) : rs.target(batchIds.length)
            setError(onSubmit([{ ...common, batchId: undefined, target, round }]))
            return
          }
          setError(
            onSubmit(
              targets.length > 0
                ? targets.map((item) => ({ ...common, batchId: item.wine?.id, vesselId: item.vessel?.id, target: targetText(item) }))
                : cleaning
                  ? dirtyTanks
                      .filter((vessel) => tankIds.includes(vessel.id))
                      .map((vessel) => ({ ...common, target: vessel.name, vesselId: vessel.id }))
                  : [{ ...common, target: '' }],
            ),
          )
        }}
      >
        <div className="form-stack">
          {/* What the order is: a kind of work, or one of its templates under it (Emma 2026-12-30, 2A). Wine is moved one
              order at a time, each with its own plan. */}
          <WorkMenu
            disabled={Boolean(plan)}
            label={label('type')}
            onChoose={choose}
            templates={plan ? [] : templates}
            types={workOrderTypes.filter((item) => !several || !needsPlan(item))}
            value={templateId || type}
          />
          <label>
            <span>{label('name')}</span>
            <input
              onChange={(event) => {
                setName(event.target.value)
                setNameTyped(true)
              }}
              required
              value={shownName}
            />
          </label>
          {/* What it's for (Emma 2026-12-30, 7A); a cleaning with none chosen lists the tanks to clean. */}
          {cleaning ? (
            <fieldset className="tank-checklist">
              <legend>{together ? rs.cleanTogether : rs.cleanEach}</legend>
              {dirtyTanks.length === 0 ? (
                <p>No empty tanks need cleaning right now.</p>
              ) : (
                dirtyTanks.map((vessel) => (
                  <label key={vessel.id}>
                    <input
                      checked={tankIds.includes(vessel.id)}
                      onChange={(event) =>
                        setTankIds((current) =>
                          event.target.checked
                            ? [...current, vessel.id]
                            : current.filter((id) => id !== vessel.id),
                        )
                      }
                      type="checkbox"
                    />
                    <strong>{vessel.name}</strong>
                    <small>{sections.get(vessel.id)?.name}</small>
                  </label>
                ))
              )}
            </fieldset>
          ) : (
            <TargetField
              hint={targetHint}
              label={label('target')}
              locked={Boolean(plan)}
              one={needsPlan(type)}
              onChange={changeTargets}
              onChoose={() => setChoosingTargets(true)}
              targets={targets}
              winesOnly={winesOnly}
            />
          )}
          {treating && (
            <PlannedTreatments
              batches={state.batches}
              lines={treatments}
              lots={state.inventoryLots}
              onAdd={onPlanOperation ? addTreatment : undefined}
              onChange={onPlanOperation ? changeTreatment : undefined}
              onRemove={(key) => setTreatments((current) => current.filter((line) => line.key !== key))}
              products={state.treatmentProducts}
              unstocked={unstocked}
              vessels={vessels}
              wines={roundBatches.length}
            />
          )}
          {type === 'Analysis' &&
            (readingSets.length > 0 ? (
              <label>
                <span>{rs.readingSet}</span>
                <select onChange={(event) => setReadingSetId(event.target.value)} value={readingSetId}>
                  {readingSets.map((set) => (
                    <option key={set.id} value={set.id}>
                      {set.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <Note>{rs.noSets}</Note>
            ))}
          {planned && planned.kind !== 'treatment' && <Note title={strings.workOrders.planned}>{describeOperation(planned, state)}</Note>}
          {kind && onPlanOperation && !plan && !several && !treating && (
            <div className="work-order-plan">
              <Button
                icon="calendar"
                onClick={() => onPlanOperation(kind, forBatch, attach, attached?.plan, type === 'Filtration' || bringsFiltration)}
                size="small"
              >
                {attached ? strings.workOrders.changePlan : type === 'Filtration' ? strings.workOrders.planFiltration : strings.workOrders.planIt[kind]}
              </Button>
              {!attached && <small>{strings.workOrders.planHint}</small>}
            </div>
          )}
          <AssigneeField
            currentUserId={currentUserId}
            label={label('assignee')}
            members={members}
            name={assignee}
            onName={setAssignee}
            onUserId={setAssigneeUserId}
            userId={assigneeUserId}
          />
          <div className="form-grid">
            <label>
              <span>{label('scheduled')}</span>
              <input
                onChange={(event) => setScheduledAt(event.target.value)}
                required
                type="datetime-local"
                value={scheduledAt}
              />
            </label>
            <label>
              <span>{label('estimate')}</span>
              <input
                inputMode="numeric"
                min="0"
                onChange={(event) => setEstimate(event.target.value)}
                placeholder="Optional"
                step="1"
                type="number"
                value={estimate}
              />
            </label>
          </div>
          <label>
            <span>{label('description')}</span>
            <textarea onChange={(event) => setComment(event.target.value)} rows={3} value={comment} />
          </label>
          <section aria-label={st.title} className="order-step-list">
            <h3>{st.title}</h3>
            <p className="order-note">{st.draftHint}</p>
            {steps.length > 0 && (
              <ul>
                {steps.map((step) => (
                  <li key={step.key}>
                    <span className="order-step-draft">
                      <button className="text-link" onClick={() => setStepWindow({ key: step.key })} type="button">
                        {step.name}
                      </button>{' '}
                      <small>{step.type}</small>
                    </span>
                    <Button
                      aria-label={st.remove(step.name)}
                      icon="close"
                      onClick={() => setSteps((current) => current.filter((item) => item.key !== step.key))}
                      size="small"
                      title={st.remove(step.name)}
                      variant="ghost"
                    />
                  </li>
                ))}
              </ul>
            )}
            <Button icon="plus" onClick={() => setStepWindow({})} size="small">
              {st.add}
            </Button>
          </section>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" disabled={cleaning && dirtyTanks.length === 0} type="submit">
            <Icon name="check" size={16} />
            {asRound || asTanks || treating
              ? 'Create work order'
              : several
                ? perTank.create(targets.length)
                : cleaning && tankIds.length > 1
                  ? `Create ${tankIds.length} work orders`
                  : 'Create work order'}
          </button>
        </div>
      </form>
      {stepWindow && (
        <StepDialog
          currentUserId={currentUserId}
          eyebrow={st.stepOfNew}
          from={stepStart}
          initial={changingStep}
          key={stepWindow.key ?? 'new'}
          members={members}
          onClose={() => setStepWindow(null)}
          onSave={(choice) => {
            if (!stepTypes.includes(choice.type)) return st.cantAdd
            // A step changed here is the order's own from now on, kept if the template changes.
            setSteps((current) =>
              changingStep
                ? current.map((step) => (step.key === changingStep.key ? { ...choice, key: step.key } : step))
                : [...current, { ...choice, key: crypto.randomUUID() }],
            )
            return null
          }}
          templates={templatesForStep(stepTypes, state.workOrderTemplates)}
          types={stepTypes}
        />
      )}
      {choosingTargets && (
        <ChooseTargetDialog
          batches={state.batches}
          cellars={state.cellars}
          chosen={targetKeys}
          one={needsPlan(type)}
          onChoose={(keys) => {
            changeTargets(keys)
            setChoosingTargets(false)
          }}
          onClose={() => setChoosingTargets(false)}
          vessels={vessels}
          winesOnly={winesOnly}
        />
      )}
    </ModalFrame>
  )
}

function historyLabel(entry: WorkOrderHistoryEntry) {
  switch (entry.status) {
    case 'edited':
      return entry.comment ?? 'Edited'
    case 'done':
      return 'Marked done'
    case 'blocked':
      return 'Cannot proceed'
    case 'cancelled':
      return 'Cancelled'
    default:
      return 'Returned to open'
  }
}

const actionButtons: Record<WorkOrderAction, { label: string; className: string }> = {
  done: { label: 'Mark done', className: 'primary-button' },
  reopen: { label: 'Reopen', className: 'secondary-button' },
  unblock: { label: 'Return to open', className: 'secondary-button' },
  reactivate: { label: 'Reactivate', className: 'secondary-button' },
  block: { label: 'Cannot proceed…', className: 'secondary-button' },
  cancel: { label: 'Cancel order…', className: 'secondary-button danger-outline' },
}

/** Shows a work order, edits its details, and moves it between statuses. */
export function WorkOrderWindow({
  batch,
  canEdit,
  currentUserId,
  members,
  now,
  onAction,
  onAdditionsChange,
  onBookAddition,
  onBookRound,
  onCompare,
  onFinalize,
  onOpenBatch,
  onPrint,
  onFieldsChange,
  onAddStep,
  onOpenOrder,
  onParentFiltrationChange,
  onRoundChange,
  onSave,
  onTakeBackAddition,
  order,
  orders,
  vessel,
}: {
  batch?: Batch
  canEdit: boolean
  currentUserId?: string
  members?: Member[]
  now: number
  onAction: (action: WorkOrderAction, comment?: string) => string | null
  /** Keeps another lot chosen for an addition, or one left out, as it's chosen (Emma 2026-12-28). */
  onAdditionsChange?: (additions: AdditionLine[]) => void
  /** Adds one of the order's additions now. */
  onBookAddition?: (lineId: string) => string | null
  /** Takes back an addition ticked done: the amount back to its lot, noted on the wine. */
  onTakeBackAddition?: (lineId: string) => string | null
  /** Records a round's rows as at one time, which finishes the order. */
  onBookRound?: (booking: { at: string; lotId?: string }) => string | null
  /** Shows a round's wines on one chart. */
  onCompare?: () => void
  /** Opens the operation to review and carry out, instead of only marking the order done. */
  onFinalize?: () => void
  onOpenBatch?: (batchId: string) => void
  onPrint: () => void
  /** Keeps what's filled in on the order (#15), as it's typed. */
  onFieldsChange?: (fields: Record<string, FieldValue>) => void
  /** Adds a step under the order (#15). */
  onAddStep?: (choice: StepChoice) => string | null
  /** Opens another order: a step, or the order a step is part of. */
  onOpenOrder: (orderId: string) => void
  /** For a Filtration step, keeps its details in its order's plan as they're typed. */
  onParentFiltrationChange?: (fields: Record<string, FieldValue>) => void
  /** Keeps what's typed into a round's table, as it's typed. */
  onRoundChange?: (round: WorkOrderRound) => void
  onSave: (changes: WorkOrderEdit) => string | null
  order: WorkOrder
  /** Every order, for its steps or the order it's part of. */
  orders: WorkOrder[]
  vessel?: Vessel
}) {
  const { state } = useWinery().data
  // What the winery calls the app's work-order fields, where it renamed them (#15).
  const label = (key: WorkOrderBuiltIn, own?: string) => workOrderLabel(winerySettings(state.settings), key, own)
  const status = workOrderStatus(order, now)
  // Required fields and steps (#15) keep an order from being done until they are.
  const unfinished = stillToDoOf(order, winerySettings(state.settings), state.vessels)
  const memberIds = new Set(members?.map((member) => member.userId))
  const assignedToMember = order.assigneeUserId && memberIds.has(order.assigneeUserId)
  const [name, setName] = useState(order.name)
  const [assignee, setAssignee] = useState(order.assignee)
  const [assigneeUserId, setAssigneeUserId] = useState(assignedToMember ? order.assigneeUserId! : '')
  const [scheduledAt, setScheduledAt] = useState(() => localDateTimeValue(new Date(order.scheduledAt)))
  const [estimate, setEstimate] = useState(order.estimatedMinutes?.toString() ?? '')
  const [worked, setWorked] = useState(order.workedMinutes?.toString() ?? '')
  const [comment, setComment] = useState(order.comment ?? '')
  const [links, setLinks] = useState(order.links ?? [])
  const [pending, setPending] = useState<'block' | 'cancel' | null>(null)
  const parent = order.parentId ? orders.find((item) => item.id === order.parentId) : undefined
  // Cancelling an order cancels its unfinished steps with it.
  const openSteps = stepsOf(order.id, orders).filter((step) => step.status !== 'done' && step.status !== 'cancelled')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const selectedMember = members?.find((member) => member.userId === assigneeUserId)
  const nextAssignee = selectedMember?.displayName ?? (members ? order.assignee : assignee.trim())
  // An emptied date field must not throw while rendering.
  const scheduledMs = Date.parse(scheduledAt)
  const nextScheduled = Number.isFinite(scheduledMs) ? new Date(scheduledMs).toISOString() : null
  const { minutes, error: minutesError } = parseMinutes(estimate)
  const { minutes: workedMinutes, error: workedError } = parseMinutes(worked, strings.workOrders.worked.invalid)
  const workedChanged = workedMinutes !== order.workedMinutes
  // What it's for (Emma 2026-12-30, 7A): one tank or wine, or none, changed by choosing. An order over several wines
  // or tanks, a plan's, a treatment's, or a filtration riding on its order's plan is for what it was made for.
  const retargets = !order.round && !order.additions?.length && !order.operation && !order.planId && !ridesOnParent(order)
  const startKeys: TargetKey[] = order.vesselId ? [`tank:${order.vesselId}`] : order.batchId ? [`wine:${order.batchId}`] : []
  const startText = startKeys.length === 0 ? order.target : ''
  const [targetKeys, setTargetKeys] = useState<TargetKey[]>(startKeys)
  const [typedTarget, setTypedTarget] = useState(startText)
  const [choosingTarget, setChoosingTarget] = useState(false)
  const targets = targetsOf(targetKeys, state.vessels, state.batches)
  const targetChanged = retargets && (targetKeys.join() !== startKeys.join() || typedTarget !== startText)
  const targetEdit: WorkOrderEdit = !targetChanged
    ? {}
    : { target: targets[0] ? targetText(targets[0]) : typedTarget, batchId: targets[0]?.wine?.id, vesselId: targets[0]?.vessel?.id }
  const dirty =
    name.trim() !== order.name ||
    targetChanged ||
    nextAssignee !== order.assignee ||
    (selectedMember?.userId ?? order.assigneeUserId) !== order.assigneeUserId ||
    nextScheduled !== new Date(order.scheduledAt).toISOString() ||
    minutes !== order.estimatedMinutes ||
    workedChanged ||
    (comment.trim() || undefined) !== order.comment ||
    JSON.stringify(links) !== JSON.stringify(order.links ?? [])
  const history = [...(order.history ?? [])].reverse()

  const run = (action: WorkOrderAction, actionComment?: string) => {
    const result = onAction(action, actionComment)
    setError(result)
    if (!result) {
      setPending(null)
      setReason('')
    }
  }
  /** Time worked typed in just before finishing is kept with it, without a separate Save. */
  const keepWorked = () => {
    if (!workedChanged) return true
    if (workedError) {
      setError(workedError)
      return false
    }
    const result = onSave({ workedMinutes })
    setError(result)
    return !result
  }

  return (
    <div className="order-dialog">
      <div className="order-summary">
        <div className="order-summary-top">
          <span className={`order-status ${status}`}>{workOrderStatusLabel(status)}</span>
          <Button icon="print" onClick={onPrint} size="small">
            {strings.print.order}
          </Button>
        </div>
        {order.operation && <Note title={strings.workOrders.planned}>{describeOperation(order.operation, state)}</Note>}
        {order.planId && <span className="order-plan-tag">Fermentation plan</span>}
        <dl>
          <div>
            <dt>{label('scheduled')}</dt>
            <dd>{formatDateTime(order.scheduledAt)}</dd>
          </div>
          <div>
            <dt>{label('assignee')}</dt>
            <dd>{order.assignee}</dd>
          </div>
          {order.estimatedMinutes !== undefined && (
            <div>
              <dt>{label('estimate', 'Estimated')}</dt>
              <dd>{order.estimatedMinutes} min</dd>
            </div>
          )}
          {order.workedMinutes !== undefined && (
            <div>
              <dt>{label('worked', strings.workOrders.worked.summary)}</dt>
              <dd>{strings.print.minutes(order.workedMinutes)}</dd>
            </div>
          )}
          {order.target && (
            <div>
              <dt>{label('target')}</dt>
              <dd>
                {batch && onOpenBatch ? (
                  <button className="text-link" onClick={() => onOpenBatch(batch.id)} type="button">
                    {order.target}
                  </button>
                ) : (
                  order.target
                )}
              </dd>
            </div>
          )}
        </dl>
        {order.status === 'blocked' && order.blockedReason && (
          <p className="order-blocked-reason">
            <Icon name="alert" size={14} />
            {order.blockedReason}
          </p>
        )}
        {order.type === 'Cleaning' && vessel && order.status !== 'done' && order.status !== 'cancelled' && (
          <p className="order-note">
            {vessel.cleanliness === 'stored' ? strings.barrels.rinsing.note(vessel.name) : `Marking this order done records ${vessel.name} as cleaned.`}
          </p>
        )}
        {!canEdit && order.comment && <p className="order-description">{order.comment}</p>}
        <LinkList label={strings.links.title} links={order.links ?? []} />
      </div>

      {order.round && (
        <RoundTable
          editable={
            canEdit &&
            Boolean(onBookRound) &&
            !(order.round.kind !== 'tanks' && order.round.bookedAt) &&
            availableWorkOrderActions(order).includes('done')
          }
          items={order.items}
          name={order.name}
          onBook={(booking) => onBookRound?.(booking) ?? null}
          onChange={(round) => onRoundChange?.(round)}
          onCompare={order.round.kind === 'analysis' && order.round.batchIds.length > 1 ? onCompare : undefined}
          round={order.round}
        />
      )}

      {order.additions && order.additions.length > 0 && (
        <AdditionsList
          additions={order.additions}
          batches={state.batches}
          editable={canEdit && Boolean(onBookAddition) && availableWorkOrderActions(order).includes('done')}
          lots={state.inventoryLots}
          onBook={(lineId) => onBookAddition?.(lineId) ?? null}
          onChange={(additions) => onAdditionsChange?.(additions)}
          onTakeBack={(lineId) => onTakeBackAddition?.(lineId) ?? null}
          products={state.treatmentProducts}
          vessels={state.vessels}
        />
      )}

      {/* Over several tanks (#15), the fields are asked for each tank, in the table. */}
      {order.round?.kind !== 'tanks' && (
        <OrderFields
          editable={canEdit && Boolean(onFieldsChange) && availableWorkOrderActions(order).includes('done')}
          key={order.id}
          onChange={(fields) => onFieldsChange?.(fields)}
          order={order}
        />
      )}

      {ridesOnParent(order) && parent?.operation && (
        <StepFiltration
          editable={canEdit && Boolean(onParentFiltrationChange) && takesSteps(parent) && availableWorkOrderActions(order).includes('cancel')}
          key={`filtration-${order.id}`}
          onChange={(fields) => onParentFiltrationChange?.(fields)}
          parent={parent}
        />
      )}

      <OrderSteps
        canAdd={canEdit}
        currentUserId={currentUserId}
        members={members}
        now={now}
        onAdd={onAddStep}
        onOpen={onOpenOrder}
        order={order}
        orders={orders}
      />

      {canEdit && (
        <form
          className="form-stack order-edit"
          onSubmit={(event) => {
            event.preventDefault()
            if (minutesError || workedError) {
              setError(minutesError ?? workedError ?? null)
              return
            }
            if (!nextScheduled) {
              setError('Enter a valid schedule.')
              return
            }
            setError(
              onSave({
                name,
                ...targetEdit,
                assignee: nextAssignee,
                assigneeUserId: selectedMember?.userId ?? order.assigneeUserId,
                scheduledAt: nextScheduled,
                estimatedMinutes: minutes,
                workedMinutes,
                comment,
                links,
              }),
            )
          }}
        >
          <label>
            <span>{label('name')}</span>
            <input onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          {retargets && (
            <TargetField
              label={label('target')}
              one
              onChange={setTargetKeys}
              onChoose={() => setChoosingTarget(true)}
              onText={setTypedTarget}
              targets={targets}
              text={typedTarget}
              winesOnly={order.type === 'Analysis'}
            />
          )}
          <AssigneeField
            currentUserId={currentUserId}
            extraName={members && !assignedToMember ? order.assignee : undefined}
            label={label('assignee')}
            members={members}
            name={assignee}
            onName={setAssignee}
            onUserId={setAssigneeUserId}
            userId={assigneeUserId}
          />
          <div className="form-grid">
            <label>
              <span>{label('scheduled')}</span>
              <input
                onChange={(event) => setScheduledAt(event.target.value)}
                required
                type="datetime-local"
                value={scheduledAt}
              />
            </label>
            <label>
              <span>{label('estimate')}</span>
              <input
                inputMode="numeric"
                min="0"
                onChange={(event) => setEstimate(event.target.value)}
                placeholder="Optional"
                step="1"
                type="number"
                value={estimate}
              />
            </label>
            <label>
              <span>{label('worked', strings.workOrders.worked.label)}</span>
              <input
                inputMode="numeric"
                min="0"
                onChange={(event) => setWorked(event.target.value)}
                placeholder="Optional"
                step="1"
                type="number"
                value={worked}
              />
            </label>
          </div>
          <label>
            <span>{label('description')}</span>
            <textarea onChange={(event) => setComment(event.target.value)} rows={3} value={comment} />
          </label>
          <LinkEditor links={links} onChange={setLinks} />
          <div className="order-save">
            <button className="secondary-button" disabled={!dirty} type="submit">
              <Icon name="check" size={15} />
              Save changes
            </button>
          </div>
        </form>
      )}

      {canEdit && (
        <div className="order-actions">
          {pending ? (
            <div className="order-reason">
              <label>
                <span>
                  {pending === 'block' ? "Why can't the work proceed?" : 'Reason for cancelling (optional)'}
                </span>
                <textarea autoFocus onChange={(event) => setReason(event.target.value)} rows={2} value={reason} />
              </label>
              {pending === 'cancel' && openSteps.length > 0 && <p className="order-note">{strings.workOrders.steps.cancelsToo(openSteps.length)}</p>}
              <div>
                <button className="secondary-button" onClick={() => setPending(null)} type="button">
                  Back
                </button>
                <button
                  className="danger-button"
                  disabled={pending === 'block' && !reason.trim()}
                  onClick={() => run(pending, reason)}
                  type="button"
                >
                  {pending === 'block' ? 'Mark cannot proceed' : 'Cancel order'}
                </button>
              </div>
            </div>
          ) : (
            // A round is finished by booking its table; once booked, reopened, it's simply marked done.
            // A Filtration step is done with its order's move, not on its own.
            availableWorkOrderActions(order)
              .filter((action) => !(awaitsBooking(order) && action === 'done'))
              .filter((action) => !(ridesOnParent(order) && (action === 'done' || action === 'reopen')))
              .map((action) => (
              <button
                className={actionButtons[action].className}
                disabled={action === 'done' && unfinished.length > 0}
                key={action}
                onClick={() => {
                  if (action === 'block' || action === 'cancel') setPending(action)
                  else if (action === 'done' && !keepWorked()) return
                  else if (action === 'done' && onFinalize) onFinalize()
                  else run(action)
                }}
                type="button"
              >
                {action === 'done' && <Icon name="check" size={16} />}
                {action === 'done' && onFinalize ? strings.workOrders.finalizeAction : actionButtons[action].label}
              </button>
            ))
          )}
        </div>
      )}

      {error && <p className="form-error">{error}</p>}

      <section className="order-history" aria-label="History">
        <h3>History</h3>
        <ol>
          {history.map((entry, index) => (
            <li key={`${entry.at}-${index}`}>
              <strong>{historyLabel(entry)}</strong>
              <span>
                {entry.actor} · {formatDateTime(entry.at)}
              </span>
              {entry.comment && entry.status !== 'edited' && <p>{entry.comment}</p>}
            </li>
          ))}
          <li>
            <strong>Created</strong>
            <span>{order.createdBy ?? (order.planId ? 'Fermentation plan' : 'Unknown')}</span>
          </li>
        </ol>
      </section>
      {choosingTarget && (
        <ChooseTargetDialog
          batches={state.batches}
          cellars={state.cellars}
          chosen={targetKeys}
          one
          onChoose={(keys) => {
            setTargetKeys(keys)
            setChoosingTarget(false)
          }}
          onClose={() => setChoosingTarget(false)}
          vessels={state.vessels}
          winesOnly={order.type === 'Analysis'}
        />
      )}
    </div>
  )
}

/** An order's window: its details, what to fill in, its steps, and what can be done with it. */
export function WorkOrderDialog({ onClose, ...props }: ComponentProps<typeof WorkOrderWindow> & { onClose: () => void }) {
  return (
    <ModalFrame eyebrow={workOrderEyebrow(props.order)} onClose={onClose} title={props.order.name}>
      <WorkOrderWindow {...props} />
    </ModalFrame>
  )
}
