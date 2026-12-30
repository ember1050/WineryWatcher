import { useEffect, useMemo, useState, type ReactNode, type SetStateAction } from 'react'
import {
  applyTreatment,
  awaitsBooking,
  blendBatches,
  changeBatchVolume,
  cleaningsBetween,
  currentActor,
  finalizesOperation,
  finishBatch,
  formatVolume,
  getVesselState,
  initialsFor,
  isWaiting,
  isWorkable,
  partsOf,
  changeWorkOrderStatus,
  editWorkOrder,
  markVesselClean,
  nextWorkOrderCode,
  openCleaningOrder,
  rackBatch,
  recordReadings,
  splitBatch,
  startBatch,
  workOrderActionLabel,
  vesselLabel,
  workOrderStatus,
  workOrderStatusLabel,
  winerySettings,
  type CurrentUser,
  type WorkOrderAction,
  type WorkOrderEdit,
} from '../domain/domain'
import { setDateStyle } from '../domain/format'
import { BatchReport } from '../features/batches/BatchReport'
import { downloadWorkbook } from '../lib/download'
import { ApplyPlanModal, PlanTemplateModal } from '../features/fermentation/FermentationPlans'
import {
  advanceFermentationPlan,
  applyFermentationPlan,
  cancelFermentationPlan,
  closePlansForInactiveBatches,
  planForBatch,
  planProgress,
} from '../domain/fermentation'
import { densityScale, wineryDensityUnit } from '../domain/density'
import { bookReadingRound, bookTreatmentRound } from '../domain/rounds'
import { bookAddition, takeBackAddition } from '../domain/additions'
import { setMeasurements, wineryForms } from '../domain/forms'
import { targetsOf, targetText } from '../domain/targets'
import { stillToDoOf } from '../domain/workOrderFields'
import {
  cancelSteps,
  filteringPlan,
  openStepsOf,
  ridesOnParent,
  stepsOf,
  stepTypes,
  takesSteps,
  unfilteredPlan,
  type StepChoice,
} from '../domain/workOrderSteps'
import { NotificationBell } from '../features/notifications/NotificationBell'
import { deriveNotifications, type AppNotification } from '../domain/notifications'
import { StockReport } from '../features/tanks/StockReport'
import type {
  AdditionLine,
  BarrelCare,
  Batch,
  PackagedOutput,
  BlendBatchesInput,
  FermentationPlanTemplate,
  FieldValue,
  MetricId,
  PlannedOperation,
  RackBatchInput,
  SplitBatchInput,
  TreatmentApplicationInput,
  Vessel,
  VolumeChangeInput,
  WebLink,
  WorkOrder,
  WorkOrderRound,
} from '../domain/types'
import { BrandMark, Icon, Toast, type IconName } from '../ui/ui'
import type { Member, WineryRole } from '../storage/cloud/api'
import { strings } from '../strings'
import type { SyncStatus } from '../storage/cloud/useCloudWinery'
import type { Screen, Screens, ViewId } from './places'
import { createActions, type CreateAction } from './createMenu'
import { AccountMenu, ChooseBatchDialog, ChooseTankDialog, EmptyTankDialog, FeedbackDialog, SearchDialog } from './WorkspaceDialogs'
import { KeptChangesDialog } from './KeptChangesDialog'
import { WhatsNew } from './WhatsNew'
import { WorkOrderDialog, WorkOrderModal, type WorkOrderDraft } from '../features/work-orders/WorkOrderDialogs'
import { FinishStepsDialog } from '../features/work-orders/OrderSteps'
import {
  BatchDetailsDialog,
  BlendDialog,
  FinishBatchDialog,
  PutInTankDialog,
  RackDialog,
  SplitDialog,
  TreatmentDialog,
  VolumeDialog,
} from '../features/batches/OperationDialogs'
import { usePersistentState } from '../lib/usePersistentState'
import { tankSections } from '../domain/layout'
import { phoneLayout, useMediaQuery } from '../lib/useMediaQuery'
import { sampleWineryState, type WineryData } from '../storage/wineryData'
import { CellarView } from '../features/cellar/CellarView'
import { TankDialog } from '../features/tanks/TankDialog'
import { FinalizeOperation, PlanOperation } from '../features/work-orders/FinalizeOperation'
import { PrintOrdersDialog } from '../features/work-orders/PrintOrdersDialog'
import { CompareDialog } from '../features/measurements/CompareChart'
import { VesselsView } from '../features/tanks/VesselsView'
import { BatchesView } from '../features/batches/BatchesView'
import { BatchWorkspace } from '../features/batches/BatchWorkspace'
import { WaitingBatches } from '../features/batches/WaitingBatches'
import { WorkOrdersView } from '../features/work-orders/WorkOrdersView'
import { ReceiveLotDialog } from '../features/treatments/ReceiveLotDialog'
import { TreatmentsView, LotDetailModal } from '../features/treatments/TreatmentsView'
import { settingsGroups, type SettingsSection } from '../features/settings/sections'
import { SettingsView } from '../features/settings/SettingsView'
import type { WineryDeletion } from '../features/settings/DeleteWineryDialog'
import { AddTanksDialog } from '../features/tanks/AddTanksDialog'
import { DismissedSetup, SetupChecklist } from '../features/setup/SetupChecklist'
import { setupSteps } from '../domain/setup'
import { Button } from '../ui/Button'
import { Menu, type MenuItem } from '../ui/Menu'
import { cleanLinks } from '../systems/links'
import { WineryContext, type Permissions } from '../systems/winery'
import {
  StartBatchModal,
  ObservationModal,
  AnalysisHistoryModal,
} from '../features/batches/BatchDialogs'
import { TargetDialog } from '../features/batches/TargetDialog'
import { barrelStorage, isBarrel } from '../domain/barrels'
import { lastVesselId } from '../domain/packaging'
import { inUse } from '../domain/removal'
import { BarrelCareDialog } from '../features/barrels/BarrelCareDialog'


export type BatchDialogType =
  | 'details'
  | 'rack'
  | 'split'
  | 'blend'
  | 'volume'
  | 'treatment'
  | 'finish'
  | 'work-order'
  | 'target'

const navItems: Array<{ id: ViewId; label: string; icon: IconName }> = [
  { id: 'cellar', label: 'Cellars', icon: 'cellar' },
  { id: 'vessels', label: 'Tanks', icon: 'vessels' },
  { id: 'batches', label: 'Batches', icon: 'batches' },
  { id: 'work-orders', label: 'Work orders', icon: 'clipboard' },
  { id: 'treatments', label: 'Treatments', icon: 'treatment' },
]

// A page's title alone says what it is; the Cellars page also names the cellar shown.
const headings: Record<ViewId, { title: string }> = {
  cellar: { title: 'Cellars' },
  vessels: { title: 'Tanks' },
  batches: { title: 'Batches' },
  'work-orders': { title: 'Work orders' },
  treatments: { title: 'Treatments' },
  settings: { title: strings.settings.page.title },
}

export type WorkspaceMember = Pick<Member, 'userId' | 'displayName' | 'role' | 'email'>

export interface WorkspaceAccount {
  userId: string
  email: string
  displayName: string
  role: WineryRole
  members: WorkspaceMember[]
}

const syncLabels: Record<SyncStatus, string> = {
  loading: 'Loading…',
  saved: 'All changes saved',
  saving: 'Saving…',
  offline: 'Offline · will retry',
  error: 'Not saved',
}

export interface WorkspaceProps {
  data: WineryData
  mode: 'demo' | 'cloud'
  /** The screen the address shows. */
  screen: Screen
  /** Changes the address to show another screen. */
  screens: Screens
  wineryName: string
  winerySubtitle: string
  /** Prefix for this winery's per-device settings in local storage. */
  storagePrefix: string
  account?: WorkspaceAccount
  syncStatus?: SyncStatus
  externalNotice?: { id: number; message: string } | null
  /** Shown once as the workspace opens, such as the demo starting again from a newer sample. */
  startNotice?: string
  /** Shared wineries: the account, team, and (owners) winery name panels of Settings. */
  settingsPanels?: { account: ReactNode; team: ReactNode; activity?: ReactNode; wineryName?: ReactNode; copySetup?: ReactNode }
  /** Shared wineries, owners only: deletes the open winery, then leaves it. */
  onDeleteWinery?: (deletion: WineryDeletion) => Promise<void>
  /** Leaves the shared winery for the demo; the session and chosen winery stay for coming back. */
  onOpenDemo?: () => void
  onSignIn?: () => void
  onSignOut?: () => void
  onSwitchWinery?: () => void
  onSendFeedback?: (message: string, context: Record<string, unknown>) => Promise<void>
}

export function Workspace({
  account,
  data,
  externalNotice,
  mode,
  onDeleteWinery,
  onOpenDemo,
  onSendFeedback,
  onSignIn,
  onSignOut,
  onSwitchWinery,
  screen,
  screens,
  settingsPanels,
  startNotice,
  storagePrefix,
  syncStatus,
  wineryName,
  winerySubtitle,
}: WorkspaceProps) {
  const activeView = screen.view
  const phone = useMediaQuery(phoneLayout)
  const { state, set } = data
  const {
    analysisDefinitions,
    batches,
    categories,
    cellarLayout,
    cellars,
    fermentationPlans,
    inventoryLots,
    inventoryMovements,
    lineage,
    planTemplates,
    qualityGrades,
    sanitationRecords,
    treatmentApplications,
    treatmentProducts,
    varieties,
    vessels,
    workOrders,
  } = state
  // Archived tanks stay in `vessels` for history and for commands, which write the whole list back.
  // The map, lists, counts, and choices show only `tanks`, those in use.
  const tanks = useMemo(() => vessels.filter(inUse), [vessels])
  const archivedTanks = useMemo(() => vessels.filter((vessel) => !inUse(vessel)), [vessels])
  // Treatments taken back stay in `treatmentApplications` for history and for commands; lists, totals,
  // and charts show only those still on the wine.
  const appliedTreatments = useMemo(() => treatmentApplications.filter((item) => !item.takenBack), [treatmentApplications])
  const {
    batches: setBatches,
    cellarLayout: setCellarLayout,
    fermentationPlans: setFermentationPlans,
    inventoryLots: setInventoryLots,
    inventoryMovements: setInventoryMovements,
    lineage: setLineage,
    planTemplates: setPlanTemplates,
    treatmentApplications: setTreatmentApplications,
    workOrders: setWorkOrders,
  } = set
  const settings = winerySettings(state.settings)
  // Before anything below renders a date.
  setDateStyle(settings.dateStyle)
  const [settingsSection, setSettingsSection] = usePersistentState<SettingsSection>(
    `${storagePrefix}.settings-section`,
    'account',
  )
  // Collapsing keeps the checklist's heading; dismissing removes it until Settings brings it back.
  const [setupCollapsed, setSetupCollapsed] = usePersistentState(`${storagePrefix}.setup-collapsed`, false)
  const [setupDismissed, setSetupDismissed] = usePersistentState(`${storagePrefix}.setup-dismissed`, false)
  const [settingsSeen, setSettingsSeen] = usePersistentState(`${storagePrefix}.settings-seen`, false)
  const [readNotificationIds, setReadNotificationIds] = usePersistentState<
    string[]
  >(`${storagePrefix}.notifications-read`, [])
  const can: Permissions = {
    manage: mode === 'demo' || account?.role === 'owner',
    edit: mode === 'demo' || (account !== undefined && account.role !== 'viewer'),
    add: (list) => mode === 'demo' || account?.role === 'owner' || (account?.role === 'cellar_worker' && settings.workerAdds.includes(list)),
  }
  // Members who can't change the setup are told whom to ask.
  const owners = (account?.members ?? []).filter((member) => member.role === 'owner').map((member) => member.displayName)
  const currentUser: CurrentUser = account
    ? { name: account.displayName, userId: account.userId }
    : { name: currentActor() }
  // Cleanings a change makes go into each tank's history, as commands do.
  const setVessels = (next: SetStateAction<Vessel[]>) => {
    const cleanings = cleaningsBetween(vessels, typeof next === 'function' ? next(vessels) : next, currentUser.name)
    set.vessels(next)
    if (cleanings.length > 0) set.sanitationRecords((current) => [...cleanings, ...current])
  }
  const assignableMembers = account?.members.filter((member) => member.role !== 'viewer')
  const [searchOpen, setSearchOpen] = useState(false)
  const [openOrderId, setOpenOrderId] = useState<string | null>(null)
  /** An operation from a batch dialog being saved as a work order instead. */
  const [plannedOrder, setPlannedOrder] = useState<{ batchId: string; operation: PlannedOperation } | null>(null)
  /** An operation planned for a new work order still open: its kind, its batch once chosen, and where the plan goes. */
  const [planningOrder, setPlanningOrder] = useState<{
    kind: PlannedOperation['kind']
    batchId: string | null
    attach: (plan: PlannedOperation, batch: Batch) => void
    initial?: PlannedOperation
    filtered?: boolean
  } | null>(null)
  const planForOrder = (
    kind: PlannedOperation['kind'],
    batch: Batch | undefined,
    attach: (plan: PlannedOperation, batch: Batch) => void,
    initial?: PlannedOperation,
    filtered?: boolean,
  ) => setPlanningOrder({ kind, batchId: batch?.id ?? null, attach, initial, filtered })
  const [finalizingOrderId, setFinalizingOrderId] = useState<string | null>(null)
  // An order just done whose open steps could be marked done too (#15).
  const [finishingStepsOf, setFinishingStepsOf] = useState<string | null>(null)
  const [printingOrderIds, setPrintingOrderIds] = useState<string[] | null>(null)
  const [comparing, setComparing] = useState<{ batchIds: string[]; metricId?: string; eyebrow?: string } | null>(null)
  const [choosingTank, setChoosingTank] = useState(false)
  // A batch action from the + menu, started away from a batch's page, waits for its batch.
  const [choosingBatchFor, setChoosingBatchFor] = useState<CreateAction | null>(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [applyPlanBatchId, setApplyPlanBatchId] = useState<string | null>(null)
  const [templateEditor, setTemplateEditor] = useState<{
    templateId?: string
  } | null>(null)
  const [reportBatchId, setReportBatchId] = useState<string | null>(null)
  const tanksMode = activeView === 'vessels' && screen.item === 'stock' ? 'stock' : 'register'
  const setTanksMode = (next: 'register' | 'stock') =>
    screens.show(next === 'stock' ? { view: 'vessels', item: 'stock' } : { view: 'vessels' }, { replace: true })
  // The batch screen's address names its batch.
  const selectedBatchId = activeView === 'batches' ? (screen.item ?? null) : null
  const openBatch = (batchId: string) => screens.show({ view: 'batches', item: batchId })
  /** The start form, for a tank or, with null, for a batch not in a tank yet. */
  const [starting, setStarting] = useState<{ vesselId: string | null } | null>(null)
  /** An empty tank chosen while batches wait for one: start a batch, or put one in. */
  const [emptyTankId, setEmptyTankId] = useState<string | null>(null)
  /** Barrels whose sulfur or holding water is being recorded. */
  const [caring, setCaring] = useState<{ vesselIds: string[]; kind: BarrelCare } | null>(null)
  /** A batch not in a tank being put in one, perhaps one already chosen. */
  const [puttingIn, setPuttingIn] = useState<{ batchId: string; vesselId?: string } | null>(null)
  const [observationBatchId, setObservationBatchId] = useState<string | null>(null)
  const [batchDialog, setBatchDialog] = useState<{
    type: BatchDialogType
    batchId: string
  } | null>(null)
  const [analysisHistory, setAnalysisHistory] = useState<{
    batchId: string
    metricId: string
  } | null>(null)
  const [receiveLotOpen, setReceiveLotOpen] = useState(false)
  /** The cellar a run of new tanks goes into, while that dialog is open. */
  const [addingTanksTo, setAddingTanksTo] = useState<string | null>(null)
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null)
  const [vesselEditor, setVesselEditor] = useState<{
    mode: 'create' | 'edit'
    vesselId?: string
    cellarId?: string
  } | null>(null)
  // The cellar map's address names its cellar when one was chosen; elsewhere
  // the last one chosen is kept, for new tanks and coming back to the map.
  const [chosenCellarId, setChosenCellarId] = useState(() => (activeView === 'cellar' && screen.item) || (cellars[0]?.id ?? ''))
  const shownCellarId = activeView === 'cellar' && screen.item ? screen.item : chosenCellarId
  const selectedCellarId = cellars.some((cellar) => cellar.id === shownCellarId)
    ? shownCellarId
    : (cellars[0]?.id ?? '')
  const selectCellar = (cellarId: string) => {
    setChosenCellarId(cellarId)
    if (activeView === 'cellar') screens.show({ view: 'cellar', item: cellarId }, { replace: true })
  }
  const [newWorkOrderBatchId, setNewWorkOrderBatchId] = useState<
    string | null | undefined
  >(undefined)
  // Tanks chosen in the tank list, each getting its own new work order.
  const [orderTankIds, setOrderTankIds] = useState<string[] | null>(null)
  // Tanks a new Cleaning order is for, ordered from the tank (Emma 2026-12-29).
  const [cleanTankIds, setCleanTankIds] = useState<string[] | null>(null)
  const orderTanks = orderTankIds?.flatMap((id) => vessels.filter((vessel) => vessel.id === id))
  const [orderBatchIds, setOrderBatchIds] = useState<string[] | null>(null)
  // The wines due a fermentation check, given one order measuring the check (Emma 2026-12-28).
  const [orderForChecks, setOrderForChecks] = useState(false)
  const orderBatches = orderBatchIds?.flatMap((id) => batches.filter((batch) => batch.id === id))
  const [notice, setNotice] = useState<{ id: number; message: string } | null>(() =>
    startNotice ? { id: 1, message: startNotice } : null,
  )

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [activeView, selectedBatchId])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const selectedBatch = batches.find((batch) => batch.id === selectedBatchId)
  const selectedVessel = selectedBatch
    ? vessels.find((vessel) => vessel.id === selectedBatch.vesselId)
    : undefined
  const startVessel = vessels.find((vessel) => vessel.id === starting?.vesselId)
  const emptyTank = vessels.find((vessel) => vessel.id === emptyTankId)
  const puttingInBatch = batches.find((batch) => batch.id === puttingIn?.batchId && isWaiting(batch))
  const observationBatch = batches.find(
    (batch) => batch.id === observationBatchId,
  )
  const dialogBatch = batchDialog
    ? batches.find((batch) => batch.id === batchDialog.batchId)
    : undefined
  const selectedPlan = selectedBatch
    ? planForBatch(fermentationPlans, selectedBatch.id)
    : undefined
  const applyPlanBatch = batches.find((batch) => batch.id === applyPlanBatchId)
  const reportBatch = batches.find((batch) => batch.id === reportBatchId)
  const openOrder = openOrderId ? workOrders.find((order) => order.id === openOrderId) : undefined
  // Where each tank stands, for notices about a section's barrels.
  const tankPlaces = tankSections(state)
  const notifications = deriveNotifications({
    batches,
    vessels: tanks,
    workOrders,
    plans: fermentationPlans,
    lots: inventoryLots,
    now,
    currentUser,
    barrels: {
      records: sanitationRecords,
      settings,
      placeOf: (vessel) => tankPlaces.get(vessel.id)?.name ?? cellars.find((cellar) => cellar.id === vessel.cellarId)?.name ?? vessel.name,
    },
    densityWords: densityScale(wineryDensityUnit(analysisDefinitions)).words,
  })
  const people = assignableMembers
    ? assignableMembers.map((member) => member.displayName)
    : Array.from(
        new Set([currentActor(), ...workOrders.map((order) => order.assignee)]),
      ).sort()

  // Each notice is a new object, so its effect replaces the previous timer.
  const showNotice = (message: string) =>
    setNotice((current) => ({ id: (current?.id ?? 0) + 1, message }))
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3200)
    return () => window.clearTimeout(timer)
  }, [notice])

  // Sync problems from a shared winery show in the same toast for a while.
  const [hiddenExternalNoticeId, setHiddenExternalNoticeId] = useState<number | null>(null)
  const externalMessage =
    externalNotice && externalNotice.id !== hiddenExternalNoticeId ? externalNotice.message : null
  useEffect(() => {
    if (!externalNotice) return
    const timer = window.setTimeout(() => setHiddenExternalNoticeId(externalNotice.id), 8000)
    return () => window.clearTimeout(timer)
  }, [externalNotice])

  useEffect(() => {
    const openSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', openSearch)
    return () => window.removeEventListener('keydown', openSearch)
  }, [])

  const openVessel = (vessel: Vessel) => {
    if (vessel.batchId) {
      openBatch(vessel.batchId)
      return
    }
    if (!can.edit) {
      showNotice(`${vessel.name} is empty.`)
      return
    }
    // An empty barrel also offers its care: sulfur or holding water. A tank that needs cleaning offers its cleaning.
    if (isBarrel(vessel) || batches.some(isWaiting) || getVesselState(vessel, batches) === 'needs-cleaning') setEmptyTankId(vessel.id)
    else setStarting({ vesselId: vessel.id })
  }

  const closeBatchDialog = () => setBatchDialog(null)
  const planOperation = (operation: PlannedOperation) => {
    if (!batchDialog) return
    setPlannedOrder({ batchId: batchDialog.batchId, operation })
    setBatchDialog(null)
  }
  const finalizingOrder = finalizingOrderId ? workOrders.find((order) => order.id === finalizingOrderId) : undefined
  const finishingParent = finishingStepsOf ? workOrders.find((order) => order.id === finishingStepsOf) : undefined
  const finishingSteps = finishingParent ? openStepsOf(finishingParent.id, workOrders, settings) : undefined
  const planningBatch = planningOrder?.batchId ? batches.find((batch) => batch.id === planningOrder.batchId) : undefined
  const printingOrders = printingOrderIds?.flatMap((id) => workOrders.filter((order) => order.id === id))
  const finalizingBatch = finalizingOrder?.batchId ? batches.find((batch) => batch.id === finalizingOrder.batchId) : undefined
  const startFinalizing = (order: WorkOrder) => {
    setOpenOrderId(null)
    setFinalizingOrderId(order.id)
    if (!order.operation && order.batchId) setObservationBatchId(order.batchId)
  }
  /** Records readings; when finalizing an analysis order, the order is done too. */
  const submitObservation = (readings: Array<{ metricId: MetricId; value: number }>, observedAt: string, comment?: string) =>
    finalizingOrder && !finalizingOrder.operation
      ? finalizeOrder(finalizingOrder, () => handleReadings(readings, observedAt, comment))
      : handleReadings(readings, observedAt, comment)
  /**
   * Carries out an order's operation with the reviewed values, then marks the order done, and its
   * Filtration step (#15) with it, or cancelled if the move went without Filtered.
   */
  const finalizeOrder = (order: WorkOrder, run: () => string | null, filtered = false) => {
    if (order.status === 'done' || order.status === 'cancelled') return strings.workOrders.alreadyFinished
    const unfinished = stillToDo(order)
    if (unfinished) return unfinished
    const error = run()
    if (error) return error
    // oxlint-disable-next-line react/purity -- runs when a dialog is submitted, not while rendering
    const at = new Date().toISOString()
    const s = strings.workOrders.steps
    setWorkOrders((current) =>
      current.map((item) => {
        if (item.id === order.id) return changeWorkOrderStatus(item, 'done', { at, comment: strings.workOrders.finalizedComment })
        if (item.parentId !== order.id || !ridesOnParent(item) || item.status === 'done' || item.status === 'cancelled') return item
        return filtered
          ? changeWorkOrderStatus(item, 'done', { at, comment: s.filteredWith(order.code) })
          : changeWorkOrderStatus(item, 'cancel', { at, comment: s.notFiltered(order.code) })
      }),
    )
    setFinalizingOrderId(null)
    afterDone(order, strings.workOrders.finalized(order.code))
    return null
  }
  /**
   * Once an order is done (#15): asks whether to mark its open steps done too, if any can be, or
   * says which are still open.
   */
  const afterDone = (order: WorkOrder, message: string) => {
    const { along, staying } = order.parentId ? { along: [], staying: [] } : openStepsOf(order.id, workOrders, settings)
    if (along.length > 0) setFinishingStepsOf(order.id)
    const open = along.length === 0 ? staying.map(({ step }) => step.code) : []
    showNotice(open.length > 0 ? `${message} ${strings.workOrders.steps.stillOpen(open)}` : message)
  }
  /** Marks an order's open steps done with it (#15), recording a cleaning step's cleaning as finishing it alone would. */
  const finishSteps = (parent: WorkOrder, steps: WorkOrder[]) => {
    // oxlint-disable-next-line react/purity -- runs when the question is answered, not while rendering
    const at = new Date().toISOString()
    const ids = new Set(steps.map((step) => step.id))
    const comment = strings.workOrders.steps.doneWith(parent.code)
    setWorkOrders((current) =>
      current.map((item) =>
        ids.has(item.id) && item.status !== 'done' && item.status !== 'cancelled' ? changeWorkOrderStatus(item, 'done', { at, comment }) : item,
      ),
    )
    const cleaned = steps.flatMap((step) => {
      const vessel = step.type === 'Cleaning' ? vessels.find((item) => item.id === step.vesselId) : undefined
      return vessel && !vessel.batchId && vessel.cleanliness !== 'clean' ? [vessel] : []
    })
    if (cleaned.length > 0) {
      setVessels((current) =>
        cleaned.reduce((next, vessel) => (next.some((item) => item.id === vessel.id && !item.batchId) ? markVesselClean(next, vessel.id, at) : next), current),
      )
    }
    setFinishingStepsOf(null)
    showNotice(strings.workOrders.steps.doneToo(parent.code, steps.length, cleaned.map((vessel) => vessel.name)))
  }
  /** Keeps a Filtration step's details in its order's plan (#15), as they're typed. */
  const saveParentFiltration = (parentId: string, fields: Record<string, FieldValue>) =>
    setWorkOrders((current) =>
      current.map((item) => (item.id === parentId && item.operation ? { ...item, operation: filteringPlan(item.operation, fields) } : item)),
    )
  /** Keeps what's filled in on an order (#15), as it's typed. */
  const saveFields = (orderId: string, fields: Record<string, FieldValue>) =>
    setWorkOrders((current) => current.map((item) => (item.id === orderId ? { ...item, fields } : item)))
  /** What an order still needs filled in or ticked before it can be done (#15), as a sentence, if anything. */
  const stillToDo = (order: WorkOrder) => {
    const missing = stillToDoOf(order, settings, vessels)
    return missing.length > 0 ? strings.workOrders.fields.missing(missing.join(', ')) : null
  }
  /** Keeps what's typed into a round's table on the order, as it's typed. */
  const saveRound = (orderId: string, round: WorkOrderRound) =>
    setWorkOrders((current) => current.map((item) => (item.id === orderId ? { ...item, round } : item)))
  /** Records a round's rows as at one time, then marks the order done. */
  const bookRound = (order: WorkOrder, booking: { at: string; lotId?: string }) =>
    finalizeOrder(order, () => {
      try {
        if (order.round?.kind === 'analysis') {
          const result = bookReadingRound({
            round: order.round,
            batches,
            definitions: analysisDefinitions,
            plans: fermentationPlans,
            vessels,
            products: treatmentProducts,
            lots: inventoryLots,
            workOrders,
            observedAt: booking.at,
            actor: currentActor(),
            densityWords: densityScale(wineryDensityUnit(analysisDefinitions)).words,
          })
          setBatches(result.batches)
          setFermentationPlans(result.plans)
          if (result.createdOrders.length > 0) setWorkOrders((current) => [...result.createdOrders, ...current])
        } else if (order.round?.kind === 'treatment') {
          const result = bookTreatmentRound({
            round: order.round,
            batches,
            lots: inventoryLots,
            products: treatmentProducts,
            applications: treatmentApplications,
            movements: inventoryMovements,
            lotId: booking.lotId ?? '',
            appliedAt: booking.at,
            comment: order.code,
          })
          setBatches(result.batches)
          setInventoryLots(result.lots)
          setTreatmentApplications(result.applications)
          setInventoryMovements(result.movements)
        }
        setWorkOrders((current) =>
          current.map((item) => (item.id === order.id && item.round ? { ...item, round: { ...item.round, bookedAt: booking.at } } : item)),
        )
        return null
      } catch (error) {
        return error instanceof Error ? error.message : String(error)
      }
    })
  /** Keeps another lot chosen for an addition, or one left out or put back, on its order (Emma 2026-12-28). */
  const saveAdditions = (orderId: string, additions: AdditionLine[]) =>
    setWorkOrders((current) => current.map((item) => (item.id === orderId ? { ...item, additions } : item)))
  const changeAddition = (orderId: string, line: AdditionLine) =>
    setWorkOrders((current) =>
      current.map((item) =>
        item.id === orderId ? { ...item, additions: item.additions?.map((other) => (other.id === line.id ? line : other)) } : item,
      ),
    )
  /** Adds one of an order's additions to its wine now, ticked done with who and when. */
  const bookAdditionLine = (order: WorkOrder, lineId: string) => {
    const line = order.additions?.find((item) => item.id === lineId)
    if (!line) return null
    try {
      // oxlint-disable-next-line react/purity -- runs when an addition is ticked, not while rendering
      const at = new Date().toISOString()
      const result = bookAddition({
        line,
        at,
        code: order.code,
        batches,
        lots: inventoryLots,
        products: treatmentProducts,
        applications: treatmentApplications,
        movements: inventoryMovements,
      })
      setBatches(result.batches)
      setInventoryLots(result.lots)
      setTreatmentApplications(result.applications)
      setInventoryMovements(result.movements)
      changeAddition(order.id, result.line)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }
  /** Takes back an addition unticked: off the wine's record, its amount back to its lot. */
  const takeBackAdditionLine = (order: WorkOrder, lineId: string) => {
    const line = order.additions?.find((item) => item.id === lineId)
    if (!line) return null
    try {
      // oxlint-disable-next-line react/purity -- runs when an addition is unticked, not while rendering
      const at = new Date().toISOString()
      const result = takeBackAddition({ line, at, code: order.code, batches, lots: inventoryLots, applications: treatmentApplications, movements: inventoryMovements })
      setBatches(result.batches)
      setInventoryLots(result.lots)
      setTreatmentApplications(result.applications)
      setInventoryMovements(result.movements)
      changeAddition(order.id, result.line)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }

  const changeView = (view: ViewId) => screens.show({ view })
  /**
   * Shows a Settings section. Choosing between sections on a computer passes
   * `replace`, so Back leaves Settings; otherwise it adds a step, so a phone's
   * Back returns to the list of sections.
   */
  const openSettings = (section: SettingsSection, { replace = false } = {}) => {
    setSettingsSection(section)
    screens.show({ view: 'settings', item: section }, { replace })
  }
  const switchWinery = mode === 'cloud' ? onSwitchWinery : onSignIn
  const badgeAction = mode === 'cloud' ? strings.account.switchWinery : strings.welcome.team.title
  // Owners of a shared winery see its first steps on the home screen until done or dismissed.
  const steps = setupSteps(state, { memberCount: account?.members.length ?? 1, settingsSeen, shared: mode === 'cloud' })
  const setupLeft = steps.filter((step) => !step.done).length
  const setupOffered = mode === 'cloud' && can.manage && setupLeft > 0
  const showSetup = setupOffered && !setupDismissed

  /** Records tanks as cleaned now: from the map, the Tanks list, or a new batch's dialog; barrels in storage as drained and rinsed. */
  const handleMarkClean = (vesselIds: string[]): string | null => {
    try {
      // oxlint-disable-next-line react/purity -- runs when a tank is marked cleaned, not while rendering
      const at = new Date().toISOString()
      const marked = vesselIds.flatMap((id) => vessels.filter((item) => item.id === id))
      setVessels(vesselIds.reduce((next, vesselId) => markVesselClean(next, vesselId, at), vessels))
      const names = marked.map((item) => item.name)
      showNotice(marked.every((item) => item.cleanliness === 'stored') ? strings.barrels.rinsing.done(names) : strings.tanks.cleaning.done(names))
      return null
    } catch (error) {
      return error instanceof Error ? error.message : strings.tanks.cleaning.failed
    }
  }
  /** A tank's cleaning ordered (Emma 2026-12-29): its open Cleaning order, or a new one with it ticked. */
  const orderCleaning = (vesselId: string) => {
    const open = openCleaningOrder(vesselId, workOrders)
    if (open) setOpenOrderId(open.id)
    else setCleanTankIds([vesselId])
  }

  const handleStartBatch = (
    values: Parameters<typeof startBatch>[2],
  ): string | null => {
    try {
      const result = startBatch(
        vessels,
        batches,
        values,
        analysisDefinitions,
      )
      setVessels(result.vessels)
      setBatches(result.batches)
      setStarting(null)
      openBatch(result.batchId)
      showNotice(strings.batches.start.done)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to start batch.'
    }
  }

  const handleReadings = (
    readings: Array<{ metricId: MetricId; value: number }>,
    observedAt: string,
    comment?: string,
  ): string | null => {
    if (!observationBatch) {
      return 'No batch selected.'
    }

    try {
      const entries = readings.map(({ metricId, value }) => ({
        definition: analysisDefinitions.find((item) => item.id === metricId),
        value,
      }))
      if (entries.some((entry) => !entry.definition)) return 'That measurement definition no longer exists.'
      let nextBatches = recordReadings(
        batches,
        observationBatch.id,
        entries.map(({ definition, value }) => ({ definition: definition!, value })),
        observedAt,
        comment,
      )
      let message = strings.readings.recorded(readings.length)
      const plan = fermentationPlans.find(
        (item) =>
          item.batchId === observationBatch.id && item.status === 'active',
      )
      const density = readings.find((reading) => reading.metricId === 'density')
      if (plan && density) {
        const recorded = nextBatches.find(
          (batch) => batch.id === observationBatch.id,
        )!
        const result = advanceFermentationPlan({
          plan,
          batch: recorded,
          vessel: vessels.find((vessel) => vessel.id === recorded.vesselId),
          reading: { value: density.value, observedAt },
          products: treatmentProducts,
          lots: inventoryLots,
          workOrders,
          actor: currentActor(),
          densityWords: densityScale(wineryDensityUnit(analysisDefinitions)).words,
        })
        nextBatches = nextBatches.map((batch) =>
          batch.id === recorded.id ? result.batch : batch,
        )
        if (result.plan !== plan) {
          setFermentationPlans((current) =>
            current.map((item) => (item.id === plan.id ? result.plan : item)),
          )
        }
        if (result.createdOrders.length > 0) {
          setWorkOrders((current) => [...result.createdOrders, ...current])
        }
        const state = planProgress(
          result.plan,
          result.batch.observations,
          // oxlint-disable-next-line react/purity -- runs when a reading is saved, not while rendering
          Date.now(),
        ).state
        if (result.plan.status === 'completed') {
          message = strings.plans.complete
        } else if (result.createdOrders.length > 0) {
          message = `Plan stage reached: ${result.createdOrders.length} work order${
            result.createdOrders.length === 1 ? '' : 's'
          } created.`
        } else if (state === 'behind') {
          message = strings.readings.behind
        }
      }
      setBatches(nextBatches)
      setObservationBatchId(null)
      showNotice(message)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to record reading.'
    }
  }

  const handleApplyPlan = (input: {
    templateId: string
    startedAt: string
    startDensity: number
    assignee: string
    assigneeUserId?: string
  }): string | null => {
    if (!applyPlanBatch) return 'The selected batch no longer exists.'
    const template = planTemplates.find((item) => item.id === input.templateId)
    if (!template) return 'Choose a plan template.'
    try {
      const result = applyFermentationPlan({
        template,
        batch: applyPlanBatch,
        vessel: vessels.find((vessel) => vessel.id === applyPlanBatch.vesselId),
        plans: fermentationPlans,
        products: treatmentProducts,
        lots: inventoryLots,
        workOrders,
        startedAt: input.startedAt,
        startDensity: input.startDensity,
        assignee: input.assignee,
        assigneeUserId: input.assigneeUserId,
        actor: currentActor(),
        densityWords: densityScale(wineryDensityUnit(analysisDefinitions)).words,
      })
      setFermentationPlans((current) => [result.plan, ...current])
      setBatches((current) =>
        current.map((batch) =>
          batch.id === result.batch.id ? result.batch : batch,
        ),
      )
      if (result.createdOrders.length > 0) {
        setWorkOrders((current) => [...result.createdOrders, ...current])
      }
      setApplyPlanBatchId(null)
      showNotice(
        `${template.name} applied · ${result.createdOrders.length} work order${
          result.createdOrders.length === 1 ? '' : 's'
        } created.`,
      )
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to apply plan.'
    }
  }

  const handleStopPlan = (planId: string) => {
    const plan = fermentationPlans.find((item) => item.id === planId)
    const batch = batches.find((item) => item.id === plan?.batchId)
    if (!plan || !batch) return
    if (
      !window.confirm(
        `Stop ${plan.name} for ${batch.number}? Work orders it created stay open.`,
      )
    ) {
      return
    }
    const result = cancelFermentationPlan(
      plan,
      batch,
      new Date().toISOString(),
      currentActor(),
    )
    setFermentationPlans((current) =>
      current.map((item) => (item.id === plan.id ? result.plan : item)),
    )
    setBatches((current) =>
      current.map((item) => (item.id === batch.id ? result.batch : item)),
    )
    showNotice('Fermentation plan stopped.')
  }

  const handleSaveTemplate = (
    template: FermentationPlanTemplate,
  ): string | null => {
    if (
      planTemplates.some(
        (item) =>
          item.id !== template.id &&
          item.name.toLocaleLowerCase() === template.name.toLocaleLowerCase(),
      )
    ) {
      return 'A plan template with that name already exists.'
    }
    setPlanTemplates((current) =>
      current.some((item) => item.id === template.id)
        ? current.map((item) => (item.id === template.id ? template : item))
        : [...current, template],
    )
    setTemplateEditor(null)
    showNotice(`${template.name} saved. Running plans keep their own copy.`)
    return null
  }

  const openNotification = (notification: AppNotification) => {
    setReadNotificationIds((current) => [
      ...current.filter(
        (id) =>
          id !== notification.id &&
          notifications.some((item) => item.id === id),
      ),
      notification.id,
    ])
    const target = notification.target
    if (target.type === 'batch') {
      openBatch(target.batchId)
    } else if (target.type === 'lot') {
      changeView('treatments')
      setSelectedLotId(target.lotId)
    } else if (target.type === 'tanks') {
      changeView('vessels')
    } else if (target.orderId) {
      openWorkOrder(target.orderId)
    } else {
      changeView('work-orders')
    }
  }

  const handleRack = (input: RackBatchInput): string | null => {
    try {
      const result = rackBatch(vessels, batches, input)
      setVessels(result.vessels)
      // A wine going into several tanks stops its plan, as does a part the rack empties.
      setBatches(settlePlans(result.batches, input.occurredAt))
      setBatchDialog(null)
      showNotice(
        result.parts.length > 0
          ? strings.rack.intoParts(result.parts.map((part) => part.number).join(', '))
          : strings.rack.done,
      )
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to rack batch.'
    }
  }

  // Plans end with their batch: a finished or fully used batch stops its plan.
  const settlePlans = (nextBatches: Batch[], occurredAt: string) => {
    const result = closePlansForInactiveBatches(
      fermentationPlans,
      nextBatches,
      occurredAt,
      currentActor(),
    )
    if (result.changed) setFermentationPlans(result.plans)
    return result.batches
  }

  const handleSplit = (input: SplitBatchInput): string | null => {
    try {
      const result = splitBatch(vessels, batches, lineage, input)
      setVessels(result.vessels)
      setBatches(settlePlans(result.batches, input.occurredAt))
      setLineage(result.lineage)
      setBatchDialog(null)
      showNotice(
        `${result.childBatchIds.length} child batches created with lineage.`,
      )
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to split batch.'
    }
  }

  const handleBlend = (input: BlendBatchesInput): string | null => {
    try {
      const result = blendBatches(vessels, batches, lineage, input)
      setVessels(result.vessels)
      setBatches(settlePlans(result.batches, input.occurredAt))
      setLineage(result.lineage)
      openBatch(result.targetBatchId)
      setBatchDialog(null)
      showNotice(strings.blend.done)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to blend batches.'
    }
  }

  const w = strings.batches.waiting
  /** Puts a batch not in a tank into an empty one. */
  const putInEmpty = (input: RackBatchInput): string | null => {
    try {
      const result = rackBatch(vessels, batches, input)
      setVessels(result.vessels)
      setBatches(result.batches)
      setPuttingIn(null)
      const batch = batches.find((item) => item.id === input.batchId)
      const tank = vessels.find((item) => item.id === input.destinationVesselId)
      showNotice(w.done.moved(batch?.number ?? '', tank?.name ?? ''))
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to put the batch in the tank.'
    }
  }
  /** Combines a batch not in a tank with a tank's batch. Its own screen moves to the batch it went into. */
  const putInFull = (input: BlendBatchesInput): string | null => {
    try {
      const result = blendBatches(vessels, batches, lineage, input)
      setVessels(result.vessels)
      setBatches(settlePlans(result.batches, input.occurredAt))
      setLineage(result.lineage)
      setPuttingIn(null)
      const source = batches.find((item) => item.id === input.contributions[0]?.batchId)
      const target = result.batches.find((item) => item.id === result.targetBatchId)
      const tank = vessels.find((item) => item.id === input.targetVesselId)
      if (selectedBatchId && selectedBatchId === source?.id) openBatch(result.targetBatchId)
      showNotice(
        input.combineAsNew
          ? w.done.made(target?.number ?? '', tank?.name ?? '')
          : w.done.added(source?.number ?? '', target?.number ?? ''),
      )
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to put the batch in the tank.'
    }
  }

  const handleVolumeChange = (input: VolumeChangeInput): string | null => {
    try {
      setBatches(changeBatchVolume(vessels, batches, input))
      setBatchDialog(null)
      showNotice(strings.batches.volumeUpdated)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to change volume.'
    }
  }

  const handleFinishBatch = (
    batchId: string,
    occurredAt: string,
    comment: string,
    packaging: { outputs: PackagedOutput[]; lot: string },
  ): string | null => {
    try {
      const batch = batches.find((item) => item.id === batchId)
      const result = finishBatch(vessels, batches, batchId, occurredAt, comment, packaging)
      setVessels(result.vessels)
      setBatches(settlePlans(result.batches, occurredAt))
      setBatchDialog(null)
      const tank = vessels.find((vessel) => vessel.id === batch?.vesselId)
      showNotice(strings.batches.finish.done(batch?.number ?? '', tank?.name))
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to finish batch.'
    }
  }

  const handleTreatment = (
    input: TreatmentApplicationInput,
  ): string | null => {
    if (inventoryLots.find((lot) => lot.id === input.lotId)?.closedAt) return strings.stock.lotClosed
    try {
      const result = applyTreatment(
        batches,
        inventoryLots,
        treatmentProducts,
        treatmentApplications,
        inventoryMovements,
        input,
      )
      setBatches(result.batches)
      setInventoryLots(result.lots)
      setTreatmentApplications(result.applications)
      setInventoryMovements(result.movements)
      setBatchDialog(null)
      showNotice(strings.treatments.applied)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to apply treatment.'
    }
  }

  const handleUpdateBatchDetails = (
    batchId: string,
    designation: string,
    qualityGrade: string,
    links: WebLink[],
    fields: Record<string, FieldValue>,
  ): string | null => {
    if (!designation.trim()) return 'Enter a designation.'
    let cleaned: WebLink[]
    try {
      cleaned = cleanLinks(links)
    } catch (error) {
      return error instanceof Error ? error.message : 'The links could not be saved.'
    }
    setBatches((current) =>
      current.map((batch) =>
        batch.id === batchId
          ? {
              ...batch,
              designation: designation.trim(),
              qualityGrade,
              links: cleaned.length > 0 ? cleaned : undefined,
              fields: Object.keys(fields).length > 0 ? fields : undefined,
              updatedAt: new Date().toISOString(),
              events: [
                {
                  id: crypto.randomUUID(),
                  kind: 'operation' as const,
                  title: 'Batch details updated',
                  detail: `${[designation.trim(), qualityGrade].filter(Boolean).join(' · ')}.`,
                  occurredAt: new Date().toISOString(),
                  actor: currentActor(),
                },
                ...batch.events,
              ],
            }
          : batch,
      ),
    )
    setBatchDialog(null)
    showNotice('Batch details updated.')
    return null
  }

  const handleCreateWorkOrders = (drafts: WorkOrderDraft[]): string | null => {
    if (drafts.length === 0) return 'Nothing to create.'
    if (drafts.some((draft) => !draft.name.trim())) return 'Enter a work-order name.'
    const created: WorkOrder[] = []
    for (const { steps: choices, ...draft } of drafts) {
      const order: WorkOrder = {
        ...draft,
        id: crypto.randomUUID(),
        code: nextWorkOrderCode([...workOrders, ...created]),
        name: draft.name.trim(),
        target: draft.target.trim(),
        status: 'open',
        createdBy: currentActor(),
      }
      // Its steps (#15), brought by its template or added as it was made, those it may have; each order made gets its own.
      const steps: WorkOrder[] = []
      for (const choice of choices ?? []) {
        if (!choice.name.trim() || !stepTypes(order, steps).includes(choice.type)) continue
        steps.push(newStep(order, choice, [...workOrders, ...created, order, ...steps]))
      }
      const filters = steps.some((step) => step.type === 'Filtration') && order.operation
      created.push(filters ? { ...order, operation: filteringPlan(order.operation!) } : order, ...steps)
    }
    setWorkOrders((current) => [...created, ...current])
    setNewWorkOrderBatchId(undefined)
    setOrderTankIds(null)
    setOrderBatchIds(null)
    setOrderForChecks(false)
    setCleanTankIds(null)
    setBatchDialog(null)
    setPlannedOrder(null)
    const made = created.filter((order) => !order.parentId)
    const steps = created.length - made.length
    showNotice(
      made.length === 1
        ? steps > 0
          ? strings.workOrders.steps.createdWith(made[0].code, steps)
          : `${made[0].code} created.`
        : `${made.length} work orders created, ${made[0].code} to ${made.at(-1)!.code}.`,
    )
    return null
  }

  /**
   * Adds a step under an order (#15), from a template or of a type, starting with the order's
   * person, date, and wine. A Filtration step ticks Filtered in the order's plan.
   */
  const handleAddStep = (parent: WorkOrder, choice: StepChoice): string | null => {
    const s = strings.workOrders.steps
    if (!choice.name.trim()) return 'Enter a work-order name.'
    if (!takesSteps(parent) || !stepTypes(parent, workOrders).includes(choice.type)) return s.cantAdd
    const step = newStep(parent, choice, workOrders)
    setWorkOrders((current) => [
      step,
      ...current.map((item) =>
        item.id === parent.id && choice.type === 'Filtration' && item.operation ? { ...item, operation: filteringPlan(item.operation) } : item,
      ),
    ])
    showNotice(s.added(step.code, parent.code))
    return null
  }

  /**
   * A step under an order (#15), as its window set it (Emma 2026-12-30, 6A); otherwise with its template's fields and
   * the order's person, date, and wine, a cleaning step cleaning the tank the order's wine is in. An analysis of a
   * wine has its readings typed into it (4A).
   */
  const newStep = (parent: WorkOrder, choice: StepChoice, existing: WorkOrder[]): WorkOrder => {
    const template = choice.templateId ? state.workOrderTemplates.find((item) => item.id === choice.templateId) : undefined
    // A cleaning step cleans the tank the order's wine is in now, such as the one a rack empties.
    const wine = batches.find((item) => item.id === parent.batchId)
    const tank = !choice.targets && choice.type === 'Cleaning' && wine?.vesselId ? vessels.find((item) => item.id === wine.vesselId) : undefined
    const chosen = choice.targets ? targetsOf(choice.targets, vessels, batches)[0] : undefined
    const target = choice.targets
      ? { target: chosen ? targetText(chosen) : '', batchId: chosen?.wine?.id, vesselId: chosen?.vessel?.id }
      : { target: tank?.name ?? parent.target, batchId: tank ? undefined : parent.batchId, vesselId: tank?.id ?? parent.vesselId }
    const readingSetId = 'readingSetId' in choice ? choice.readingSetId : template?.readingSetId
    const set = choice.type === 'Analysis' && target.batchId ? wineryForms(settings, 'reading').find((item) => item.id === readingSetId) : undefined
    const metricIds = set ? setMeasurements(set, analysisDefinitions).map((item) => item.id) : []
    const assignee = choice.assignee ?? parent.assignee
    return {
      id: crypto.randomUUID(),
      code: nextWorkOrderCode(existing),
      type: choice.type,
      name: choice.name.trim(),
      ...target,
      ...(metricIds.length > 0 && target.batchId ? { batchId: undefined, round: { kind: 'analysis', batchIds: [target.batchId], metricIds } } : {}),
      assignee,
      assigneeUserId: choice.assignee !== undefined ? choice.assigneeUserId : parent.assigneeUserId,
      assigneeInitials: initialsFor(assignee),
      scheduledAt: choice.scheduledAt ?? parent.scheduledAt,
      status: 'open',
      createdBy: currentActor(),
      estimatedMinutes: 'estimatedMinutes' in choice ? choice.estimatedMinutes : template?.estimatedMinutes,
      comment: ('comment' in choice ? choice.comment : template?.description) || undefined,
      items: template?.items?.length ? template.items : undefined,
      readingSetId,
      parentId: parent.id,
    }
  }

  const handleWorkOrderAction = (
    orderId: string,
    action: WorkOrderAction,
    comment?: string,
  ): string | null => {
    const order = workOrders.find((item) => item.id === orderId)
    if (!order) return 'That work order no longer exists.'
    try {
      // oxlint-disable-next-line react/purity -- runs when an order changes status, not while rendering
      const at = new Date().toISOString()
      const unfinished = action === 'done' ? stillToDo(order) : null
      if (unfinished) return unfinished
      const s = strings.workOrders.steps
      const parent = order.parentId ? workOrders.find((item) => item.id === order.parentId) : undefined
      // A Filtration step is done with its order's move, not on its own.
      if (ridesOnParent(order) && parent && (action === 'done' || action === 'reopen')) return s.notOnItsOwn(parent.code)
      // Checked here so a refusal can be shown; applied to the latest copy, so a change
      // saved in the same click (such as time worked) isn't lost.
      changeWorkOrderStatus(order, action, { at, comment })
      // Cancelling an order cancels its unfinished steps with it.
      const cancelling =
        action === 'cancel' ? stepsOf(order.id, workOrders).filter((step) => step.status !== 'done' && step.status !== 'cancelled') : []
      // A Filtration step cancelled unticks Filtered in its order's plan; brought back, it ticks it again.
      const refilter =
        ridesOnParent(order) && parent?.operation && takesSteps(parent) && (action === 'cancel' || action === 'reactivate')
          ? parent.id
          : null
      setWorkOrders((current) => {
        let next = current.map((item) => (item.id === orderId ? changeWorkOrderStatus(item, action, { at, comment }) : item))
        if (cancelling.length > 0) next = cancelSteps(orderId, next, { at, comment: s.cancelledWith(order.code) })
        if (refilter) {
          next = next.map((item) =>
            item.id === refilter && item.operation
              ? { ...item, operation: action === 'cancel' ? unfilteredPlan(item.operation) : filteringPlan(item.operation) }
              : item,
          )
        }
        return next
      })
      let message =
        cancelling.length > 0 ? s.cancelled(order.code, cancelling.length) : `${order.code}: ${workOrderActionLabel(action).toLocaleLowerCase()}.`
      // Finishing a cleaning order records the cleaning, as finishing it in the cellar would.
      const vessel = order.vesselId ? vessels.find((item) => item.id === order.vesselId) : undefined
      // Over several tanks (#15), each tank ticked that's empty is recorded as cleaned.
      if (action === 'done' && order.type === 'Cleaning' && order.round?.kind === 'tanks') {
        const { vesselIds, skipped } = order.round
        const ticked = vessels.filter((item) => vesselIds.includes(item.id) && !skipped?.includes(item.id))
        const cleaned = ticked.filter((item) => !item.batchId && item.cleanliness !== 'clean')
        if (cleaned.length > 0) {
          setVessels((current) =>
            cleaned.reduce((next, item) => (next.some((tank) => tank.id === item.id && !tank.batchId) ? markVesselClean(next, item.id, at) : next), current),
          )
        }
        message = strings.workOrders.round.cleaned(
          order.code,
          cleaned.map((item) => item.name),
          ticked.filter((item) => item.batchId).map((item) => item.name),
        )
      }
      if (action === 'done' && order.type === 'Cleaning' && vessel) {
        if (vessel.batchId) {
          message = `${order.code} done. ${vessel.name} holds a batch, so it wasn't marked as cleaned.`
        } else if (vessel.cleanliness !== 'clean') {
          setVessels((current) => markVesselClean(current, vessel.id, at))
          // A barrel in storage was drained and rinsed (5A).
          message =
            vessel.cleanliness === 'stored'
              ? strings.barrels.rinsing.orderDone(order.code, vessel.name)
              : `${order.code} done, and ${vessel.name} is recorded as cleaned.`
        }
      }
      if (action === 'done') afterDone(order, message)
      else showNotice(message)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'The work order could not be updated.'
    }
  }

  const handleWorkOrderEdit = (orderId: string, changes: WorkOrderEdit): string | null => {
    const order = workOrders.find((item) => item.id === orderId)
    if (!order) return 'That work order no longer exists.'
    try {
      const cleaned = changes.links ? { ...changes, links: cleanLinks(changes.links) } : changes
      const at = new Date().toISOString()
      if (editWorkOrder(order, cleaned, at) === order) return null
      setWorkOrders((current) => current.map((item) => (item.id === orderId ? editWorkOrder(item, cleaned, at) : item)))
      showNotice(`${order.code} updated.`)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'The work order could not be saved.'
    }
  }

  const toggleWorkOrder = (orderId: string) => {
    const order = workOrders.find((item) => item.id === orderId)
    if (!order) return
    // An order with something still to fill in opens, to fill it in, as do a round to save and a Filtration step, done with its order.
    if (order.status !== 'done' && (stillToDo(order) || awaitsBooking(order) || ridesOnParent(order))) return setOpenOrderId(order.id)
    if (order.status !== 'done' && finalizesOperation(order)) return startFinalizing(order)
    const error = handleWorkOrderAction(orderId, order.status === 'done' ? 'reopen' : 'done')
    if (error) showNotice(error)
  }

  const openWorkOrder = (orderId: string) => {
    screens.show({ view: 'work-orders' })
    setOpenOrderId(orderId)
  }

  const handleExportCurrentView = () => {
    const e = strings.exports
    const at = (iso?: string) => (iso ? new Date(iso) : undefined)
    if (selectedBatch) {
      downloadWorkbook(
        `${selectedBatch.number}-activity.xlsx`,
        e.sheets.activity,
        selectedBatch.events.map((event) => ({
          Date: at(event.occurredAt),
          Type: event.kind,
          Event: event.title,
          Detail: event.detail,
          Actor: event.actor,
        })),
      )
      showNotice(e.batchActivity)
      return
    }
    if (activeView === 'batches') {
      downloadWorkbook(
        'winerywatcher-batches.xlsx',
        e.sheets.batches,
        batches.map((batch) => ({
          Batch: batch.number,
          Status: batch.status,
          Category: batch.category,
          Variety: batch.variety,
          Designation: batch.designation,
          // A wine in several tanks holds none itself; its parts' rows have it, so a sum counts it once.
          'Volume (L)': batch.inParts ? '' : batch.currentVolumeL,
          Tank: batch.inParts
            ? strings.parts.inTanks(partsOf(batch, batches).filter((part) => part.status === 'active').length)
            : (vessels.find((vessel) => vessel.id === batch.vesselId)?.name ?? ''),
          Started: at(batch.startedAt),
        })),
      )
    } else if (activeView === 'treatments') {
      downloadWorkbook(
        'winerywatcher-treatment-lots.xlsx',
        e.sheets.lots,
        inventoryLots.map((lot) => ({
          Product: lot.product,
          Producer: lot.producer,
          Lot: lot.lotNumber,
          'Current quantity': lot.currentQuantity,
          Unit: lot.unit,
          Received: at(lot.receivedAt),
          Expires: at(lot.expiresAt),
        })),
      )
    } else if (activeView === 'work-orders') {
      downloadWorkbook(
        'winerywatcher-work-orders.xlsx',
        e.sheets.workOrders,
        workOrders.map((order) => ({
          Code: order.code,
          Type: order.type,
          Name: order.name,
          Target: order.target,
          Assignee: order.assignee,
          Scheduled: at(order.scheduledAt),
          Status: workOrderStatusLabel(workOrderStatus(order, now)),
          'Estimated minutes': order.estimatedMinutes ?? '',
          'Minutes worked': order.workedMinutes ?? '',
          Instructions: order.comment ?? '',
        })),
      )
    } else {
      const sections = tankSections(state)
      downloadWorkbook(
        'winerywatcher-tanks.xlsx',
        e.sheets.tanks,
        tanks.map((vessel) => {
          const batch = batches.find((item) => item.id === vessel.batchId)
          return {
            Tank: vesselLabel(vessel),
            Cellar: cellars.find((cellar) => cellar.id === vessel.cellarId)?.name ?? '',
            Section: sections.get(vessel.id)?.name ?? '',
            'Capacity (L)': vessel.capacityL,
            Sanitation: vessel.cleanliness,
            Batch: batch?.number ?? '',
            'Volume (L)': batch?.currentVolumeL ?? 0,
          }
        }),
      )
    }
    showNotice(e.register)
  }

  const resetDemoData = () => {
    if (!window.confirm(strings.settings.data.resetConfirm)) return
    data.replaceAll(sampleWineryState())
    setReadNotificationIds([])
    setChosenCellarId(sampleWineryState().cellars[0].id)
    showNotice(strings.settings.data.resetDone)
  }

  // On a phone, one Settings section at a time has the screen, with Back to the list.
  const settingsGroup =
    phone && activeView === 'settings'
      ? settingsGroups(mode === 'cloud', Boolean(settingsPanels?.activity)).find((group) =>
          group.sections.some((id) => id === screen.item),
        )
      : undefined
  const openSection = settingsGroup?.sections.find((id) => id === screen.item)
  const header = selectedBatch
    ? {
        eyebrow: `${selectedVessel?.name ?? 'BATCH'} · ${selectedBatch.status.toUpperCase()}`,
        title: selectedBatch.number,
        copy: `${selectedBatch.variety} · ${selectedBatch.designation}`,
      }
    : settingsGroup && openSection
      ? {
          eyebrow: wineryName.toUpperCase(),
          title: strings.settings.page.sections[openSection],
          copy: strings.settings.page.place(strings.settings.page.groups[settingsGroup.id]),
        }
      : {
          ...headings[activeView],
          eyebrow: wineryName.toUpperCase(),
          copy: activeView === 'cellar' ? (cellars.find((cellar) => cellar.id === selectedCellarId)?.name ?? 'Cellar') : undefined,
        }

  /** Starts a batch action from the + menu on a chosen batch; racking a batch that isn't in a tank puts it in one. */
  const runForBatch = (action: CreateAction, batch: Batch) => {
    if (action === 'reading') setObservationBatchId(batch.id)
    else if (action === 'put-in' || (action === 'rack' && !batch.vesselId)) setPuttingIn({ batchId: batch.id })
    else if (action === 'treatment' || action === 'rack' || action === 'split' || action === 'blend' || action === 'volume' || action === 'finish' || action === 'work-order')
      setBatchDialog({ type: action, batchId: batch.id })
  }
  /** Starts something from the + menu: on the open batch, or after asking which batch. */
  const runCreate = (action: CreateAction) => {
    if (action === 'start') setChoosingTank(true)
    else if (action === 'receive-stock') setReceiveLotOpen(true)
    else if (action === 'tank') setVesselEditor({ mode: 'create', cellarId: selectedCellarId })
    else if (action === 'work-order' && !selectedBatch) setNewWorkOrderBatchId(null)
    else if (selectedBatch) runForBatch(action, selectedBatch)
    else setChoosingBatchFor(action)
  }
  const { suggested, forBatch, fresh } = createActions({
    view: activeView,
    batch: selectedBatch && { active: isWorkable(selectedBatch), inTank: Boolean(selectedBatch.vesselId) },
    canManage: can.manage,
    cellarHasTanks: tanks.some((vessel) => vessel.cellarId === selectedCellarId),
  })
  const c = strings.create
  const createItems: MenuItem[] = [
    ...(suggested ? [{ label: c.actions[suggested], note: c.suggested, onSelect: () => runCreate(suggested), suggested: true }] : []),
    ...forBatch.map((action) => ({
      group: selectedBatch ? c.forThisBatch(selectedBatch.number) : c.forBatch,
      label: c.actions[action],
      onSelect: () => runCreate(action),
    })),
    ...fresh.map((action) => ({ group: c.fresh, label: c.actions[action], onSelect: () => runCreate(action) })),
  ]

  return (
    <WineryContext.Provider value={{ can, data, mode, notify: showNotice, user: currentUser }}>
    <div className="app-shell">
      <aside className="sidebar">
        <button
          aria-label="Open cellar overview"
          className="brand"
          onClick={() => changeView('cellar')}
          title="WineryWatcher"
          type="button"
        >
          <BrandMark />
          <span className="brand-name">
            Winery<span>Watcher</span>
          </span>
        </button>

        <nav aria-label="Primary navigation" className="main-nav">
          {navItems.map((item) => (
            <button
              className={
                !selectedBatch && activeView === item.id ? 'active' : undefined
              }
              key={item.id}
              onClick={() => changeView(item.id)}
              title={item.label}
              type="button"
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.id === 'work-orders' && (
                <strong>
                  {workOrders.filter((order) => order.status !== 'done').length}
                </strong>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            className={activeView === 'settings' ? 'active' : undefined}
            onClick={() => changeView('settings')}
            title={strings.settings.page.title}
            type="button"
          >
            <Icon name="settings" />
            <span>{strings.settings.page.title}</span>
          </button>
          {/* The open winery; in a shared winery it switches to another, in the demo to a team winery. */}
          <button
            aria-label={strings.account.wineryBadge(wineryName, winerySubtitle, badgeAction)}
            className="winery-card"
            disabled={!switchWinery}
            onClick={switchWinery}
            title={strings.account.wineryBadge(wineryName, winerySubtitle, badgeAction)}
            type="button"
          >
            <div className="winery-avatar">{initialsFor(wineryName)}</div>
            <div>
              <strong>{wineryName}</strong>
              <span>{winerySubtitle}</span>
            </div>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className={selectedBatch || openSection ? 'topbar with-back' : 'topbar'}>
          <div className="mobile-brand">
            <BrandMark />
            <strong>WineryWatcher</strong>
          </div>
          <div className="header-title">
            {(selectedBatch || openSection) && (
              <button
                aria-label="Back"
                className="back-button"
                onClick={() => screens.back(selectedBatch ? { view: 'batches' } : { view: 'settings' })}
                type="button"
              >
                <Icon name="arrow-left" size={18} />
                <span>Back</span>
              </button>
            )}
            <p>{header.eyebrow}</p>
            <h1>{header.title}</h1>
            {header.copy && <span>{header.copy}</span>}
          </div>
          <div className="context-tools" aria-label="Context tools">
            <button
              aria-label="Open work queue"
              onClick={() => changeView('work-orders')}
              title="Work queue"
              type="button"
            >
              <Icon name="clipboard" size={16} />
            </button>
            <button
              aria-label="Export current view"
              className="context-export"
              onClick={handleExportCurrentView}
              title="Export"
              type="button"
            >
              <Icon name="download" size={16} />
            </button>
            {can.edit && (
              <Menu
                items={createItems}
                label={strings.create.label}
                trigger={(props) => (
                  <button {...props} aria-label="Create a new record" className="context-create" title={strings.create.label} type="button">
                    <Icon name="plus" size={16} />
                    <Icon name="chevron-down" size={10} />
                  </button>
                )}
              />
            )}
          </div>
          <div className="header-actions">
            <button
              aria-label="Search"
              className="icon-button"
              onClick={() => setSearchOpen(true)}
              title="Search (Ctrl K)"
              type="button"
            >
              <Icon name="search" />
            </button>
            <NotificationBell
              notifications={notifications}
              onMarkAllRead={() =>
                setReadNotificationIds(notifications.map((item) => item.id))
              }
              onSelect={openNotification}
              readIds={readNotificationIds}
            />
            <div className="account-wrap">
              <button
                aria-expanded={accountMenuOpen}
                aria-label="Account"
                className="profile-button"
                onClick={() => setAccountMenuOpen((open) => !open)}
                title={currentUser.name}
                type="button"
              >
                {initialsFor(currentUser.name)}
              </button>
              {accountMenuOpen && (
                <AccountMenu
                  displayName={currentUser.name}
                  email={account?.email}
                  mode={mode}
                  onOpenSettings={() => openSettings('account')}
                  onClose={() => setAccountMenuOpen(false)}
                  onFeedback={onSendFeedback ? () => setFeedbackOpen(true) : undefined}
                  onOpenDemo={onOpenDemo}
                  onSignIn={onSignIn}
                  onSignOut={onSignOut}
                  onSwitchWinery={onSwitchWinery}
                  roleLabel={account ? strings.members.roles[account.role] : undefined}
                  wineryName={wineryName}
                />
              )}
            </div>
          </div>
        </header>

        {mode === 'demo' ? (
          <p className="demo-banner" role="note">
            <strong>{strings.demoBanner.label}</strong>
            <span>{strings.demoBanner.text}</span>
            {onSignIn && (
              <Button icon="team" onClick={onSignIn} size="small" variant="primary">
                {strings.welcome.team.title}
              </Button>
            )}
          </p>
        ) : (
          <p className="demo-banner" role="note">
            <strong>Beta</strong>
            {account?.role === 'viewer' && <span>{strings.sharedWinery.viewOnly}</span>}
            {syncStatus && (
              <span className={`sync-pill ${syncStatus}`} role="status">
                {syncLabels[syncStatus]}
              </span>
            )}
          </p>
        )}

        <div className="page-content">
          <WhatsNew />
          <KeptChangesDialog canEdit={can.edit} data={data} key={storagePrefix} storagePrefix={storagePrefix} />
          {selectedBatch ? (
            <BatchWorkspace
              analysisDefinitions={analysisDefinitions}
              can={can}
              batch={selectedBatch}
              batches={batches}
              lineage={lineage}
              lots={inventoryLots}
              now={now}
              onAddObservation={() => setObservationBatchId(selectedBatch.id)}
              onApplyPlan={() => setApplyPlanBatchId(selectedBatch.id)}
              onCompare={(batchIds) => setComparing({ batchIds })}
              onOpenAnalysis={(metricId) =>
                setAnalysisHistory({
                  batchId: selectedBatch.id,
                  metricId,
                })
              }
              onOpenBatch={openBatch}
              onOpenLot={setSelectedLotId}
              onOpenDialog={(type) =>
                setBatchDialog({ type, batchId: selectedBatch.id })
              }
              onOpenReport={() => setReportBatchId(selectedBatch.id)}
              onOpenWorkOrder={setOpenOrderId}
              onPutIn={() => setPuttingIn({ batchId: selectedBatch.id })}
              onStopPlan={handleStopPlan}
              plan={selectedPlan}
              products={treatmentProducts}
              treatmentApplications={appliedTreatments}
              vessel={selectedVessel}
              workOrders={workOrders}
            />
          ) : (
            <>
              {activeView === 'cellar' && showSetup && (
                <SetupChecklist
                  actions={{
                    addTanks: () => setAddingTanksTo(selectedCellarId),
                    openSetup: () => openSettings('wine'),
                    inviteTeam: () => openSettings('team'),
                    startBatch: () => setChoosingTank(true),
                    newWorkOrder: () => setNewWorkOrderBatchId(null),
                    receiveStock: () => setReceiveLotOpen(true),
                  }}
                  collapsed={setupCollapsed}
                  onCollapsedChange={setSetupCollapsed}
                  onDismiss={() => {
                    setSetupDismissed(true)
                    showNotice(strings.setup.dismissed(strings.settings.page.place(strings.settings.page.sections.preferences)))
                  }}
                  steps={steps}
                  wineryName={wineryName}
                />
              )}
              {activeView === 'cellar' && (
                <WaitingBatches
                  batches={batches}
                  onOpenBatch={openBatch}
                  onPutIn={can.edit ? (batchId) => setPuttingIn({ batchId }) : undefined}
                />
              )}
              {activeView === 'cellar' && (
                <CellarView
                  batches={batches}
                  cellars={cellars}
                  layoutPositions={cellarLayout}
                  can={can}
                  now={now}
                  onAddVessel={(cellarId) =>
                    setVesselEditor({ mode: 'create', cellarId })
                  }
                  onAddVessels={setAddingTanksTo}
                  onCheckDue={
                    can.edit
                      ? (batchIds) => {
                          setOrderForChecks(true)
                          setOrderBatchIds(batchIds)
                        }
                      : undefined
                  }
                  onCompare={(batchIds) => setComparing({ batchIds })}
                  onEditVessel={(vesselId) =>
                    setVesselEditor({ mode: 'edit', vesselId })
                  }
                  onLayoutChange={setCellarLayout}
                  onNewWorkOrders={can.edit ? setOrderTankIds : undefined}
                  onNotice={showNotice}
                  onOpenVessel={openVessel}
                  onSelectCellar={selectCellar}
                  plans={fermentationPlans}
                  selectedCellarId={selectedCellarId}
                  vessels={tanks}
                />
              )}
              {activeView === 'vessels' && (
                <div className="screen-stack">
                  <div className="segmented-control" role="group" aria-label="Tank view">
                    <button
                      aria-pressed={tanksMode === 'register'}
                      className={tanksMode === 'register' ? 'active' : undefined}
                      onClick={() => setTanksMode('register')}
                      type="button"
                    >
                      Tank register
                      <span>{tanks.length}</span>
                    </button>
                    <button
                      aria-pressed={tanksMode === 'stock'}
                      className={tanksMode === 'stock' ? 'active' : undefined}
                      onClick={() => setTanksMode('stock')}
                      type="button"
                    >
                      Stock report
                      <span>
                        {formatVolume(
                          batches
                            // The report is by tank, so a batch not in one isn't counted.
                            .filter((batch) => batch.status === 'active' && batch.vesselId)
                            .reduce((total, batch) => total + batch.currentVolumeL, 0),
                        )}
                      </span>
                    </button>
                  </div>
                  {tanksMode === 'register' ? (
                    <VesselsView
                      batches={batches}
                      can={can}
                      now={now}
                      onCare={can.edit ? (vesselIds, kind) => setCaring({ vesselIds, kind }) : undefined}
                      onCompare={(batchIds) => setComparing({ batchIds })}
                      onMarkClean={(vesselIds) => {
                        const error = handleMarkClean(vesselIds)
                        if (error) showNotice(error)
                      }}
                      onNewWorkOrders={can.edit ? setOrderTankIds : undefined}
                      onOrderCleaning={can.edit ? orderCleaning : undefined}
                      onAddVessel={() =>
                        setVesselEditor({
                          mode: 'create',
                          cellarId: selectedCellarId,
                        })
                      }
                      onEditVessel={(vesselId) =>
                        setVesselEditor({ mode: 'edit', vesselId })
                      }
                      onOpenBatch={openBatch}
                      onOpenVessel={openVessel}
                      onRestore={can.manage ? (vesselId) => setVesselEditor({ mode: 'edit', vesselId }) : undefined}
                      archived={archivedTanks}
                      vessels={tanks}
                    />
                  ) : (
                    <StockReport
                      batches={batches}
                      cellars={cellars}
                      onOpenVessel={openVessel}
                      vessels={tanks}
                    />
                  )}
                </div>
              )}
              {activeView === 'batches' && (
                <BatchesView
                  batches={batches}
                  onCompare={(batchIds) => setComparing({ batchIds })}
                  onNewWorkOrders={can.edit ? setOrderBatchIds : undefined}
                  onOpenBatch={openBatch}
                  onPutIn={can.edit ? (batchId) => setPuttingIn({ batchId }) : undefined}
                  vessels={vessels}
                />
              )}
              {activeView === 'work-orders' && (
                <WorkOrdersView
                  can={can}
                  currentUser={currentUser}
                  now={now}
                  onCreate={() => setNewWorkOrderBatchId(null)}
                  onOpen={setOpenOrderId}
                  onPrint={setPrintingOrderIds}
                  onToggle={toggleWorkOrder}
                  orders={workOrders}
                />
              )}
              {activeView === 'treatments' && (
                <TreatmentsView
                  applications={appliedTreatments}
                  can={can}
                  batches={batches}
                  lots={inventoryLots}
                  movements={inventoryMovements}
                  onOpenLot={setSelectedLotId}
                  onReceiveLot={() => setReceiveLotOpen(true)}
                />
              )}
              {activeView === 'settings' && (
                <SettingsView
                  accountPanel={settingsPanels?.account}
                  activityPanel={settingsPanels?.activity}
                  copySetupPanel={settingsPanels?.copySetup}
                  lastSection={settingsSection}
                  members={account?.members.length}
                  onDeleteWinery={onDeleteWinery}
                  onEditPlanTemplate={(templateId) => setTemplateEditor({ templateId })}
                  onReset={mode === 'demo' ? resetDemoData : undefined}
                  onSectionChange={openSettings}
                  onSetupSeen={setSettingsSeen}
                  onSignIn={onSignIn}
                  owners={owners}
                  setupPanel={
                    setupOffered && setupDismissed ? (
                      <DismissedSetup
                        left={setupLeft}
                        onShow={() => {
                          setSetupDismissed(false)
                          setSetupCollapsed(false)
                          changeView('cellar')
                        }}
                      />
                    ) : undefined
                  }
                  section={screen.item}
                  teamPanel={settingsPanels?.team}
                  wineryName={wineryName}
                  wineryNamePanel={settingsPanels?.wineryName}
                />
              )}
            </>
          )}
        </div>
      </main>

      <nav aria-label="Mobile navigation" className="mobile-nav">
        {[
          ...navItems,
          { id: 'settings' as const, label: strings.settings.page.title, icon: 'settings' as const },
        ].map((item) => (
          <button
            aria-current={
              !selectedBatch && activeView === item.id ? 'page' : undefined
            }
            className={
              !selectedBatch && activeView === item.id ? 'active' : undefined
            }
            key={item.id}
            onClick={() => changeView(item.id)}
            type="button"
          >
            <Icon name={item.icon} size={19} />
            <span>
              {item.label === 'Work orders'
                ? 'Work'
                : item.label === 'Cellars'
                  ? 'Cellar'
                  : item.label}
            </span>
          </button>
        ))}
      </nav>

      {starting && (starting.vesselId === null || startVessel) && (
        <StartBatchModal
          batches={batches}
          categories={categories}
          onClose={() => setStarting(null)}
          onEditTank={
            startVessel && can.manage
              ? () => {
                  setStarting(null)
                  setVesselEditor({ mode: 'edit', vesselId: startVessel.id })
                }
              : undefined
          }
          onMarkClean={(vesselId) => handleMarkClean([vesselId])}
          onSubmit={handleStartBatch}
          qualityGrades={qualityGrades}
          settings={settings}
          storage={startVessel && barrelStorage(startVessel, sanitationRecords, settings, now)}
          varieties={varieties}
          vessel={startVessel}
        />
      )}
      {observationBatch && (
        <ObservationModal
          batch={observationBatch}
          definitions={analysisDefinitions}
          onClose={() => {
            setObservationBatchId(null)
            setFinalizingOrderId(null)
          }}
          onSubmit={submitObservation}
          initialSetId={finalizingOrder?.readingSetId}
          sets={wineryForms(settings, 'reading')}
          submitLabel={finalizingOrder && !finalizingOrder.operation ? strings.workOrders.finalize(finalizingOrder.code) : undefined}
        />
      )}
      {dialogBatch && batchDialog?.type === 'details' && (
        <BatchDetailsDialog
          batch={dialogBatch}
          onClose={closeBatchDialog}
          onUpdateDetails={handleUpdateBatchDetails}
          qualityGrades={qualityGrades}
        />
      )}
      {dialogBatch && batchDialog?.type === 'target' && (
        <TargetDialog batch={dialogBatch} onClose={closeBatchDialog} />
      )}
      {dialogBatch && batchDialog?.type === 'rack' && (
        <RackDialog
          batch={dialogBatch}
          batches={batches}
          onClose={closeBatchDialog}
          onPlan={(input) => planOperation({ kind: 'rack', input })}
          onRack={handleRack}
          vessels={tanks}
        />
      )}
      {dialogBatch && batchDialog?.type === 'split' && (
        <SplitDialog
          batch={dialogBatch}
          batches={batches}
          onClose={closeBatchDialog}
          onPlan={(input) => planOperation({ kind: 'split', input })}
          onSplit={handleSplit}
          settings={settings}
          vessels={tanks}
        />
      )}
      {dialogBatch && batchDialog?.type === 'blend' && (
        <BlendDialog
          batch={dialogBatch}
          batches={batches}
          onBlend={handleBlend}
          onClose={closeBatchDialog}
          onPlan={(input) => planOperation({ kind: 'blend', input })}
          qualityGrades={qualityGrades}
          settings={settings}
          vessels={tanks}
        />
      )}
      {dialogBatch && batchDialog?.type === 'volume' && (
        <VolumeDialog
          batch={dialogBatch}
          onClose={closeBatchDialog}
          onPlan={(input) => planOperation({ kind: 'volume', input })}
          onVolumeChange={handleVolumeChange}
          vessels={tanks}
        />
      )}
      {dialogBatch && batchDialog?.type === 'treatment' && (
        <TreatmentDialog
          batch={dialogBatch}
          inventoryLots={inventoryLots}
          onClose={closeBatchDialog}
          onPlan={(input) => planOperation({ kind: 'treatment', input })}
          onTreatment={handleTreatment}
          products={treatmentProducts}
        />
      )}
      {dialogBatch && batchDialog?.type === 'finish' && (
        <FinishBatchDialog batch={dialogBatch} onClose={closeBatchDialog} onFinish={handleFinishBatch} vessels={tanks} />
      )}
      {dialogBatch && batchDialog?.type === 'work-order' && (
        <WorkOrderModal
          batch={dialogBatch}
          currentUserId={account?.userId}
          members={assignableMembers}
          onClose={closeBatchDialog}
          onPlanOperation={planForOrder}
          onSubmit={handleCreateWorkOrders}
          orders={workOrders}
          vessels={tanks}
        />
      )}
      {plannedOrder && (
        <WorkOrderModal
          batch={batches.find((batch) => batch.id === plannedOrder.batchId)}
          currentUserId={account?.userId}
          members={assignableMembers}
          onClose={() => setPlannedOrder(null)}
          onPlanOperation={planForOrder}
          onSubmit={handleCreateWorkOrders}
          orders={workOrders}
          plan={plannedOrder.operation}
          vessels={tanks}
        />
      )}
      {planningOrder &&
        (planningOrder.batchId === null ? (
          <ChooseBatchDialog
            action={planningOrder.filtered ? strings.filtration.action : strings.create.actions[planningOrder.kind]}
            batches={batches}
            cellars={cellars}
            onChoose={(batch) => setPlanningOrder({ ...planningOrder, batchId: batch.id })}
            onClose={() => setPlanningOrder(null)}
            vessels={vessels}
          />
        ) : (
          planningBatch && (
            <PlanOperation
              batch={planningBatch}
              filtered={planningOrder.filtered}
              initial={planningOrder.initial}
              kind={planningOrder.kind}
              onClose={() => setPlanningOrder(null)}
              onPlan={(operation) => {
                planningOrder.attach(operation, planningBatch)
                setPlanningOrder(null)
              }}
            />
          )
        ))}
      {finalizingOrder?.operation && finalizingBatch && (
        <FinalizeOperation
          batch={finalizingBatch}
          finalize={(run, filtered) => finalizeOrder(finalizingOrder, run, filtered)}
          handlers={{ handleBlend, handleRack, handleSplit, handleTreatment, handleVolumeChange }}
          label={strings.workOrders.finalize(finalizingOrder.code)}
          onClose={() => setFinalizingOrderId(null)}
          operation={finalizingOrder.operation}
        />
      )}
      {printingOrders && printingOrders.length > 0 && (
        <PrintOrdersDialog now={now} onClose={() => setPrintingOrderIds(null)} orders={printingOrders} />
      )}
      {comparing && (
        <CompareDialog batchIds={comparing.batchIds} eyebrow={comparing.eyebrow} metricId={comparing.metricId} onClose={() => setComparing(null)} />
      )}
      {analysisHistory && (
        <AnalysisHistoryModal
          batch={batches.find((item) => item.id === analysisHistory.batchId)}
          definition={analysisDefinitions.find(
            (item) => item.id === analysisHistory.metricId,
          )}
          onClose={() => setAnalysisHistory(null)}
        />
      )}
      {receiveLotOpen && (
        <ReceiveLotDialog onClose={() => setReceiveLotOpen(false)} />
      )}
      {selectedLotId && (
        <LotDetailModal
          applications={appliedTreatments}
          batches={batches}
          lot={inventoryLots.find((item) => item.id === selectedLotId)}
          movements={inventoryMovements}
          onClose={() => setSelectedLotId(null)}
          onOpenBatch={(batchId) => {
            setSelectedLotId(null)
            openBatch(batchId)
          }}
        />
      )}
      {vesselEditor && (
        <TankDialog
          cellarId={vesselEditor.cellarId ?? selectedCellarId}
          onClose={() => setVesselEditor(null)}
          onSaved={(cellarId) => {
            selectCellar(cellarId)
            setVesselEditor(null)
          }}
          vessel={
            vesselEditor.vesselId
              ? vessels.find((item) => item.id === vesselEditor.vesselId)
              : undefined
          }
        />
      )}
      {addingTanksTo !== null && (
        <AddTanksDialog
          cellarId={addingTanksTo}
          onAdded={(cellarId) => {
            selectCellar(cellarId)
            setAddingTanksTo(null)
          }}
          onClose={() => setAddingTanksTo(null)}
        />
      )}
      {(newWorkOrderBatchId !== undefined || orderTanks || orderBatches || cleanTankIds) && (
        <WorkOrderModal
          batch={
            newWorkOrderBatchId
              ? batches.find((item) => item.id === newWorkOrderBatchId)
              : undefined
          }
          batches={orderBatches}
          checks={orderForChecks}
          cleanTankIds={cleanTankIds ?? undefined}
          currentUserId={account?.userId}
          members={assignableMembers}
          onClose={() => {
            setNewWorkOrderBatchId(undefined)
            setOrderTankIds(null)
            setOrderBatchIds(null)
            setOrderForChecks(false)
            setCleanTankIds(null)
          }}
          onPlanOperation={planForOrder}
          onSubmit={handleCreateWorkOrders}
          orders={workOrders}
          tanks={orderTanks}
          vessels={tanks}
        />
      )}
      {applyPlanBatch && (
        <ApplyPlanModal
          batch={applyPlanBatch}
          defaultAssignee={
            planForBatch(fermentationPlans, applyPlanBatch.id)?.assignee ??
            currentActor()
          }
          defaultAssigneeUserId={
            planForBatch(fermentationPlans, applyPlanBatch.id)?.assigneeUserId ??
            account?.userId
          }
          members={assignableMembers}
          onClose={() => setApplyPlanBatchId(null)}
          onSubmit={handleApplyPlan}
          people={people}
          products={treatmentProducts}
          templates={planTemplates}
          vessel={vessels.find((vessel) => vessel.id === applyPlanBatch.vesselId)}
        />
      )}
      {templateEditor && (
        <PlanTemplateModal
          onClose={() => setTemplateEditor(null)}
          onSave={handleSaveTemplate}
          products={treatmentProducts}
          template={planTemplates.find(
            (item) => item.id === templateEditor.templateId,
          )}
        />
      )}
      {reportBatch && (
        <BatchReport
          applications={appliedTreatments}
          batch={reportBatch}
          batches={batches}
          definitions={analysisDefinitions}
          lineage={lineage}
          lots={inventoryLots}
          now={now}
          onClose={() => setReportBatchId(null)}
          plan={planForBatch(fermentationPlans, reportBatch.id)}
          products={treatmentProducts}
          vessel={vessels.find((vessel) => vessel.id === lastVesselId(reportBatch))}
          wineryName={wineryName}
          workOrders={workOrders}
        />
      )}
      {openOrder && (
        <WorkOrderDialog
          batch={batches.find((item) => item.id === openOrder.batchId)}
          canEdit={can.edit}
          currentUserId={account?.userId}
          key={`${openOrder.id}:${openOrder.history?.length ?? 0}`}
          members={assignableMembers}
          now={now}
          onAction={(action, comment) => handleWorkOrderAction(openOrder.id, action, comment)}
          onClose={() => setOpenOrderId(null)}
          onFinalize={finalizesOperation(openOrder) ? () => startFinalizing(openOrder) : undefined}
          onOpenBatch={(batchId) => {
            setOpenOrderId(null)
            openBatch(batchId)
          }}
          onPrint={() => setPrintingOrderIds([openOrder.id])}
          onBookRound={can.edit ? (booking) => bookRound(openOrder, booking) : undefined}
          onBookAddition={can.edit ? (lineId) => bookAdditionLine(openOrder, lineId) : undefined}
          onTakeBackAddition={can.edit ? (lineId) => takeBackAdditionLine(openOrder, lineId) : undefined}
          onAdditionsChange={(additions) => saveAdditions(openOrder.id, additions)}
          onCompare={() =>
            openOrder.round &&
            setComparing({
              batchIds: openOrder.round.batchIds,
              metricId: openOrder.round.kind === 'analysis' ? openOrder.round.metricIds[0] : undefined,
              eyebrow: openOrder.code,
            })
          }
          onRoundChange={(round) => saveRound(openOrder.id, round)}
          onFieldsChange={(fields) => saveFields(openOrder.id, fields)}
          onAddStep={can.edit ? (choice) => handleAddStep(openOrder, choice) : undefined}
          onOpenOrder={setOpenOrderId}
          onParentFiltrationChange={
            can.edit && openOrder.parentId ? (fields) => saveParentFiltration(openOrder.parentId!, fields) : undefined
          }
          onSave={(changes) => handleWorkOrderEdit(openOrder.id, changes)}
          order={openOrder}
          orders={workOrders}
          vessel={vessels.find((item) => item.id === openOrder.vesselId)}
        />
      )}
      {/* After the order window, so it opens over it. */}
      {finishingParent && finishingSteps && finishingSteps.along.length > 0 && (
        <FinishStepsDialog
          along={finishingSteps.along}
          onClose={() => setFinishingStepsOf(null)}
          onFinish={() => finishSteps(finishingParent, finishingSteps.along)}
          parent={finishingParent}
          staying={finishingSteps.staying}
        />
      )}
      {choosingBatchFor && (
        <ChooseBatchDialog
          action={strings.create.actions[choosingBatchFor]}
          batches={batches}
          cellars={cellars}
          onChoose={(batch) => {
            setChoosingBatchFor(null)
            runForBatch(choosingBatchFor, batch)
          }}
          onClose={() => setChoosingBatchFor(null)}
          vessels={vessels}
        />
      )}
      {choosingTank && (
        <ChooseTankDialog
          cellars={cellars}
          onChoose={(vessel) => {
            setChoosingTank(false)
            setStarting({ vesselId: vessel.id })
          }}
          onClose={() => setChoosingTank(false)}
          onStartWithout={() => {
            setChoosingTank(false)
            setStarting({ vesselId: null })
          }}
          vessels={tanks}
        />
      )}
      {emptyTank && (
        <EmptyTankDialog
          barrelCare={isBarrel(emptyTank) ? { sulfurWeeks: settings.sulfurEveryWeeks, topUpWeeks: settings.topUpEveryWeeks } : undefined}
          batches={batches}
          cleaningOrder={openCleaningOrder(emptyTank.id, workOrders)}
          now={now}
          onCare={(kind) => {
            setEmptyTankId(null)
            setCaring({ vesselIds: [emptyTank.id], kind })
          }}
          onClose={() => setEmptyTankId(null)}
          onEditTank={
            can.manage
              ? () => {
                  setEmptyTankId(null)
                  setVesselEditor({ mode: 'edit', vesselId: emptyTank.id })
                }
              : undefined
          }
          onMarkClean={() => {
            setEmptyTankId(null)
            const error = handleMarkClean([emptyTank.id])
            if (error) showNotice(error)
          }}
          onOrderCleaning={() => {
            setEmptyTankId(null)
            orderCleaning(emptyTank.id)
          }}
          onPutIn={(batchId) => {
            setEmptyTankId(null)
            setPuttingIn({ batchId, vesselId: emptyTank.id })
          }}
          onStart={() => {
            setEmptyTankId(null)
            setStarting({ vesselId: emptyTank.id })
          }}
          storage={barrelStorage(emptyTank, sanitationRecords, settings, now)}
          vessel={emptyTank}
        />
      )}
      {caring && <BarrelCareDialog kind={caring.kind} onClose={() => setCaring(null)} vesselIds={caring.vesselIds} />}
      {puttingInBatch && (
        <PutInTankDialog
          batch={puttingInBatch}
          batches={batches}
          initialVesselId={puttingIn?.vesselId}
          onBlend={putInFull}
          onClose={() => setPuttingIn(null)}
          onRack={putInEmpty}
          settings={settings}
          vessels={tanks}
        />
      )}
      {searchOpen && (
        <SearchDialog
          batches={batches}
          lots={inventoryLots}
          now={now}
          onClose={() => setSearchOpen(false)}
          onOpenBatch={openBatch}
          onOpenLot={(lotId) => {
            changeView('treatments')
            setSelectedLotId(lotId)
          }}
          onOpenVessel={openVessel}
          onOpenWorkOrder={openWorkOrder}
          vessels={vessels}
          workOrders={workOrders}
        />
      )}
      {feedbackOpen && onSendFeedback && (
        <FeedbackDialog
          onClose={() => setFeedbackOpen(false)}
          onSend={async (message) => {
            await onSendFeedback(message, {
              view: selectedBatch ? 'batch' : activeView,
              userAgent: navigator.userAgent,
              screen: `${window.innerWidth}x${window.innerHeight}`,
            })
            setFeedbackOpen(false)
            showNotice('Thanks — your feedback was sent.')
          }}
        />
      )}
      {notice ? (
        <Toast key={`notice-${notice.id}`}>{notice.message}</Toast>
      ) : (
        externalMessage && (
          <Toast key={`sync-${externalNotice?.id}`} warning>
            {externalMessage}
          </Toast>
        )
      )}
    </div>
    </WineryContext.Provider>
  )
}
