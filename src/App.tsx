import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { initialCellarLayout, initialCellars } from './data'
import {
  applyTreatment,
  blendBatches,
  changeBatchVolume,
  currentActor,
  dosageFromQuantity,
  finishBatch,
  formatDate,
  formatDateTime,
  formatVolume,
  getVesselState,
  initialsFor,
  isAssignedTo,
  nextBatchNumber,
  changeWorkOrderStatus,
  editWorkOrder,
  localDateTimeValue,
  markVesselClean,
  nextWorkOrderCode,
  proposeSplitVolumes,
  quantityFromDosage,
  rackBatch,
  recordObservation,
  setActorName,
  splitBatch,
  startBatch,
  vesselSince,
  workOrderActionLabel,
  workOrderStatus,
  workOrderStatusLabel,
  type CurrentUser,
  type WorkOrderAction,
  type WorkOrderEdit,
} from './domain'
import { BatchReport } from './BatchReport'
import { downloadCsv, downloadJson } from './export'
import {
  ApplyPlanModal,
  FermentationPanel,
  PlanTemplateList,
  PlanTemplateModal,
} from './FermentationPlans'
import {
  advanceFermentationPlan,
  applyFermentationPlan,
  cancelFermentationPlan,
  closePlansForInactiveBatches,
  planForBatch,
  planProgress,
} from './fermentation'
import { MeasurementChart } from './MeasurementChart'
import { NotificationBell } from './NotificationBell'
import { deriveNotifications, type AppNotification } from './notifications'
import { StockReport } from './StockReport'
import type {
  AnalysisDefinition,
  Batch,
  BatchLineage,
  BlendBatchesInput,
  CategoryDefinition,
  Cellar,
  CellarLayoutPosition,
  FermentationPlan,
  FermentationPlanTemplate,
  InventoryMovement,
  InventoryLot,
  MetricId,
  RackBatchInput,
  SplitBatchInput,
  TreatmentApplication,
  TreatmentApplicationInput,
  TreatmentProduct,
  VarietyDefinition,
  Vessel,
  VesselState,
  VolumeChangeInput,
  WorkOrder,
  WorkOrderStatus,
} from './types'
import { FullScreenMessage, Icon, ModalFrame, type IconName } from './ui'
import { JOIN_TOKEN_KEY, roleLabels, type Member, type WineryRole } from './cloud/api'
import type { SyncStatus } from './cloud/useCloudWinery'
import { useLocalWinery } from './useLocalWinery'
import { AccountMenu, ChooseTankDialog, FeedbackDialog, SearchDialog } from './WorkspaceDialogs'
import { WorkOrderDialog, WorkOrderModal, type WorkOrderDraft } from './WorkOrderDialogs'
import { usePersistentState } from './usePersistentState'
import {
  sampleWineryState,
  type WineryData,
} from './wineryData'
import './App.css'

type ViewId =
  | 'cellar'
  | 'vessels'
  | 'batches'
  | 'work-orders'
  | 'treatments'
  | 'settings'

type BatchDialogType =
  | 'details'
  | 'rack'
  | 'split'
  | 'blend'
  | 'volume'
  | 'treatment'
  | 'finish'
  | 'work-order'

type VesselDraft = Omit<Vessel, 'id' | 'batchId'>

type InventoryLotDraft = Omit<
  InventoryLot,
  'id' | 'product' | 'producer' | 'unit' | 'currentQuantity'
>

function slugify(value: string) {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const navItems: Array<{ id: ViewId; label: string; icon: IconName }> = [
  { id: 'cellar', label: 'Cellars', icon: 'cellar' },
  { id: 'vessels', label: 'Tanks', icon: 'vessels' },
  { id: 'batches', label: 'Batches', icon: 'batches' },
  { id: 'work-orders', label: 'Work orders', icon: 'clipboard' },
  { id: 'treatments', label: 'Treatments', icon: 'treatment' },
]

const headings: Record<ViewId, { title: string; copy: string }> = {
  cellar: {
    title: 'Cellars',
    copy: 'Cellar operations',
  },
  vessels: {
    title: 'Tanks',
    copy: 'Capacity, occupancy, sanitation, and current batch',
  },
  batches: {
    title: 'Batches',
    copy: 'Active and finished wine records',
  },
  'work-orders': {
    title: 'Work orders',
    copy: 'Assigned cellar work and operational status',
  },
  treatments: {
    title: 'Treatments',
    copy: 'Product lots, available stock, and recall exposure',
  },
  settings: {
    title: 'Administration',
    copy: 'Cellars, wine definitions, analyses, products, and fermentation plans',
  },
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
  wineryName: string
  winerySubtitle: string
  /** Prefix for this winery's per-device settings in local storage. */
  storagePrefix: string
  account?: WorkspaceAccount
  syncStatus?: SyncStatus
  externalNotice?: { id: number; message: string } | null
  membersPanel?: ReactNode
  onChangePassword?: () => void
  onSignIn?: () => void
  onSignOut?: () => void
  onSwitchWinery?: () => void
  onSendFeedback?: (message: string, context: Record<string, unknown>) => Promise<void>
}

export interface Permissions {
  /** Change settings, tanks, and the cellar map. */
  manage: boolean
  /** Record cellar work. */
  edit: boolean
}

export function Workspace({
  account,
  data,
  externalNotice,
  membersPanel,
  mode,
  onChangePassword,
  onSendFeedback,
  onSignIn,
  onSignOut,
  onSwitchWinery,
  storagePrefix,
  syncStatus,
  wineryName,
  winerySubtitle,
}: WorkspaceProps) {
  const [activeView, setActiveView] = useState<ViewId>('cellar')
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
    treatmentApplications,
    treatmentProducts,
    varieties,
    vessels,
    workOrders,
  } = state
  const {
    analysisDefinitions: setAnalysisDefinitions,
    batches: setBatches,
    categories: setCategories,
    cellarLayout: setCellarLayout,
    cellars: setCellars,
    fermentationPlans: setFermentationPlans,
    inventoryLots: setInventoryLots,
    inventoryMovements: setInventoryMovements,
    lineage: setLineage,
    planTemplates: setPlanTemplates,
    treatmentApplications: setTreatmentApplications,
    treatmentProducts: setTreatmentProducts,
    varieties: setVarieties,
    vessels: setVessels,
    workOrders: setWorkOrders,
  } = set
  const [readNotificationIds, setReadNotificationIds] = usePersistentState<
    string[]
  >(`${storagePrefix}.notifications-read`, [])
  const can: Permissions = {
    manage: mode === 'demo' || account?.role === 'owner',
    edit: mode === 'demo' || (account !== undefined && account.role !== 'viewer'),
  }
  const currentUser: CurrentUser = account
    ? { name: account.displayName, userId: account.userId }
    : { name: currentActor() }
  const assignableMembers = account?.members.filter((member) => member.role !== 'viewer')
  const [searchOpen, setSearchOpen] = useState(false)
  const [openOrderId, setOpenOrderId] = useState<string | null>(null)
  const [choosingTank, setChoosingTank] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [applyPlanBatchId, setApplyPlanBatchId] = useState<string | null>(null)
  const [templateEditor, setTemplateEditor] = useState<{
    templateId?: string
  } | null>(null)
  const [reportBatchId, setReportBatchId] = useState<string | null>(null)
  const [tanksMode, setTanksMode] = useState<'register' | 'stock'>('register')
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null)
  const [startVesselId, setStartVesselId] = useState<string | null>(null)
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
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null)
  const [vesselEditor, setVesselEditor] = useState<{
    mode: 'create' | 'edit'
    vesselId?: string
    cellarId?: string
  } | null>(null)
  const [chosenCellarId, setSelectedCellarId] = useState(cellars[0]?.id ?? '')
  const selectedCellarId = cellars.some((cellar) => cellar.id === chosenCellarId)
    ? chosenCellarId
    : (cellars[0]?.id ?? '')
  const [newWorkOrderBatchId, setNewWorkOrderBatchId] = useState<
    string | null | undefined
  >(undefined)
  const [notice, setNotice] = useState<string | null>(null)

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
  const startVessel = vessels.find((vessel) => vessel.id === startVesselId)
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
  const notifications = deriveNotifications({
    batches,
    vessels,
    workOrders,
    plans: fermentationPlans,
    lots: inventoryLots,
    now,
    currentUser,
  })
  const people = assignableMembers
    ? assignableMembers.map((member) => member.displayName)
    : Array.from(
        new Set([currentActor(), ...workOrders.map((order) => order.assignee)]),
      ).sort()

  const showNotice = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(null), 3200)
  }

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
      setSelectedBatchId(vessel.batchId)
      return
    }
    if (!can.edit) {
      showNotice(`${vessel.name} is empty.`)
      return
    }
    setStartVesselId(vessel.id)
  }

  const changeView = (view: ViewId) => {
    setActiveView(view)
    setSelectedBatchId(null)
  }

  const handleMarkClean = (vesselId: string): string | null => {
    try {
      const vessel = vessels.find((item) => item.id === vesselId)
      setVessels((current) => markVesselClean(current, vesselId, new Date().toISOString()))
      showNotice(`${vessel?.name ?? 'Tank'} recorded as cleaned.`)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'The cleaning could not be recorded.'
    }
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
      setStartVesselId(null)
      setSelectedBatchId(result.batchId)
      showNotice('Batch started and added to the activity record.')
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to start batch.'
    }
  }

  const handleObservation = (
    metricId: MetricId,
    value: number,
    observedAt: string,
  ): string | null => {
    if (!observationBatch) {
      return 'No batch selected.'
    }

    try {
      const definition = analysisDefinitions.find(
        (item) => item.id === metricId,
      )
      if (!definition) return 'That measurement definition no longer exists.'
      let nextBatches = recordObservation(
        batches,
        observationBatch.id,
        definition,
        value,
        observedAt,
      )
      let message = 'Reading recorded in the batch timeline.'
      const plan = fermentationPlans.find(
        (item) =>
          item.batchId === observationBatch.id && item.status === 'active',
      )
      if (plan && metricId === 'density') {
        const recorded = nextBatches.find(
          (batch) => batch.id === observationBatch.id,
        )!
        const result = advanceFermentationPlan({
          plan,
          batch: recorded,
          vessel: vessels.find((vessel) => vessel.id === recorded.vesselId),
          reading: { value, observedAt },
          products: treatmentProducts,
          workOrders,
          actor: currentActor(),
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
          Date.now(),
        ).state
        if (result.plan.status === 'completed') {
          message = 'Density reached the plan end. Fermentation plan complete.'
        } else if (result.createdOrders.length > 0) {
          message = `Plan stage reached: ${result.createdOrders.length} work order${
            result.createdOrders.length === 1 ? '' : 's'
          } created.`
        } else if (state === 'behind') {
          message = 'Reading recorded. This fermentation is behind plan.'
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
        workOrders,
        startedAt: input.startedAt,
        startDensity: input.startDensity,
        assignee: input.assignee,
        assigneeUserId: input.assigneeUserId,
        actor: currentActor(),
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
      setSelectedBatchId(target.batchId)
    } else if (target.type === 'lot') {
      changeView('treatments')
      setSelectedLotId(target.lotId)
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
      setBatches(result.batches)
      setBatchDialog(null)
      showNotice('Batch racked with its complete history retained.')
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
      setSelectedBatchId(result.targetBatchId)
      setBatchDialog(null)
      showNotice('Blend completed and every contribution was recorded.')
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to blend batches.'
    }
  }

  const handleVolumeChange = (input: VolumeChangeInput): string | null => {
    try {
      setBatches(changeBatchVolume(vessels, batches, input))
      setBatchDialog(null)
      showNotice('Batch volume updated in the activity record.')
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to change volume.'
    }
  }

  const handleFinishBatch = (
    batchId: string,
    occurredAt: string,
    comment: string,
  ): string | null => {
    try {
      const result = finishBatch(
        vessels,
        batches,
        batchId,
        occurredAt,
        comment,
      )
      setVessels(result.vessels)
      setBatches(settlePlans(result.batches, occurredAt))
      setBatchDialog(null)
      showNotice('Batch finished; its vessel now requires sanitation.')
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to finish batch.'
    }
  }

  const handleTreatment = (
    input: TreatmentApplicationInput,
  ): string | null => {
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
      showNotice('Treatment applied and inventory reduced.')
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to apply treatment.'
    }
  }

  const handleUpdateBatchDetails = (
    batchId: string,
    designation: string,
    qualityGrade: string,
  ): string | null => {
    if (!designation.trim()) return 'Enter a designation.'
    setBatches((current) =>
      current.map((batch) =>
        batch.id === batchId
          ? {
              ...batch,
              designation: designation.trim(),
              qualityGrade,
              updatedAt: new Date().toISOString(),
              events: [
                {
                  id: crypto.randomUUID(),
                  kind: 'operation' as const,
                  title: 'Batch details updated',
                  detail: `${designation.trim()} · ${qualityGrade}.`,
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

  const handleReceiveLot = (draft: InventoryLotDraft): string | null => {
    const product = treatmentProducts.find(
      (item) => item.id === draft.productId,
    )
    if (!product) return 'Choose a product.'
    if (!draft.lotNumber.trim()) return 'Enter a supplier lot number.'
    if (
      inventoryLots.some(
        (lot) =>
          lot.lotNumber.toLocaleLowerCase() ===
          draft.lotNumber.trim().toLocaleLowerCase(),
      )
    ) {
      return 'That supplier lot number already exists.'
    }
    if (
      !Number.isFinite(draft.startingQuantity) ||
      draft.startingQuantity <= 0
    ) {
      return 'Received quantity must be greater than zero.'
    }
    const lot: InventoryLot = {
      ...draft,
      id: crypto.randomUUID(),
      lotNumber: draft.lotNumber.trim(),
      currentQuantity: draft.startingQuantity,
      product: product.name,
      producer: product.producer,
      unit: product.inventoryUnit,
    }
    setInventoryLots((current) => [lot, ...current])
    setInventoryMovements((current) => [
      {
        id: crypto.randomUUID(),
        lotId: lot.id,
        kind: 'receipt',
        quantity: lot.startingQuantity,
        occurredAt: lot.receivedAt,
        actor: currentActor(),
        comment: lot.comment,
      },
      ...current,
    ])
    setReceiveLotOpen(false)
    showNotice(`${lot.product} lot ${lot.lotNumber} received.`)
    return null
  }

  const handleSaveVessel = (
    draft: VesselDraft,
    vesselId?: string,
  ): string | null => {
    const name = draft.name.trim().toUpperCase()
    if (!name) return 'Enter a tank number or name.'
    if (
      vessels.some(
        (vessel) =>
          vessel.id !== vesselId &&
          vessel.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
      )
    ) {
      return 'Every tank must have a unique number or name.'
    }
    if (!Number.isFinite(draft.capacityL) || draft.capacityL <= 0) {
      return 'Tank capacity must be greater than zero.'
    }
    const existing = vesselId
      ? vessels.find((vessel) => vessel.id === vesselId)
      : undefined
    if (existing?.batchId) {
      const batch = batches.find((item) => item.id === existing.batchId)
      if (batch && draft.capacityL < batch.currentVolumeL) {
        return `Capacity cannot be lower than the current ${formatVolume(
          batch.currentVolumeL,
        )}.`
      }
    }

    if (existing) {
      setVessels((current) =>
        current.map((vessel) =>
          vessel.id === existing.id
            ? {
                ...vessel,
                ...draft,
                name,
                description: draft.description.trim(),
                section: draft.section.trim() || 'Unassigned',
              }
            : vessel,
        ),
      )
      showNotice(`${name} updated.`)
    } else {
      const id = crypto.randomUUID()
      const vessel: Vessel = {
        ...draft,
        id,
        name,
        description: draft.description.trim(),
        section: draft.section.trim() || 'Unassigned',
      }
      setVessels((current) => [...current, vessel])
      setCellarLayout((current) => ({
        ...current,
        [id]: {
          xPercent: 50 + ((vessels.length * 7) % 30) - 15,
          yPercent: 50 + ((vessels.length * 11) % 30) - 15,
          scale: 1,
        },
      }))
      setSelectedCellarId(vessel.cellarId)
      showNotice(`${name} added to the cellar map.`)
    }
    setVesselEditor(null)
    return null
  }

  const handleDeleteVessel = (vesselId: string): string | null => {
    const vessel = vessels.find((item) => item.id === vesselId)
    if (!vessel) return 'The selected tank no longer exists.'
    if (vessel.batchId) return 'Occupied tanks cannot be deleted.'
    if (!window.confirm(`Delete empty tank ${vessel.name}?`)) return null
    setVessels((current) => current.filter((item) => item.id !== vesselId))
    setCellarLayout((current) => {
      const next = { ...current }
      delete next[vesselId]
      return next
    })
    setVesselEditor(null)
    showNotice(`${vessel.name} deleted.`)
    return null
  }

  const handleCreateWorkOrders = (drafts: WorkOrderDraft[]): string | null => {
    if (drafts.length === 0) return 'Nothing to create.'
    if (drafts.some((draft) => !draft.name.trim())) return 'Enter a work-order name.'
    if (drafts.some((draft) => !draft.target.trim())) return 'Enter a target.'
    const created: WorkOrder[] = []
    for (const draft of drafts) {
      created.push({
        ...draft,
        id: crypto.randomUUID(),
        code: nextWorkOrderCode([...workOrders, ...created]),
        name: draft.name.trim(),
        target: draft.target.trim(),
        status: 'open',
        createdBy: currentActor(),
      })
    }
    setWorkOrders((current) => [...created, ...current])
    setNewWorkOrderBatchId(undefined)
    setBatchDialog(null)
    showNotice(
      created.length === 1
        ? `${created[0].code} created.`
        : `${created.length} work orders created, ${created[0].code} to ${created.at(-1)!.code}.`,
    )
    return null
  }

  const handleWorkOrderAction = (
    orderId: string,
    action: WorkOrderAction,
    comment?: string,
  ): string | null => {
    const order = workOrders.find((item) => item.id === orderId)
    if (!order) return 'That work order no longer exists.'
    try {
      const at = new Date().toISOString()
      const next = changeWorkOrderStatus(order, action, { at, comment })
      setWorkOrders((current) => current.map((item) => (item.id === orderId ? next : item)))
      let message = `${order.code}: ${workOrderActionLabel(action).toLocaleLowerCase()}.`
      // Finishing a cleaning order records the cleaning, as finishing it in the cellar would.
      const vessel = order.vesselId ? vessels.find((item) => item.id === order.vesselId) : undefined
      if (action === 'done' && order.type === 'Cleaning' && vessel) {
        if (vessel.batchId) {
          message = `${order.code} done. ${vessel.name} holds a batch, so it wasn't marked as cleaned.`
        } else if (vessel.cleanliness !== 'clean') {
          setVessels((current) => markVesselClean(current, vessel.id, at))
          message = `${order.code} done, and ${vessel.name} is recorded as cleaned.`
        }
      }
      showNotice(message)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'The work order could not be updated.'
    }
  }

  const handleWorkOrderEdit = (orderId: string, changes: WorkOrderEdit): string | null => {
    const order = workOrders.find((item) => item.id === orderId)
    if (!order) return 'That work order no longer exists.'
    try {
      const next = editWorkOrder(order, changes, new Date().toISOString())
      if (next === order) return null
      setWorkOrders((current) => current.map((item) => (item.id === orderId ? next : item)))
      showNotice(`${order.code} updated.`)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : 'The work order could not be saved.'
    }
  }

  const toggleWorkOrder = (orderId: string) => {
    const order = workOrders.find((item) => item.id === orderId)
    if (!order) return
    const error = handleWorkOrderAction(orderId, order.status === 'done' ? 'reopen' : 'done')
    if (error) showNotice(error)
  }

  const openWorkOrder = (orderId: string) => {
    setSelectedBatchId(null)
    setActiveView('work-orders')
    setOpenOrderId(orderId)
  }

  const handleExportCurrentView = () => {
    if (selectedBatch) {
      downloadCsv(`${selectedBatch.number}-activity.csv`, [
        ...selectedBatch.events.map((event) => ({
          Date: event.occurredAt,
          Type: event.kind,
          Event: event.title,
          Detail: event.detail,
          Actor: event.actor,
        })),
      ])
      showNotice('Batch activity exported as CSV.')
      return
    }
    if (activeView === 'batches') {
      downloadCsv(
        'winerywatcher-batches.csv',
        batches.map((batch) => ({
          Batch: batch.number,
          Status: batch.status,
          Category: batch.category,
          Variety: batch.variety,
          Designation: batch.designation,
          VolumeL: batch.currentVolumeL,
          Vessel:
            vessels.find((vessel) => vessel.id === batch.vesselId)?.name ?? '',
          StartedAt: batch.startedAt,
        })),
      )
    } else if (activeView === 'treatments') {
      downloadCsv(
        'winerywatcher-treatment-lots.csv',
        inventoryLots.map((lot) => ({
          Product: lot.product,
          Producer: lot.producer,
          Lot: lot.lotNumber,
          CurrentQuantity: lot.currentQuantity,
          Unit: lot.unit,
          ReceivedAt: lot.receivedAt,
          ExpiresAt: lot.expiresAt,
        })),
      )
    } else if (activeView === 'work-orders') {
      downloadCsv(
        'winerywatcher-work-orders.csv',
        workOrders.map((order) => ({
          Code: order.code,
          Type: order.type,
          Name: order.name,
          Target: order.target,
          Assignee: order.assignee,
          ScheduledAt: order.scheduledAt,
          Status: workOrderStatusLabel(workOrderStatus(order, now)),
          Instructions: order.comment ?? '',
        })),
      )
    } else {
      downloadCsv(
        'winerywatcher-vessels.csv',
        vessels.map((vessel) => {
          const batch = batches.find((item) => item.id === vessel.batchId)
          return {
            Vessel: vessel.name,
            Cellar:
              cellars.find((cellar) => cellar.id === vessel.cellarId)?.name ??
              '',
            Section: vessel.section,
            CapacityL: vessel.capacityL,
            Cleanliness: vessel.cleanliness,
            Batch: batch?.number ?? '',
            VolumeL: batch?.currentVolumeL ?? 0,
          }
        }),
      )
    }
    showNotice('Current register exported as CSV.')
  }

  const resetDemoData = () => {
    if (
      !window.confirm(
        'Reset every locally saved WineryWatcher record to the demo fixtures?',
      )
    ) {
      return
    }
    data.replaceAll(sampleWineryState())
    setReadNotificationIds([])
    setSelectedBatchId(null)
    setSelectedCellarId(sampleWineryState().cellars[0].id)
    showNotice('Local data reset to the WineryWatcher demo.')
  }

  const header = selectedBatch
    ? {
        eyebrow: `${selectedVessel?.name ?? 'BATCH'} · ${selectedBatch.status.toUpperCase()}`,
        title: selectedBatch.number,
        copy: `${selectedBatch.variety} · ${selectedBatch.designation}`,
      }
    : {
        ...headings[activeView],
        eyebrow: wineryName.toUpperCase(),
        copy:
          activeView === 'cellar'
            ? `${cellars.find((cellar) => cellar.id === selectedCellarId)?.name ?? 'Cellar'} · Cellar operations`
            : activeView === 'settings' && mode === 'cloud'
              ? `Members and ${headings.settings.copy.toLocaleLowerCase()}`
              : headings[activeView].copy,
      }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button
          aria-label="Open cellar overview"
          className="brand"
          onClick={() => changeView('cellar')}
          title="WineryWatcher"
          type="button"
        >
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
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
            title="Administration"
            type="button"
          >
            <Icon name="settings" />
            <span>Settings</span>
          </button>
          <div className="winery-card">
            <div className="winery-avatar">{initialsFor(wineryName)}</div>
            <div>
              <strong>{wineryName}</strong>
              <span>{winerySubtitle}</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="brand-mark">
              <span />
              <span />
              <span />
            </span>
            <strong>WineryWatcher</strong>
          </div>
          <div className="header-title">
            {selectedBatch && (
              <button
                aria-label="Back"
                className="back-button"
                onClick={() => setSelectedBatchId(null)}
                type="button"
              >
                <Icon name="arrow-left" size={18} />
                <span>Back</span>
              </button>
            )}
            <p>{header.eyebrow}</p>
            <h1>{header.title}</h1>
            <span>{header.copy}</span>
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
            {can.edit && (selectedBatch || activeView !== 'settings') && (
            <button
              aria-label="Create a new record"
              className="context-create"
              onClick={() => {
                if (selectedBatch) {
                  setBatchDialog({
                    type: 'work-order',
                    batchId: selectedBatch.id,
                  })
                } else if (activeView === 'treatments') {
                  setReceiveLotOpen(true)
                } else if (activeView === 'work-orders') {
                  setNewWorkOrderBatchId(null)
                } else if (
                  activeView === 'cellar' ||
                  activeView === 'vessels'
                ) {
                  if (can.manage) {
                    setVesselEditor({
                      mode: 'create',
                      cellarId: selectedCellarId,
                    })
                  } else {
                    setChoosingTank(true)
                  }
                } else {
                  setChoosingTank(true)
                }
              }}
              title="Create"
              type="button"
            >
              <Icon name="plus" size={16} />
            </button>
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
                  onChangePassword={onChangePassword}
                  onClose={() => setAccountMenuOpen(false)}
                  onFeedback={onSendFeedback ? () => setFeedbackOpen(true) : undefined}
                  onSignIn={onSignIn}
                  onSignOut={onSignOut}
                  onSwitchWinery={onSwitchWinery}
                  roleLabel={account ? roleLabels[account.role] : undefined}
                  wineryName={wineryName}
                />
              )}
            </div>
          </div>
        </header>

        {mode === 'demo' ? (
          <p className="demo-banner" role="note">
            <strong>Demo</strong>
            <span>
              Data is saved only in this browser. Don't enter real winery
              records.
            </span>
            {onSignIn && (
              <button className="banner-action" onClick={onSignIn} type="button">
                Sign in
              </button>
            )}
          </p>
        ) : (
          <p className="demo-banner" role="note">
            <strong>Beta</strong>
            <span>
              {account?.role === 'viewer'
                ? 'You can view this winery. Ask an owner if you need to record work.'
                : 'Shared with your winery team. Changes sync to everyone automatically.'}
            </span>
            {syncStatus && (
              <span className={`sync-pill ${syncStatus}`} role="status">
                {syncLabels[syncStatus]}
              </span>
            )}
          </p>
        )}

        <div className="page-content">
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
              onOpenAnalysis={(metricId) =>
                setAnalysisHistory({
                  batchId: selectedBatch.id,
                  metricId,
                })
              }
              onOpenBatch={setSelectedBatchId}
              onOpenDialog={(type) =>
                setBatchDialog({ type, batchId: selectedBatch.id })
              }
              onOpenReport={() => setReportBatchId(selectedBatch.id)}
              onOpenWorkOrder={setOpenOrderId}
              onStopPlan={handleStopPlan}
              plan={selectedPlan}
              products={treatmentProducts}
              treatmentApplications={treatmentApplications}
              vessel={selectedVessel}
              workOrders={workOrders}
            />
          ) : (
            <>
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
                  onEditVessel={(vesselId) =>
                    setVesselEditor({ mode: 'edit', vesselId })
                  }
                  onLayoutChange={setCellarLayout}
                  onNotice={showNotice}
                  onOpenVessel={openVessel}
                  onSelectCellar={setSelectedCellarId}
                  plans={fermentationPlans}
                  selectedCellarId={selectedCellarId}
                  vessels={vessels}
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
                      <span>{vessels.length}</span>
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
                            .filter((batch) => batch.status === 'active')
                            .reduce((total, batch) => total + batch.currentVolumeL, 0),
                        )}
                      </span>
                    </button>
                  </div>
                  {tanksMode === 'register' ? (
                    <VesselsView
                      batches={batches}
                      can={can}
                      onMarkClean={(vesselId) => {
                        const error = handleMarkClean(vesselId)
                        if (error) showNotice(error)
                      }}
                      onAddVessel={() =>
                        setVesselEditor({
                          mode: 'create',
                          cellarId: selectedCellarId,
                        })
                      }
                      onEditVessel={(vesselId) =>
                        setVesselEditor({ mode: 'edit', vesselId })
                      }
                      onOpenVessel={openVessel}
                      vessels={vessels}
                    />
                  ) : (
                    <StockReport
                      batches={batches}
                      cellars={cellars}
                      onOpenVessel={openVessel}
                      vessels={vessels}
                    />
                  )}
                </div>
              )}
              {activeView === 'batches' && (
                <BatchesView
                  batches={batches}
                  onOpenBatch={setSelectedBatchId}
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
                  onToggle={toggleWorkOrder}
                  orders={workOrders}
                />
              )}
              {activeView === 'treatments' && (
                <TreatmentsView
                  applications={treatmentApplications}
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
                  analysisDefinitions={analysisDefinitions}
                  can={can}
                  membersPanel={membersPanel}
                  mode={mode}
                  categories={categories}
                  cellars={cellars}
                  onAddAnalysisDefinition={(definition) => {
                    setAnalysisDefinitions((current) => [
                      ...current,
                      definition,
                    ])
                    setBatches((current) =>
                      current.map((batch) => ({
                        ...batch,
                        analyses: [
                          ...batch.analyses,
                          {
                            id: definition.id,
                            label: definition.name,
                            abbreviation: definition.abbreviation,
                            unit: definition.unit,
                            value: null,
                            observedAt: null,
                          },
                        ],
                      })),
                    )
                  }}
                  onAddCategory={(category) =>
                    setCategories((current) => [...current, category])
                  }
                  onAddCellar={(cellar) =>
                    setCellars((current) => [...current, cellar])
                  }
                  onUpdateCellar={(cellar) => {
                    setCellars((current) => current.map((item) => (item.id === cellar.id ? cellar : item)))
                    showNotice(`${cellar.name} saved.`)
                  }}
                  onUpdateCategory={(category) => {
                    setCategories((current) => current.map((item) => (item.id === category.id ? category : item)))
                    showNotice(`${category.name} saved.`)
                  }}
                  onUpdateVariety={(variety) => {
                    setVarieties((current) => current.map((item) => (item.id === variety.id ? variety : item)))
                    showNotice(`${variety.name} saved.`)
                  }}
                  onAddProduct={(product) =>
                    setTreatmentProducts((current) => [...current, product])
                  }
                  onAddVariety={(variety) =>
                    setVarieties((current) => [...current, variety])
                  }
                  onBackup={() =>
                    downloadJson('winerywatcher-backup.json', {
                      exportedAt: new Date().toISOString(),
                      cellars,
                      vessels,
                      cellarLayout,
                      categories,
                      varieties,
                      analysisDefinitions,
                      batches,
                      lineage,
                      workOrders,
                      treatmentProducts,
                      inventoryLots,
                      inventoryMovements,
                      treatmentApplications,
                      planTemplates,
                      fermentationPlans,
                    })
                  }
                  onEditPlanTemplate={(templateId) =>
                    setTemplateEditor({ templateId })
                  }
                  onReset={mode === 'demo' ? resetDemoData : undefined}
                  onTogglePlanTemplate={(id) =>
                    setPlanTemplates((current) =>
                      current.map((item) =>
                        item.id === id
                          ? { ...item, active: !item.active }
                          : item,
                      ),
                    )
                  }
                  onToggleAnalysisDefinition={(id) =>
                    setAnalysisDefinitions((current) =>
                      current.map((item) =>
                        item.id === id
                          ? { ...item, hidden: !item.hidden }
                          : item,
                      ),
                    )
                  }
                  onToggleCategory={(id) =>
                    setCategories((current) =>
                      current.map((item) =>
                        item.id === id
                          ? { ...item, active: !item.active }
                          : item,
                      ),
                    )
                  }
                  onToggleProduct={(id) =>
                    setTreatmentProducts((current) =>
                      current.map((item) =>
                        item.id === id
                          ? { ...item, active: !item.active }
                          : item,
                      ),
                    )
                  }
                  onToggleVariety={(id) =>
                    setVarieties((current) =>
                      current.map((item) =>
                        item.id === id
                          ? { ...item, active: !item.active }
                          : item,
                      ),
                    )
                  }
                  planTemplates={planTemplates}
                  products={treatmentProducts}
                  varieties={varieties}
                />
              )}
            </>
          )}
        </div>
      </main>

      <nav aria-label="Mobile navigation" className="mobile-nav">
        {[
          ...navItems,
          { id: 'settings' as const, label: 'Settings', icon: 'settings' as const },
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

      {startVessel && (
        <StartBatchModal
          batches={batches}
          categories={categories}
          onClose={() => setStartVesselId(null)}
          onMarkClean={handleMarkClean}
          onSubmit={handleStartBatch}
          varieties={varieties}
          vessel={startVessel}
        />
      )}
      {observationBatch && (
        <ObservationModal
          batch={observationBatch}
          definitions={analysisDefinitions}
          onClose={() => setObservationBatchId(null)}
          onSubmit={handleObservation}
        />
      )}
      {batchDialog && dialogBatch && (
        <BatchOperationModal
          batch={dialogBatch}
          batches={batches}
          inventoryLots={inventoryLots}
          onBlend={handleBlend}
          onClose={() => setBatchDialog(null)}
          onFinish={handleFinishBatch}
          onRack={handleRack}
          onSplit={handleSplit}
          onTreatment={handleTreatment}
          onUpdateDetails={handleUpdateBatchDetails}
          onVolumeChange={handleVolumeChange}
          currentUserId={account?.userId}
          members={assignableMembers}
          onWorkOrder={handleCreateWorkOrders}
          products={treatmentProducts}
          type={batchDialog.type}
          vessels={vessels}
          workOrders={workOrders}
        />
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
        <ReceiveLotModal
          onClose={() => setReceiveLotOpen(false)}
          onSubmit={handleReceiveLot}
          products={treatmentProducts}
        />
      )}
      {selectedLotId && (
        <LotDetailModal
          applications={treatmentApplications}
          batches={batches}
          lot={inventoryLots.find((item) => item.id === selectedLotId)}
          movements={inventoryMovements}
          onClose={() => setSelectedLotId(null)}
          onOpenBatch={(batchId) => {
            setSelectedLotId(null)
            setSelectedBatchId(batchId)
          }}
        />
      )}
      {vesselEditor && (
        <VesselModal
          cellars={cellars}
          onClose={() => setVesselEditor(null)}
          onDelete={handleDeleteVessel}
          onSubmit={handleSaveVessel}
          selectedCellarId={vesselEditor.cellarId ?? selectedCellarId}
          vessel={
            vesselEditor.vesselId
              ? vessels.find((item) => item.id === vesselEditor.vesselId)
              : undefined
          }
        />
      )}
      {newWorkOrderBatchId !== undefined && (
        <WorkOrderModal
          batch={
            newWorkOrderBatchId
              ? batches.find((item) => item.id === newWorkOrderBatchId)
              : undefined
          }
          currentUserId={account?.userId}
          members={assignableMembers}
          onClose={() => setNewWorkOrderBatchId(undefined)}
          onSubmit={handleCreateWorkOrders}
          orders={workOrders}
          vessels={vessels}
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
          applications={treatmentApplications}
          batch={reportBatch}
          batches={batches}
          definitions={analysisDefinitions}
          lineage={lineage}
          lots={inventoryLots}
          now={now}
          onClose={() => setReportBatchId(null)}
          plan={planForBatch(fermentationPlans, reportBatch.id)}
          products={treatmentProducts}
          vessel={vessels.find((vessel) => vessel.id === reportBatch.vesselId)}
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
          onOpenBatch={(batchId) => {
            setOpenOrderId(null)
            setSelectedBatchId(batchId)
          }}
          onSave={(changes) => handleWorkOrderEdit(openOrder.id, changes)}
          order={openOrder}
          vessel={vessels.find((item) => item.id === openOrder.vesselId)}
        />
      )}
      {choosingTank && (
        <ChooseTankDialog
          cellars={cellars}
          onChoose={(vessel) => {
            setChoosingTank(false)
            setStartVesselId(vessel.id)
          }}
          onClose={() => setChoosingTank(false)}
          vessels={vessels}
        />
      )}
      {searchOpen && (
        <SearchDialog
          batches={batches}
          lots={inventoryLots}
          now={now}
          onClose={() => setSearchOpen(false)}
          onOpenBatch={(batchId) => setSelectedBatchId(batchId)}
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
      {(notice || externalMessage) && (
        <div className={`toast${notice ? '' : ' toast-warning'}`} role="status">
          <span>
            <Icon name={notice ? 'check' : 'alert'} size={16} strokeWidth={2.2} />
          </span>
          {notice ?? externalMessage}
        </div>
      )}
    </div>
  )
}

function CellarView({
  batches,
  can,
  cellars,
  layoutPositions,
  now,
  onAddVessel,
  onEditVessel,
  onLayoutChange,
  onNotice,
  onOpenVessel,
  onSelectCellar,
  plans,
  selectedCellarId,
  vessels,
}: {
  batches: Batch[]
  can: Permissions
  cellars: Cellar[]
  layoutPositions: Record<string, CellarLayoutPosition>
  now: number
  onAddVessel: (cellarId: string) => void
  onEditVessel: (vesselId: string) => void
  onLayoutChange: (
    updater: (
      current: Record<string, CellarLayoutPosition>,
    ) => Record<string, CellarLayoutPosition>,
  ) => void
  onNotice: (message: string) => void
  onOpenVessel: (vessel: Vessel) => void
  onSelectCellar: (cellarId: string) => void
  plans: FermentationPlan[]
  selectedCellarId: string
  vessels: Vessel[]
}) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<'all' | VesselState>('all')
  const [sectionFilter, setSectionFilter] = useState('all')
  const [showDetails, setShowDetails] = useState(true)
  const [isEditingLayout, setIsEditingLayout] = useState(false)
  // Moves stay in a draft until Save; Cancel throws them away.
  const [draftLayout, setDraftLayout] = useState<Record<string, CellarLayoutPosition>>({})
  const hasUnsavedLayout = Object.keys(draftLayout).length > 0
  const positionOf = (vesselId: string) =>
    draftLayout[vesselId] ?? layoutPositions[vesselId] ?? { xPercent: 50, yPercent: 50 }
  const [draggingVesselId, setDraggingVesselId] = useState<string | null>(null)
  const [selectedLayoutVesselId, setSelectedLayoutVesselId] = useState<
    string | null
  >(null)
  const cellarVessels = vessels.filter(
    (vessel) => vessel.cellarId === selectedCellarId,
  )
  const activeCount = cellarVessels.filter((vessel) => vessel.batchId).length
  const readyCount = cellarVessels.filter(
    (vessel) => getVesselState(vessel, batches) === 'ready',
  ).length
  const dirtyCount = cellarVessels.filter(
    (vessel) => getVesselState(vessel, batches) === 'needs-cleaning',
  ).length
  const attentionVessel = cellarVessels.find(
    (vessel) => getVesselState(vessel, batches) === 'attention',
  )
  const behindPlan = new Map(
    plans
      .filter((plan) => plan.status === 'active')
      .map((plan) => {
        const batch = batches.find((item) => item.id === plan.batchId)
        return [
          plan.batchId,
          batch ? planProgress(plan, batch.observations, now) : null,
        ] as const
      })
      .filter(([, progress]) => progress?.state === 'behind'),
  )
  const behindVessels = cellarVessels.filter(
    (vessel) => vessel.batchId && behindPlan.has(vessel.batchId),
  )
  const reviewCount = new Set([
    ...cellarVessels
      .filter((vessel) => getVesselState(vessel, batches) === 'attention')
      .map((vessel) => vessel.id),
    ...behindVessels.map((vessel) => vessel.id),
  ]).size
  const behindVessel = attentionVessel ? undefined : behindVessels[0]
  const reviewVessel = attentionVessel ?? behindVessel
  const attentionBatch = batches.find(
    (batch) => batch.id === reviewVessel?.batchId,
  )
  const behindProgress = behindVessel?.batchId
    ? behindPlan.get(behindVessel.batchId)
    : undefined

  const availableSections = Array.from(
    new Set(cellarVessels.map((vessel) => vessel.section)),
  )
  const filteredVessels = cellarVessels.filter((vessel) => {
    if (sectionFilter !== 'all' && vessel.section !== sectionFilter) return false
    if (filter === 'all') return true
    return getVesselState(vessel, batches) === filter
  })

  const setVesselPosition = (
    vesselId: string,
    position: CellarLayoutPosition,
  ) => {
    setDraftLayout((current) => ({
      ...current,
      [vesselId]: { ...positionOf(vesselId), ...current[vesselId], ...position },
    }))
  }

  const moveVesselFromPointer = (
    event: ReactPointerEvent<HTMLButtonElement>,
    vesselId: string,
  ) => {
    if (!isEditingLayout || draggingVesselId !== vesselId) return
    const canvas = canvasRef.current
    if (!canvas) return

    const bounds = canvas.getBoundingClientRect()
    const xPercent = Math.min(
      95,
      Math.max(5, ((event.clientX - bounds.left) / bounds.width) * 100),
    )
    const yPercent = Math.min(
      91,
      Math.max(9, ((event.clientY - bounds.top) / bounds.height) * 100),
    )
    setVesselPosition(vesselId, { xPercent, yPercent })
  }

  const moveVesselFromKeyboard = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    vesselId: string,
  ) => {
    if (!isEditingLayout) return
    const direction = {
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
    }[event.key]
    if (!direction) return

    event.preventDefault()
    const step = event.shiftKey ? 5 : 1
    const current = positionOf(vesselId)
    setSelectedLayoutVesselId(vesselId)
    setVesselPosition(vesselId, {
      xPercent: Math.min(
        95,
        Math.max(5, current.xPercent + direction[0] * step),
      ),
      yPercent: Math.min(
        91,
        Math.max(9, current.yPercent + direction[1] * step),
      ),
    })
  }

  const finishEditing = () => {
    setDraggingVesselId(null)
    setIsEditingLayout(false)
    setSelectedLayoutVesselId(null)
    setDraftLayout({})
  }

  const saveLayout = () => {
    const changes = draftLayout
    if (Object.keys(changes).length > 0) {
      onLayoutChange((current) => ({ ...current, ...changes }))
      onNotice('Cellar map saved.')
    }
    finishEditing()
  }

  const cancelLayout = () => {
    if (hasUnsavedLayout) onNotice('Layout changes discarded.')
    finishEditing()
  }

  // Only the sample cellar has a drawn layout to go back to.
  const canResetLayout = cellarVessels.some((vessel) => initialCellarLayout[vessel.id])
  const resetLayout = () => {
    const next: Record<string, CellarLayoutPosition> = {}
    cellarVessels.forEach((vessel) => {
      if (initialCellarLayout[vessel.id]) next[vessel.id] = initialCellarLayout[vessel.id]
    })
    setDraftLayout((current) => ({ ...current, ...next }))
    setSelectedLayoutVesselId(null)
  }

  /** Lays the cellar's tanks out in rows, one or more per map section. */
  const arrangeInRows = () => {
    const perRow = 6
    const rows: Vessel[][] = []
    availableSections.forEach((section) => {
      const tanks = cellarVessels
        .filter((vessel) => vessel.section === section)
        .sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
      for (let index = 0; index < tanks.length; index += perRow) rows.push(tanks.slice(index, index + perRow))
    })
    const next: Record<string, CellarLayoutPosition> = {}
    rows.forEach((row, rowIndex) => {
      const yPercent = rows.length === 1 ? 50 : 14 + (72 * rowIndex) / (rows.length - 1)
      row.forEach((vessel, column) => {
        const xPercent = row.length === 1 ? 50 : 10 + (80 * column) / (perRow - 1)
        next[vessel.id] = { ...positionOf(vessel.id), xPercent, yPercent }
      })
    })
    setDraftLayout((current) => ({ ...current, ...next }))
    setSelectedLayoutVesselId(null)
  }

  return (
    <div className="screen-stack cellar-console">
      <section className="summary-grid" aria-label="Cellar summary">
        <SummaryCard
          accent="forest"
          label="Active batches"
          meta={`${
            cellarVessels.length
              ? Math.round((activeCount / cellarVessels.length) * 100)
              : 0
          }% vessel occupancy`}
          value={activeCount}
        />
        <SummaryCard
          accent="sage"
          label="Ready vessels"
          meta="Clean and available"
          value={readyCount}
        />
        <SummaryCard
          accent="amber"
          label="Need cleaning"
          meta="Before the next fill"
          value={dirtyCount}
        />
        <SummaryCard
          accent="wine"
          label="Needs review"
          meta="Temperature or fermentation behind plan"
          value={reviewCount}
        />
      </section>

      {reviewVessel && (
        <section className="attention-banner">
          <span className="attention-icon">
            <Icon name="alert" />
          </span>
          <div>
            <strong>
              {attentionVessel
                ? `A manual temperature entry for ${attentionVessel.name} is above target.`
                : `Fermentation in ${behindVessel?.name} is behind plan.`}
            </strong>
            <span>
              {attentionBatch?.variety} {attentionBatch?.number} ·{' '}
              {attentionVessel
                ? 'review before the next cellar operation'
                : behindProgress?.actual !== null &&
                    behindProgress?.actual !== undefined &&
                    behindProgress.expected !== null
                  ? `${behindProgress.actual.toFixed(3)} SG recorded, plan ${behindProgress.expected.toFixed(3)} SG`
                  : 'review the latest density reading'}
              {reviewCount > 1 ? ` · ${reviewCount - 1} more to review` : ''}
            </span>
          </div>
          <button
            onClick={() => {
              if (reviewVessel) onOpenVessel(reviewVessel)
            }}
            type="button"
          >
            Review record
            <Icon name="chevron-right" size={17} />
          </button>
        </section>
      )}

      <div className="cellar-workbench">
        <aside className="cellar-switcher" aria-label="Cellar sections">
          <button
            className={sectionFilter === 'all' ? 'active' : undefined}
            onClick={() => setSectionFilter('all')}
            type="button"
          >
            <span className="cellar-thumbnail">
              <i />
              <i />
              <i />
            </span>
            <b>All</b>
            <small>{cellarVessels.length}</small>
          </button>
          {availableSections.map((section) => (
            <button
              className={sectionFilter === section ? 'active' : undefined}
              key={section}
              onClick={() => setSectionFilter(section)}
              type="button"
            >
              <span className="cellar-thumbnail compact">
                <i />
                <i />
              </span>
              <b>{section}</b>
              <small>
                {
                  cellarVessels.filter(
                    (vessel) => vessel.section === section,
                  ).length
                }
              </small>
            </button>
          ))}
        </aside>

        <section
          className={`panel cellar-panel ${showDetails ? 'show-details' : ''}`}
        >
          <div className="panel-heading cellar-heading">
            <div className="cellar-heading-main">
              <label className="cellar-select">
                <span>Cellar</span>
                <select
                  aria-label="Cellar"
                  onChange={(event) => {
                    onSelectCellar(event.target.value)
                    setSectionFilter('all')
                    setSelectedLayoutVesselId(null)
                  }}
                  value={selectedCellarId}
                >
                  {cellars.map((cellar) => (
                    <option key={cellar.id} value={cellar.id}>
                      {cellar.name}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <p>CELLAR LAYOUT</p>
                <h2>
                  {cellars.find((cellar) => cellar.id === selectedCellarId)
                    ?.name ?? 'Cellar'}
                </h2>
                <span>
                  {cellarVessels.length} tanks · manual operations board
                </span>
              </div>
            </div>
            <div className="cellar-toolbar">
              {can.manage && (
              <div className="cellar-layout-actions">
                <button
                  className="layout-reset-button"
                  onClick={() => onAddVessel(selectedCellarId)}
                  type="button"
                >
                  <Icon name="plus" size={14} />
                  Add tank
                </button>
                {!isEditingLayout ? (
                  <button
                    className="layout-edit-button"
                    onClick={() => {
                      setIsEditingLayout(true)
                      setSelectedLayoutVesselId(null)
                    }}
                    type="button"
                  >
                    <Icon name="settings" size={15} />
                    Edit layout
                  </button>
                ) : (
                  <>
                    <button className="layout-reset-button" onClick={cancelLayout} type="button">
                      Cancel
                    </button>
                    {canResetLayout && (
                      <button className="layout-reset-button" onClick={resetLayout} type="button">
                        Reset
                      </button>
                    )}
                    <button
                      className="layout-reset-button"
                      disabled={cellarVessels.length === 0}
                      onClick={arrangeInRows}
                      type="button"
                    >
                      Arrange in rows
                    </button>
                    <button
                      className="layout-save-button"
                      disabled={!hasUnsavedLayout}
                      onClick={saveLayout}
                      type="button"
                    >
                      <Icon name="check" size={14} />
                      Save layout
                    </button>
                  </>
                )}
              </div>
              )}
              <button
                className={`details-toggle ${showDetails ? 'active' : ''}`}
                onClick={() => setShowDetails((current) => !current)}
                type="button"
              >
                <Icon name="vessels" size={15} />
                More tank info
              </button>
              <div className="filter-row" aria-label="Filter tanks">
                {[
                  ['all', 'All'],
                  ['active', 'Active'],
                  ['ready', 'Ready'],
                  ['needs-cleaning', 'Cleaning'],
                ].map(([id, label]) => (
                  <button
                    className={filter === id ? 'active' : undefined}
                    key={id}
                    onClick={() => setFilter(id as typeof filter)}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="cellar-map-scroll">
            <div
              aria-label="Spatial map of the fermentation cellar"
              className={`cellar-map-canvas ${
                isEditingLayout ? 'editing' : ''
              }`}
              ref={canvasRef}
            >
              {/* The drawn floor plan fits the sample cellar's tanks; other cellars show the grid. */}
              {selectedCellarId === initialCellars[0].id && (
                <>
                  <div className="map-zone north-zone">
                    <strong>North processing row</strong>
                    <span>Primary fermentation</span>
                  </div>
                  <div className="map-zone south-zone">
                    <strong>South processing row</strong>
                    <span>Finishing and transfers</span>
                  </div>
                  <div className="map-zone small-lot-zone">
                    <strong>Small lot bay</strong>
                    <span>Trials and limited lots</span>
                  </div>
                  <div className="map-aisle main-aisle">
                    <span>Main forklift aisle</span>
                  </div>
                  <div className="map-receiving">
                    <Icon name="arrow-left" size={14} />
                    Crush pad / receiving
                  </div>
                </>
              )}
              <div className="map-north-arrow" aria-hidden="true">
                <span>N</span>
                <i />
              </div>

              {filteredVessels.map((vessel) => (
                <MapVessel
                  batch={batches.find((batch) => batch.id === vessel.batchId)}
                  behindPlan={Boolean(
                    vessel.batchId && behindPlan.has(vessel.batchId),
                  )}
                  isEditing={isEditingLayout}
                  isSelected={selectedLayoutVesselId === vessel.id}
                  key={vessel.id}
                  onKeyDown={(event) =>
                    moveVesselFromKeyboard(event, vessel.id)
                  }
                  onOpen={() => onOpenVessel(vessel)}
                  onPointerDown={(event) => {
                    if (!isEditingLayout) return
                    event.preventDefault()
                    event.currentTarget.setPointerCapture(event.pointerId)
                    setDraggingVesselId(vessel.id)
                    setSelectedLayoutVesselId(vessel.id)
                  }}
                  onPointerMove={(event) =>
                    moveVesselFromPointer(event, vessel.id)
                  }
                  onPointerUp={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                      event.currentTarget.releasePointerCapture(event.pointerId)
                    }
                    setDraggingVesselId(null)
                  }}
                  onSelect={() => setSelectedLayoutVesselId(vessel.id)}
                  position={positionOf(vessel.id)}
                  showDetails={showDetails}
                  vessel={vessel}
                />
              ))}
              {filteredVessels.length === 0 && (
                <div className="empty-map-state">
                  <strong>No tanks match this view.</strong>
                  <span>Add a tank or change the current filters.</span>
                </div>
              )}
            </div>
          </div>

          {isEditingLayout && (
            <div className="layout-editor-footer">
              <div>
                <strong>Layout editor</strong>
                <span>
                  Drag tanks to match the cellar floor plan, or use the arrow
                  keys for precise placement.
                </span>
              </div>
              <p>
                {selectedLayoutVesselId
                  ? `Selected ${
                      vessels.find(
                        (vessel) => vessel.id === selectedLayoutVesselId,
                      )?.name ?? 'tank'
                    }`
                  : 'Select a tank to move it'}
                {hasUnsavedLayout ? ' · Unsaved changes' : ''}
              </p>
              {selectedLayoutVesselId && (
                <button
                  className="layout-reset-button"
                  onClick={() => onEditVessel(selectedLayoutVesselId)}
                  type="button"
                >
                  Edit tank
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function SummaryCard({
  accent,
  label,
  meta,
  value,
}: {
  accent: 'forest' | 'sage' | 'amber' | 'wine'
  label: string
  meta: string
  value: number
}) {
  return (
    <article className={`summary-card ${accent}`}>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <p>{meta}</p>
    </article>
  )
}

function MapVessel({
  batch,
  behindPlan,
  isEditing,
  isSelected,
  onKeyDown,
  onOpen,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onSelect,
  position,
  showDetails,
  vessel,
}: {
  batch?: Batch
  behindPlan: boolean
  isEditing: boolean
  isSelected: boolean
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
  onOpen: () => void
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onSelect: () => void
  position: CellarLayoutPosition
  showDetails: boolean
  vessel: Vessel
}) {
  const state = getVesselState(vessel, batch ? [batch] : [])
  const fillPercent = batch
    ? Math.min(100, Math.round((batch.currentVolumeL / vessel.capacityL) * 100))
    : 0

  const stateLabel: Record<VesselState, string> = {
    active: 'Active',
    attention: 'Attention',
    ready: 'Ready',
    'needs-cleaning': 'Needs cleaning',
  }
  const size =
    vessel.capacityL >= 9000
      ? 'large'
      : vessel.capacityL >= 5000
        ? 'medium'
        : 'small'
  // Barrel groups are drawn as a rack, one circle per 225 L barrel (up to 12).
  const barrelCount = Math.min(
    12,
    Math.max(2, Math.round(vessel.capacityL / 225)),
  )
  const filledBarrels = batch
    ? Math.min(barrelCount, Math.round((barrelCount * fillPercent) / 100))
    : 0

  return (
    <button
      aria-label={
        isEditing
          ? `Move tank ${vessel.name}. Position ${Math.round(
              position.xPercent,
            )} percent across and ${Math.round(position.yPercent)} percent down.`
          : `${vessel.name}, ${stateLabel[state]}${
              behindPlan ? ', fermentation behind plan' : ''
            }`
      }
      aria-pressed={isEditing ? isSelected : undefined}
      className={`map-vessel state-${state} size-${size} ${
        isEditing ? 'editing' : ''
      } ${isSelected ? 'selected' : ''} ${behindPlan ? 'behind-plan' : ''}`}
      onClick={() => {
        if (isEditing) {
          onSelect()
          return
        }
        onOpen()
      }}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={
        {
          '--map-fill': `${fillPercent}%`,
          left: `${position.xPercent}%`,
          top: `${position.yPercent}%`,
        } as CSSProperties
      }
      title={isEditing ? `Move ${vessel.name}` : `Open ${vessel.name}`}
      type="button"
    >
      <span className="map-vessel-status">
        <span className={`state-dot ${state}`} />
        <span>{stateLabel[state]}</span>
        {behindPlan && <b className="map-plan-flag">Behind plan</b>}
      </span>
      {vessel.tankType === 'barrel-group' ? (
        <span className="map-barrel-rack">
          <span
            aria-hidden="true"
            className="map-barrels"
            style={
              {
                '--barrel-columns': Math.min(6, barrelCount),
              } as CSSProperties
            }
          >
            {Array.from({ length: barrelCount }, (_, index) => (
              <i
                className={index < filledBarrels ? 'filled' : undefined}
                key={index}
              />
            ))}
          </span>
          <span className="map-barrel-copy">
            <strong>{vessel.name}</strong>
            <small>
              {batch
                ? `${fillPercent}% full · ${formatVolume(batch.currentVolumeL)}`
                : state === 'ready'
                  ? 'Ready · empty'
                  : 'Cleaning · empty'}
            </small>
          </span>
        </span>
      ) : (
        <span className="map-tank-shell">
          <span className="map-tank-neck" />
          <span className="map-tank-fill" />
          <span className="map-tank-copy">
            <strong>{vessel.name}</strong>
            {batch ? (
              <>
                <small>{fillPercent}% full</small>
                <b>{formatVolume(batch.currentVolumeL)}</b>
              </>
            ) : (
              <>
                <small>{state === 'ready' ? 'Ready' : 'Cleaning'}</small>
                <b>Empty</b>
              </>
            )}
          </span>
        </span>
      )}
      {showDetails && (
        <span className="map-vessel-caption">
          <b>{batch?.number ?? stateLabel[state]}</b>
          <small>
            {batch
              ? `${batch.variety} · ${formatVolume(vessel.capacityL)} ${
                  vessel.tankType === 'barrel-group' ? 'barrels' : 'tank'
                }`
              : `${formatVolume(vessel.capacityL)} · ${
                  state === 'ready' ? 'Available' : 'Sanitation required'
                }`}
          </small>
        </span>
      )}
      {isEditing && (
        <span className="map-drag-handle">
          <Icon name="settings" size={12} />
        </span>
      )}
    </button>
  )
}

function VesselsView({
  batches,
  can,
  onAddVessel,
  onEditVessel,
  onMarkClean,
  onOpenVessel,
  vessels,
}: {
  batches: Batch[]
  can: Permissions
  onAddVessel: () => void
  onEditVessel: (vesselId: string) => void
  onMarkClean: (vesselId: string) => void
  onOpenVessel: (vessel: Vessel) => void
  vessels: Vessel[]
}) {
  const [query, setQuery] = useState('')
  const filtered = vessels.filter((vessel) => {
    const batch = batches.find((item) => item.id === vessel.batchId)
    return `${vessel.name} ${vessel.section} ${batch?.number ?? ''} ${batch?.variety ?? ''}`
      .toLowerCase()
      .includes(query.toLowerCase())
  })

  return (
    <section className="panel table-panel">
      <div className="panel-heading list-heading">
        <div>
          <p>ALL VESSELS</p>
          <h2>{filtered.length} vessels</h2>
        </div>
        <div className="list-tools">
          <label className="search-field">
            <Icon name="search" size={17} />
            <input
              aria-label="Search vessels"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tank, batch, variety..."
              type="search"
              value={query}
            />
          </label>
          {can.manage && (
            <button className="secondary-button" onClick={onAddVessel} type="button">
              <Icon name="plus" size={17} />
              Add tank
            </button>
          )}
        </div>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Vessel</th>
              <th>Status</th>
              <th>Batch</th>
              <th>Variety</th>
              <th>Volume</th>
              <th>Last sanitation</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((vessel) => {
              const batch = batches.find((item) => item.id === vessel.batchId)
              const state = getVesselState(vessel, batches)
              return (
                <tr key={vessel.id} onClick={() => onOpenVessel(vessel)}>
                  <td>
                    <div className="table-primary">
                      <span className={`mini-vessel ${state}`} />
                      <div>
                        <strong>{vessel.name}</strong>
                        <span>{vessel.section}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <StatusPill state={state} />
                  </td>
                  <td>{batch?.number ?? '—'}</td>
                  <td>{batch?.variety ?? '—'}</td>
                  <td>
                    {batch
                      ? `${formatVolume(batch.currentVolumeL)} / ${formatVolume(vessel.capacityL)}`
                      : `0 / ${formatVolume(vessel.capacityL)}`}
                  </td>
                  <td>{formatDate(vessel.lastSanitizedAt)}</td>
                  <td>
                    <div className="row-actions">
                      {can.edit && !vessel.batchId && vessel.cleanliness !== 'clean' && (
                        <button
                          aria-label={`Mark ${vessel.name} as cleaned`}
                          className="row-button"
                          onClick={(event) => {
                            event.stopPropagation()
                            onMarkClean(vessel.id)
                          }}
                          title="Mark as cleaned"
                          type="button"
                        >
                          <Icon name="spark" size={16} />
                        </button>
                      )}
                      {can.manage && (
                        <button
                          aria-label={`Edit ${vessel.name}`}
                          className="row-button"
                          onClick={(event) => {
                            event.stopPropagation()
                            onEditVessel(vessel.id)
                          }}
                          type="button"
                        >
                          <Icon name="settings" size={16} />
                        </button>
                      )}
                      <button
                        aria-label={`Open ${vessel.name}`}
                        className="row-button"
                        onClick={(event) => {
                          event.stopPropagation()
                          onOpenVessel(vessel)
                        }}
                        type="button"
                      >
                        <Icon name="chevron-right" size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function StatusPill({ state }: { state: VesselState }) {
  const labels: Record<VesselState, string> = {
    active: 'Active',
    attention: 'Attention',
    ready: 'Ready',
    'needs-cleaning': 'Needs cleaning',
  }

  return (
    <span className={`status-pill ${state}`}>
      <span />
      {labels[state]}
    </span>
  )
}

function BatchesView({
  batches,
  onOpenBatch,
  vessels,
}: {
  batches: Batch[]
  onOpenBatch: (id: string) => void
  vessels: Vessel[]
}) {
  const [status, setStatus] = useState<'active' | 'finished'>('active')
  const filtered = batches.filter((batch) => batch.status === status)

  return (
    <div className="screen-stack">
      <div className="segmented-control">
        <button
          className={status === 'active' ? 'active' : undefined}
          onClick={() => setStatus('active')}
          type="button"
        >
          Active
          <span>{batches.filter((batch) => batch.status === 'active').length}</span>
        </button>
        <button
          className={status === 'finished' ? 'active' : undefined}
          onClick={() => setStatus('finished')}
          type="button"
        >
          Finished
          <span>
            {batches.filter((batch) => batch.status === 'finished').length}
          </span>
        </button>
      </div>
      <section className="panel table-panel batches-table-panel">
        <div className="panel-heading">
          <div>
            <p>BATCH REGISTER</p>
            <h2>{status === 'active' ? 'Active batches' : 'Finished batches'}</h2>
            <span>
              {filtered.length} records · select a batch number to open
            </span>
          </div>
        </div>
        <div className="table-scroll">
          <table className="batch-register-table">
            <thead>
              <tr>
                <th scope="col">Batch</th>
                <th scope="col">Tank</th>
                <th scope="col">Year</th>
                <th scope="col">Volume</th>
                <th scope="col">Category</th>
                <th scope="col">Variety</th>
                <th scope="col">{status === 'active' ? 'In tank since' : 'Started'}</th>
                <th scope="col" aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((batch) => {
                const vessel = vessels.find((item) => item.id === batch.vesselId)
                return (
                  <tr key={batch.id}>
                    <td>
                      <button
                        className="table-link"
                        onClick={() => onOpenBatch(batch.id)}
                        type="button"
                      >
                        <strong>{batch.number}</strong>
                        <small>{batch.designation}</small>
                      </button>
                    </td>
                    <td>{vessel?.name ?? '—'}</td>
                    <td>{batch.productionYear}</td>
                    <td>{formatVolume(batch.currentVolumeL)}</td>
                    <td>{batch.category}</td>
                    <td>{batch.variety}</td>
                    <td>{formatDate(status === 'active' ? vesselSince(batch) : batch.startedAt)}</td>
                    <td>
                      <button
                        aria-label={`Open ${batch.number}`}
                        className="row-action"
                        onClick={() => onOpenBatch(batch.id)}
                        type="button"
                      >
                        <Icon name="chevron-right" size={15} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function BatchWorkspace({
  analysisDefinitions,
  batch,
  can,
  batches,
  lineage,
  lots,
  now,
  onAddObservation,
  onApplyPlan,
  onOpenAnalysis,
  onOpenBatch,
  onOpenDialog,
  onOpenReport,
  onOpenWorkOrder,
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
  onOpenAnalysis: (metricId: string) => void
  onOpenBatch: (batchId: string) => void
  onOpenDialog: (type: BatchDialogType) => void
  onOpenReport: () => void
  onOpenWorkOrder: (orderId: string) => void
  onStopPlan: (planId: string) => void
  plan?: FermentationPlan
  products: TreatmentProduct[]
  treatmentApplications: TreatmentApplication[]
  vessel?: Vessel
  workOrders: WorkOrder[]
}) {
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
  const statusLabel =
    batch.status === 'active' ? 'Active batch' : 'Finished batch'
  const statusClass = batch.status === 'active' ? 'active' : 'ready'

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
    .filter((order) => order.batchId === batch.id && order.status !== 'cancelled')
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
              batch.status === 'finished' ? 'finished' : ''
            }`}
          >
            <span />
            <strong>{vessel?.name ?? 'ARCHIVE'}</strong>
            <small>{vessel ? `${fillPercent}%` : 'Closed'}</small>
          </div>
          <div className="batch-hero-copy">
            <span className={`status-pill ${statusClass}`}>
              <span />
              {statusLabel}
            </span>
            <h2>{batch.variety}</h2>
            <p>{batch.designation}</p>
            <div className="batch-facts">
              <span>
                <small>Current volume</small>
                <strong>{formatVolume(batch.currentVolumeL)}</strong>
              </span>
              <span>
                <small>Vessel capacity</small>
                <strong>
                  {vessel ? formatVolume(vessel.capacityL) : 'Released'}
                </strong>
              </span>
              <span>
                <small>Production year</small>
                <strong>{batch.productionYear}</strong>
              </span>
              <span>
                <small>{batch.status === 'active' ? 'In tank since' : 'Started'}</small>
                <strong>{formatDate(batch.status === 'active' ? vesselSince(batch) : batch.startedAt)}</strong>
              </span>
            </div>
          </div>
        </div>
        <div className="manual-observation-card">
          <div className="manual-observation-heading">
            <Icon name="flask" size={15} />
            <span>Latest manual entry</span>
          </div>
          <strong>
            {latestDensity?.value?.toFixed(3) ?? '—'}
            <small>SG</small>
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
            <Icon name="settings" size={16} />
            Details
          </button>
        )}
        {can.edit && batch.status === 'active' && (
          <>
            <button onClick={() => onOpenDialog('blend')} type="button">
              <Icon name="batches" size={16} />
              Blend
            </button>
            <button onClick={() => onOpenDialog('rack')} type="button">
              <Icon name="arrow-left" size={16} />
              Rack
            </button>
            <button onClick={() => onOpenDialog('split')} type="button">
              <Icon name="batches" size={16} />
              Split
            </button>
            <button onClick={() => onOpenDialog('volume')} type="button">
              <Icon name="plus" size={16} />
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
                <p>MANUAL OBSERVATIONS</p>
                <h2>Measurements</h2>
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
              {recentEvents.map((event) => (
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
                    <p>{event.detail}</p>
                    <small>
                      {formatDateTime(event.occurredAt)} · {event.actor}
                    </small>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
        <div className="batch-side">
          {(plan || batch.status === 'active') && (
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
                <p>LATEST RESULTS</p>
                <h2>Analysis</h2>
              </div>
              {can.edit && batch.status === 'active' && (
                <button
                  aria-label="Record analysis"
                  className="small-add-button"
                  onClick={onAddObservation}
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
                    {snapshot?.value ?? '—'}
                    {snapshot?.value !== null && snapshot?.value !== undefined && (
                      <small>{definition.unit}</small>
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
                <dt>Category</dt>
                <dd>{batch.category}</dd>
              </div>
              <div>
                <dt>Quality grade</dt>
                <dd>{batch.qualityGrade}</dd>
              </div>
              <div>
                <dt>Starting sugar</dt>
                <dd>{batch.startingSugarBrix} °Bx</dd>
              </div>
              <div>
                <dt>Starting volume</dt>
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
          </section>
          <section className="panel batch-orders-panel">
            <div className="panel-heading">
              <div>
                <p>WORK ORDERS</p>
                <h2>Planned work</h2>
              </div>
              {can.edit && batch.status === 'active' && (
                <button
                  aria-label="New work order for this batch"
                  className="small-add-button"
                  onClick={() => onOpenDialog('work-order')}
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
    </div>
  )
}

function WorkOrdersView({
  can,
  currentUser,
  now,
  onCreate,
  onOpen,
  onToggle,
  orders: allOrders,
}: {
  can: Permissions
  currentUser: CurrentUser
  now: number
  onCreate: () => void
  onOpen: (orderId: string) => void
  onToggle: (orderId: string) => void
  orders: WorkOrder[]
}) {
  const [filter, setFilter] = useState<'all' | WorkOrderStatus>('all')
  const [mineOnly, setMineOnly] = useState(false)
  const statusOf = (order: WorkOrder) => workOrderStatus(order, now)
  const mine = allOrders.filter((order) => isAssignedTo(order, currentUser))
  const orders = mineOnly ? mine : allOrders
  // Cancelled orders have their own view, as in the guide.
  const countFor = (id: 'all' | WorkOrderStatus) =>
    id === 'all'
      ? orders.filter((order) => order.status !== 'cancelled').length
      : orders.filter((order) => statusOf(order) === id).length
  const filtered =
    filter === 'all'
      ? orders.filter((order) => order.status !== 'cancelled')
      : orders.filter((order) => statusOf(order) === filter)

  return (
    <div className="screen-stack">
      <div className="work-order-filters">
        {[
          ['all', 'All'],
          ['open', 'Open'],
          ['due', 'Due today'],
          ['overdue', 'Overdue'],
          ['blocked', 'Cannot proceed'],
          ['done', 'Done'],
          ['cancelled', 'Cancelled'],
        ].map(([id, label]) => (
          <button
            className={filter === id ? 'active' : undefined}
            key={id}
            onClick={() => setFilter(id as typeof filter)}
            type="button"
          >
            {label}
            <span>{countFor(id as 'all' | WorkOrderStatus)}</span>
          </button>
        ))}
        <button
          aria-pressed={mineOnly}
          className={`mine-filter ${mineOnly ? 'active' : ''}`}
          onClick={() => setMineOnly((value) => !value)}
          type="button"
        >
          Assigned to me
          <span>{mine.filter((order) => order.status !== 'done' && order.status !== 'cancelled').length}</span>
        </button>
      </div>
      <section className="panel work-orders-panel">
        <div className="panel-heading list-heading">
          <div>
            <p>ASSIGNED WORK</p>
            <h2>{filtered.length} work orders</h2>
          </div>
          {can.edit && (
            <button className="primary-button" onClick={onCreate} type="button">
              <Icon name="plus" size={17} />
              New work order
            </button>
          )}
        </div>
        <div className="work-order-list">
          {filtered.length === 0 && (
            <p className="empty-list">
              {mineOnly ? 'Nothing is assigned to you here.' : 'No work orders match this filter.'}
            </p>
          )}
          {filtered.map((order) => (
            <article key={order.id}>
              <span className={`order-type-icon ${statusOf(order)}`}>
                <Icon
                  name={
                    order.type === 'Analysis'
                      ? 'flask'
                      : order.type === 'Treatment'
                        ? 'treatment'
                        : order.type === 'Cleaning'
                          ? 'spark'
                          : 'activity'
                  }
                  size={19}
                />
              </span>
              <div className="order-main">
                <div>
                  <span className={`order-status ${statusOf(order)}`}>
                    {workOrderStatusLabel(statusOf(order))}
                  </span>
                  <small>{order.code}</small>
                  {order.planId && <small className="order-plan-tag">Fermentation plan</small>}
                  {order.estimatedMinutes !== undefined && <small>~{order.estimatedMinutes} min</small>}
                </div>
                <button className="order-open" onClick={() => onOpen(order.id)} type="button">
                  {order.name}
                </button>
                <p>{order.target}</p>
                {order.status === 'blocked' && order.blockedReason && (
                  <p className="order-blocked">{order.blockedReason}</p>
                )}
                {order.comment && <p className="order-comment">{order.comment}</p>}
              </div>
              <div className="order-assignee">
                <span>{order.assigneeInitials}</span>
                <div>
                  <small>Assigned to</small>
                  <strong>{order.assignee}</strong>
                </div>
              </div>
              <div className="order-date">
                <small>Scheduled</small>
                <strong>{formatDateTime(order.scheduledAt)}</strong>
              </div>
              {can.edit && order.status !== 'cancelled' && (
                <button
                  aria-label={
                    order.status === 'done'
                      ? `Reopen ${order.name}`
                      : `Complete ${order.name}`
                  }
                  className="work-order-toggle"
                  onClick={() => onToggle(order.id)}
                  type="button"
                >
                  <Icon
                    name={order.status === 'done' ? 'activity' : 'check'}
                    size={16}
                  />
                  {order.status === 'done' ? 'Reopen' : 'Done'}
                </button>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

function TreatmentsView({
  applications,
  batches,
  can,
  lots,
  movements,
  onOpenLot,
  onReceiveLot,
}: {
  applications: TreatmentApplication[]
  batches: Batch[]
  can: Permissions
  lots: InventoryLot[]
  movements: InventoryMovement[]
  onOpenLot: (lotId: string) => void
  onReceiveLot: () => void
}) {
  const [referenceNow] = useState(() => Date.now())
  const sixtyDaysFromNow = referenceNow + 60 * 24 * 60 * 60 * 1000
  const expiringSoon = lots.filter(
    (lot) =>
      new Date(lot.expiresAt).getTime() <= sixtyDaysFromNow &&
      new Date(lot.expiresAt).getTime() >= referenceNow,
  ).length

  return (
    <div className="screen-stack">
      <section className="inventory-summary">
        <article>
          <span>Active lots</span>
          <strong>{lots.length}</strong>
          <p>Across {new Set(lots.map((lot) => lot.product)).size} products</p>
        </article>
        <article>
          <span>Low stock</span>
          <strong>{lots.filter((lot) => lot.currentQuantity <= lot.lowStockAt).length}</strong>
          <p>Review before the next treatment</p>
        </article>
        <article>
          <span>Expiring soon</span>
          <strong>{expiringSoon}</strong>
          <p>Within the next 60 days</p>
        </article>
        <article>
          <span>Movement records</span>
          <strong>{movements.length}</strong>
          <p>Receipts and applications</p>
        </article>
      </section>
      <section className="panel inventory-panel">
        <div className="panel-heading list-heading">
          <div>
            <p>PRODUCT LOTS</p>
            <h2>Inventory and traceability</h2>
          </div>
          {can.edit && (
            <button className="primary-button" onClick={onReceiveLot} type="button">
              <Icon name="plus" size={17} />
              Receive lot
            </button>
          )}
        </div>
        <div className="table-scroll">
          <table className="inventory-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Producer</th>
                <th scope="col">Lot</th>
                <th scope="col">Stock</th>
                <th scope="col">Expires</th>
                <th scope="col">Batches</th>
                <th scope="col">Status</th>
                <th scope="col" aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {lots.map((lot) => {
                const percent = Math.round(
                  (lot.currentQuantity / lot.startingQuantity) * 100,
                )
                const isLow = lot.currentQuantity <= lot.lowStockAt
                const affectedBatchIds = new Set(
                  applications
                    .filter((application) => application.lotId === lot.id)
                    .map((application) => application.batchId),
                )
                return (
                  <tr key={lot.id} onClick={() => onOpenLot(lot.id)}>
                    <td>
                      <span className="product-cell">
                        <span className="product-mark">
                          <Icon name="treatment" size={17} />
                        </span>
                        <strong>{lot.product}</strong>
                      </span>
                    </td>
                    <td>{lot.producer}</td>
                    <td>{lot.lotNumber}</td>
                    <td>
                      <div className="table-stock">
                        <span>
                          <i style={{ width: `${percent}%` }} />
                        </span>
                        <small>
                          {lot.currentQuantity.toLocaleString()} {lot.unit} /{' '}
                          {lot.startingQuantity.toLocaleString()} {lot.unit}
                        </small>
                      </div>
                    </td>
                    <td>{formatDate(lot.expiresAt)}</td>
                    <td>
                      {affectedBatchIds.size
                        ? Array.from(affectedBatchIds)
                            .map(
                              (batchId) =>
                                batches.find((batch) => batch.id === batchId)
                                  ?.number ?? 'Unknown',
                            )
                            .join(', ')
                        : '—'}
                    </td>
                    <td>
                      <span className={`stock-label ${isLow ? 'low' : ''}`}>
                        {isLow ? 'Low stock' : 'In stock'}
                      </span>
                    </td>
                    <td>
                      <button
                        aria-label={`View batches affected by ${lot.lotNumber}`}
                        className="row-action"
                        onClick={(event) => {
                          event.stopPropagation()
                          onOpenLot(lot.id)
                        }}
                        type="button"
                      >
                        <Icon name="chevron-right" size={15} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function SettingsView({
  analysisDefinitions,
  can,
  categories,
  cellars,
  membersPanel,
  mode,
  onAddAnalysisDefinition,
  onAddCategory,
  onAddCellar,
  onUpdateCategory,
  onUpdateCellar,
  onUpdateVariety,
  onAddProduct,
  onAddVariety,
  onBackup,
  onEditPlanTemplate,
  onReset,
  onToggleAnalysisDefinition,
  onToggleCategory,
  onTogglePlanTemplate,
  onToggleProduct,
  onToggleVariety,
  planTemplates,
  products,
  varieties,
}: {
  analysisDefinitions: AnalysisDefinition[]
  can: Permissions
  categories: CategoryDefinition[]
  cellars: Cellar[]
  membersPanel?: ReactNode
  mode: 'demo' | 'cloud'
  onAddAnalysisDefinition: (definition: AnalysisDefinition) => void
  onAddCategory: (category: CategoryDefinition) => void
  onAddCellar: (cellar: Cellar) => void
  onUpdateCellar: (cellar: Cellar) => void
  onUpdateCategory: (category: CategoryDefinition) => void
  onUpdateVariety: (variety: VarietyDefinition) => void
  onAddProduct: (product: TreatmentProduct) => void
  onAddVariety: (variety: VarietyDefinition) => void
  onBackup: () => void
  onEditPlanTemplate: (templateId?: string) => void
  onReset?: () => void
  onToggleAnalysisDefinition: (id: string) => void
  onToggleCategory: (id: string) => void
  onTogglePlanTemplate: (id: string) => void
  onToggleProduct: (id: string) => void
  onToggleVariety: (id: string) => void
  planTemplates: FermentationPlanTemplate[]
  products: TreatmentProduct[]
  varieties: VarietyDefinition[]
}) {
  const [cellarName, setCellarName] = useState('')
  const [cellarLocation, setCellarLocation] = useState('')
  const [categoryName, setCategoryName] = useState('')
  const [categoryAbbreviation, setCategoryAbbreviation] = useState('')
  const [varietyName, setVarietyName] = useState('')
  const [varietyCategoryId, setVarietyCategoryId] = useState(
    () => categories.find((item) => item.active)?.id ?? categories[0]?.id ?? '',
  )
  const [editingCellarId, setEditingCellarId] = useState<string | null>(null)
  const [cellarDraft, setCellarDraft] = useState({ name: '', description: '' })
  const [varietyAbbreviation, setVarietyAbbreviation] = useState('')
  const [analysisName, setAnalysisName] = useState('')
  const [analysisAbbreviation, setAnalysisAbbreviation] = useState('')
  const [analysisUnit, setAnalysisUnit] = useState('')
  const [analysisGroup, setAnalysisGroup] =
    useState<AnalysisDefinition['group']>('analysis')
  const [analysisDecimals, setAnalysisDecimals] = useState('2')
  const [analysisDefault, setAnalysisDefault] = useState('')
  const [productName, setProductName] = useState('')
  const [productProducer, setProductProducer] = useState('')
  const [productDosage, setProductDosage] = useState('10')
  const [productDosageUnit, setProductDosageUnit] =
    useState<TreatmentProduct['dosageUnit']>('g/hL')
  const [productInventoryUnit, setProductInventoryUnit] =
    useState<TreatmentProduct['inventoryUnit']>('kg')
  const [error, setError] = useState<string | null>(null)

  const ensureUnique = (
    value: string,
    existing: string[],
    label: string,
  ) => {
    const normalized = value.trim().toLocaleLowerCase()
    if (!normalized) {
      setError(`Enter a ${label}.`)
      return false
    }
    if (existing.some((item) => item.toLocaleLowerCase() === normalized)) {
      setError(`That ${label} already exists.`)
      return false
    }
    setError(null)
    return true
  }

  return (
    <div className="admin-stack">
      {membersPanel}
      {!can.manage && (
        <p className="admin-readonly-note" role="note">
          Only owners can change these settings.
        </p>
      )}
      {error && <p className="form-error admin-error">{error}</p>}
      <fieldset className="admin-fieldset" disabled={!can.manage}>

      <AdminSection
        copy="Create the physical cellar destinations used by tanks and maps."
        title="Cellars"
      >
        <div className="definition-list">
          {cellars.map((cellar) =>
            editingCellarId === cellar.id ? (
              <form
                className="inline-admin-form definition-edit"
                key={cellar.id}
                onSubmit={(event) => {
                  event.preventDefault()
                  const name = cellarDraft.name.trim()
                  if (
                    !ensureUnique(
                      name,
                      cellars.filter((item) => item.id !== cellar.id).map((item) => item.name),
                      'cellar name',
                    )
                  ) {
                    return
                  }
                  onUpdateCellar({
                    ...cellar,
                    name,
                    description: cellarDraft.description.trim() || 'Location not specified',
                  })
                  setEditingCellarId(null)
                }}
              >
                <input
                  aria-label="Cellar name"
                  onChange={(event) => setCellarDraft((current) => ({ ...current, name: event.target.value }))}
                  value={cellarDraft.name}
                />
                <input
                  aria-label="Location"
                  onChange={(event) =>
                    setCellarDraft((current) => ({ ...current, description: event.target.value }))
                  }
                  value={cellarDraft.description}
                />
                <div className="definition-edit-actions">
                  <button className="definition-toggle" onClick={() => setEditingCellarId(null)} type="button">
                    Cancel
                  </button>
                  <button className="primary-button" type="submit">
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <article key={cellar.id}>
                <div>
                  <strong>{cellar.name}</strong>
                  <span>{cellar.description}</span>
                </div>
                <button
                  className="definition-toggle"
                  onClick={() => {
                    setEditingCellarId(cellar.id)
                    setCellarDraft({ name: cellar.name, description: cellar.description })
                  }}
                  type="button"
                >
                  Edit
                </button>
              </article>
            ),
          )}
        </div>
        <form
          className="inline-admin-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (
              !ensureUnique(
                cellarName,
                cellars.map((item) => item.name),
                'cellar name',
              )
            ) {
              return
            }
            onAddCellar({
              id: `${slugify(cellarName)}-${Date.now()}`,
              name: cellarName.trim(),
              description:
                cellarLocation.trim() || 'Location not specified',
            })
            setCellarName('')
            setCellarLocation('')
          }}
        >
          <input
            onChange={(event) => setCellarName(event.target.value)}
            placeholder="Cellar name"
            value={cellarName}
          />
          <input
            onChange={(event) => setCellarLocation(event.target.value)}
            placeholder="Location"
            value={cellarLocation}
          />
          <button className="primary-button" type="submit">
            Add cellar
          </button>
        </form>
      </AdminSection>

      <AdminSection
        copy="Maintain the category and variety choices used when starting batches."
        title="Wine definitions"
      >
        <div className="admin-columns">
          <DefinitionEditor
            abbreviation={categoryAbbreviation}
            items={categories}
            name={categoryName}
            onAbbreviationChange={setCategoryAbbreviation}
            onNameChange={setCategoryName}
            onSubmit={() => {
              if (
                !ensureUnique(
                  categoryName,
                  categories.map((item) => item.name),
                  'category',
                )
              ) {
                return
              }
              onAddCategory({
                id: `${slugify(categoryName)}-${Date.now()}`,
                name: categoryName.trim(),
                abbreviation:
                  categoryAbbreviation.trim().toUpperCase() ||
                  categoryName.trim().slice(0, 3).toUpperCase(),
                active: true,
              })
              setCategoryName('')
              setCategoryAbbreviation('')
            }}
            onToggle={onToggleCategory}
            onUpdate={(item) => {
              if (
                !ensureUnique(
                  item.name,
                  categories.filter((other) => other.id !== item.id).map((other) => other.name),
                  'category',
                )
              ) {
                return false
              }
              onUpdateCategory(item as CategoryDefinition)
              return true
            }}
            itemLabel="category"
            title="Categories"
          />
          <DefinitionEditor
            abbreviation={varietyAbbreviation}
            items={varieties}
            name={varietyName}
            onAbbreviationChange={setVarietyAbbreviation}
            onNameChange={setVarietyName}
            onSubmit={() => {
              if (
                !ensureUnique(
                  varietyName,
                  varieties.map((item) => item.name),
                  'variety',
                )
              ) {
                return
              }
              onAddVariety({
                id: `${slugify(varietyName)}-${Date.now()}`,
                name: varietyName.trim(),
                categoryId: varietyCategoryId || categories[0]?.id || 'category-other',
                abbreviation:
                  varietyAbbreviation.trim().toUpperCase() ||
                  varietyName.trim().slice(0, 3).toUpperCase(),
                active: true,
              })
              setVarietyName('')
              setVarietyAbbreviation('')
            }}
            categories={categories}
            categoryId={varietyCategoryId}
            onCategoryChange={setVarietyCategoryId}
            onToggle={onToggleVariety}
            onUpdate={(item) => {
              if (
                !ensureUnique(
                  item.name,
                  varieties.filter((other) => other.id !== item.id).map((other) => other.name),
                  'variety',
                )
              ) {
                return false
              }
              onUpdateVariety(item as VarietyDefinition)
              return true
            }}
            itemLabel="variety"
            title="Varieties"
          />
        </div>
      </AdminSection>

      <AdminSection
        copy="Define every measurement shown in the batch analysis panel."
        title="Analysis definitions"
      >
        <div className="definition-list compact">
          {analysisDefinitions.map((definition) => (
            <article key={definition.id}>
              <div>
                <strong>
                  {definition.abbreviation} · {definition.name}
                </strong>
                <span>
                  {definition.group} · {definition.unit || 'unitless'} ·{' '}
                  {definition.decimals} decimals
                </span>
              </div>
              <button
                className="definition-toggle"
                onClick={() => onToggleAnalysisDefinition(definition.id)}
                type="button"
              >
                {definition.hidden ? 'Show' : 'Hide'}
              </button>
            </article>
          ))}
        </div>
        <form
          className="analysis-definition-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (
              !ensureUnique(
                analysisName,
                analysisDefinitions.map((item) => item.name),
                'analysis definition',
              )
            ) {
              return
            }
            onAddAnalysisDefinition({
              id: `${slugify(analysisName)}-${Date.now()}`,
              name: analysisName.trim(),
              abbreviation:
                analysisAbbreviation.trim() ||
                analysisName.trim().slice(0, 4),
              unit: analysisUnit.trim(),
              group: analysisGroup,
              decimals: Math.max(0, Number(analysisDecimals) || 0),
              defaultValue:
                analysisDefault.trim() === ''
                  ? null
                  : Number(analysisDefault),
              hidden: false,
            })
            setAnalysisName('')
            setAnalysisAbbreviation('')
            setAnalysisUnit('')
            setAnalysisDefault('')
          }}
        >
          <input
            onChange={(event) => setAnalysisName(event.target.value)}
            placeholder="Name"
            value={analysisName}
          />
          <input
            onChange={(event) => setAnalysisAbbreviation(event.target.value)}
            placeholder="Abbreviation"
            value={analysisAbbreviation}
          />
          <input
            onChange={(event) => setAnalysisUnit(event.target.value)}
            placeholder="Unit"
            value={analysisUnit}
          />
          <select
            onChange={(event) =>
              setAnalysisGroup(
                event.target.value as AnalysisDefinition['group'],
              )
            }
            value={analysisGroup}
          >
            <option value="measurement">Measurement</option>
            <option value="analysis">Analysis</option>
          </select>
          <input
            min="0"
            onChange={(event) => setAnalysisDecimals(event.target.value)}
            placeholder="Decimals"
            type="number"
            value={analysisDecimals}
          />
          <input
            onChange={(event) => setAnalysisDefault(event.target.value)}
            placeholder="Default value"
            step="any"
            type="number"
            value={analysisDefault}
          />
          <button className="primary-button" type="submit">
            Add analysis
          </button>
        </form>
      </AdminSection>

      <AdminSection
        copy="Treatment products define dosage units independently from supplier lots."
        title="Treatment products"
      >
        <div className="definition-list compact">
          {products.map((product) => (
            <article key={product.id}>
              <div>
                <strong>{product.name}</strong>
                <span>
                  {product.producer} · {product.standardDosage}{' '}
                  {product.dosageUnit}
                </span>
              </div>
              <button
                className="definition-toggle"
                onClick={() => onToggleProduct(product.id)}
                type="button"
              >
                {product.active ? 'Disable' : 'Enable'}
              </button>
            </article>
          ))}
        </div>
        <form
          className="analysis-definition-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (
              !ensureUnique(
                productName,
                products.map((item) => item.name),
                'treatment product',
              )
            ) {
              return
            }
            onAddProduct({
              id: `${slugify(productName)}-${Date.now()}`,
              name: productName.trim(),
              type: 'Winemaking treatment',
              producer: productProducer.trim() || 'Unspecified producer',
              standardDosage: Number(productDosage),
              dosageUnit: productDosageUnit,
              inventoryUnit: productInventoryUnit,
              active: true,
            })
            setProductName('')
            setProductProducer('')
            setProductDosage('10')
          }}
        >
          <input
            onChange={(event) => setProductName(event.target.value)}
            placeholder="Product name"
            value={productName}
          />
          <input
            onChange={(event) => setProductProducer(event.target.value)}
            placeholder="Producer"
            value={productProducer}
          />
          <input
            min="0.01"
            onChange={(event) => setProductDosage(event.target.value)}
            step="any"
            type="number"
            value={productDosage}
          />
          <select
            onChange={(event) =>
              setProductDosageUnit(
                event.target.value as TreatmentProduct['dosageUnit'],
              )
            }
            value={productDosageUnit}
          >
            <option>g/hL</option>
            <option>mL/hL</option>
          </select>
          <select
            onChange={(event) =>
              setProductInventoryUnit(
                event.target.value as TreatmentProduct['inventoryUnit'],
              )
            }
            value={productInventoryUnit}
          >
            <option>kg</option>
            <option>g</option>
            <option>L</option>
          </select>
          <button className="primary-button" type="submit">
            Add product
          </button>
        </form>
      </AdminSection>

      <AdminSection
        copy="Stages by density with a target temperature, planned additions, and instructions. Applying a plan to a batch copies the template."
        title="Fermentation plans"
      >
        <PlanTemplateList
          onEdit={(templateId) => onEditPlanTemplate(templateId)}
          onToggle={onTogglePlanTemplate}
          products={products}
          templates={planTemplates}
        />
        <div className="data-actions">
          <button
            className="primary-button"
            onClick={() => onEditPlanTemplate()}
            type="button"
          >
            <Icon name="plus" size={16} />
            New plan template
          </button>
        </div>
      </AdminSection>

      </fieldset>

      <AdminSection
        copy={
          mode === 'demo'
            ? 'All records in the demo are saved in this browser only.'
            : 'Records are stored in the shared winery. Download a copy any time.'
        }
        title={mode === 'demo' ? 'Local data' : 'Your data'}
      >
        <div className="data-actions">
          <button className="secondary-button" onClick={onBackup} type="button">
            <Icon name="download" size={16} />
            Download JSON backup
          </button>
          {onReset && (
            <button className="danger-button" onClick={onReset} type="button">
              Reset demo data
            </button>
          )}
        </div>
      </AdminSection>
    </div>
  )
}

function AdminSection({
  children,
  copy,
  title,
}: {
  children: ReactNode
  copy: string
  title: string
}) {
  return (
    <section className="panel admin-section">
      <div className="panel-heading">
        <div>
          <p>ADMINISTRATION</p>
          <h2>{title}</h2>
          <span>{copy}</span>
        </div>
      </div>
      {children}
    </section>
  )
}

function DefinitionEditor({
  abbreviation,
  categories,
  categoryId,
  items,
  name,
  onAbbreviationChange,
  onCategoryChange,
  onNameChange,
  onSubmit,
  onToggle,
  onUpdate,
  itemLabel,
  title,
}: {
  abbreviation: string
  /** Varieties belong to a category; categories don't. */
  categories?: CategoryDefinition[]
  categoryId?: string
  items: Array<CategoryDefinition | VarietyDefinition>
  name: string
  onAbbreviationChange: (value: string) => void
  onCategoryChange?: (value: string) => void
  onNameChange: (value: string) => void
  onSubmit: () => void
  onToggle: (id: string) => void
  /** Returns false when the change was refused. */
  onUpdate: (item: CategoryDefinition | VarietyDefinition) => boolean
  /** Singular, lower-case name of one item, such as "variety". */
  itemLabel: string
  title: string
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState({ name: '', abbreviation: '', categoryId: '' })
  const categoryName = (id: string) => categories?.find((item) => item.id === id)?.name ?? 'No category'
  const categorySelect = (value: string, onChange: (next: string) => void) => (
    <select aria-label="Category" onChange={(event) => onChange(event.target.value)} value={value}>
      {categories?.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </select>
  )

  return (
    <div className="definition-editor">
      <h3>{title}</h3>
      <div className="definition-list compact">
        {items.map((item) =>
          editingId === item.id ? (
            <form
              className={`inline-admin-form compact definition-edit${categories ? ' with-category' : ''}`}
              key={item.id}
              onSubmit={(event) => {
                event.preventDefault()
                const next = {
                  ...item,
                  name: draft.name.trim(),
                  abbreviation: draft.abbreviation.trim().toUpperCase() || draft.name.trim().slice(0, 3).toUpperCase(),
                  ...(categories ? { categoryId: draft.categoryId } : {}),
                }
                if (onUpdate(next)) setEditingId(null)
              }}
            >
              <input
                aria-label="Name"
                onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                value={draft.name}
              />
              <input
                aria-label="Abbreviation"
                maxLength={8}
                onChange={(event) => setDraft((current) => ({ ...current, abbreviation: event.target.value }))}
                value={draft.abbreviation}
              />
              {categories &&
                categorySelect(draft.categoryId, (next) => setDraft((current) => ({ ...current, categoryId: next })))}
              <div className="definition-edit-actions">
                <button className="definition-toggle" onClick={() => setEditingId(null)} type="button">
                  Cancel
                </button>
                <button className="primary-button" type="submit">
                  Save
                </button>
              </div>
            </form>
          ) : (
            <article key={item.id}>
              <div>
                <strong>{item.name}</strong>
                <span>
                  {item.abbreviation}
                  {'categoryId' in item && categories ? ` · ${categoryName(item.categoryId)}` : ''}
                </span>
              </div>
              <div className="definition-row-actions">
                <button
                  className="definition-toggle"
                  onClick={() => {
                    setEditingId(item.id)
                    setDraft({
                      name: item.name,
                      abbreviation: item.abbreviation,
                      categoryId: 'categoryId' in item ? item.categoryId : '',
                    })
                  }}
                  type="button"
                >
                  Edit
                </button>
                <button className="definition-toggle" onClick={() => onToggle(item.id)} type="button">
                  {item.active ? 'Disable' : 'Enable'}
                </button>
              </div>
            </article>
          ),
        )}
      </div>
      <form
        className={`inline-admin-form compact${categories ? ' with-category' : ''}`}
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <input
          onChange={(event) => onNameChange(event.target.value)}
          placeholder={`New ${itemLabel}`}
          value={name}
        />
        <input
          maxLength={8}
          onChange={(event) => onAbbreviationChange(event.target.value)}
          placeholder="Abbrev."
          value={abbreviation}
        />
        {categories && onCategoryChange && categorySelect(categoryId ?? '', onCategoryChange)}
        <button className="primary-button" type="submit">
          Add
        </button>
      </form>
    </div>
  )
}

function StartBatchModal({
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

function ObservationModal({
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

function BatchOperationModal({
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

function VesselModal({
  cellars,
  onClose,
  onDelete,
  onSubmit,
  selectedCellarId,
  vessel,
}: {
  cellars: Cellar[]
  onClose: () => void
  onDelete: (vesselId: string) => string | null
  onSubmit: (draft: VesselDraft, vesselId?: string) => string | null
  selectedCellarId: string
  vessel?: Vessel
}) {
  const [cellarId, setCellarId] = useState(
    vessel?.cellarId ?? selectedCellarId,
  )
  const [name, setName] = useState(vessel?.name ?? '')
  const [description, setDescription] = useState(vessel?.description ?? '')
  const [section, setSection] = useState(vessel?.section ?? 'North row')
  const [capacity, setCapacity] = useState(
    vessel?.capacityL.toString() ?? '5000',
  )
  const [tankType, setTankType] = useState<Vessel['tankType']>(
    vessel?.tankType ?? 'standard',
  )
  const [cleanliness, setCleanliness] = useState<Vessel['cleanliness']>(
    vessel?.cleanliness ?? 'clean',
  )
  const [lastSanitizedAt, setLastSanitizedAt] = useState(() =>
    localDateTimeValue(
      vessel ? new Date(vessel.lastSanitizedAt) : new Date(),
    ),
  )
  const [error, setError] = useState<string | null>(null)

  return (
    <ModalFrame
      eyebrow={vessel ? vessel.name : 'CELLAR CONFIGURATION'}
      onClose={onClose}
      title={vessel ? 'Edit tank' : 'Add tank'}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setError(
            onSubmit(
              {
                cellarId,
                name,
                description,
                section,
                capacityL: Number(capacity),
                tankType,
                cleanliness,
                lastSanitizedAt: new Date(lastSanitizedAt).toISOString(),
              },
              vessel?.id,
            ),
          )
        }}
      >
        <div className="form-grid">
          <label>
            <span>Cellar</span>
            <select
              onChange={(event) => setCellarId(event.target.value)}
              value={cellarId}
            >
              {cellars.map((cellar) => (
                <option key={cellar.id} value={cellar.id}>
                  {cellar.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Tank number / name</span>
            <input
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
          <label>
            <span>Description</span>
            <input
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Stainless variable-capacity tank"
              value={description}
            />
          </label>
          <label>
            <span>Map section</span>
            <input
              onChange={(event) => setSection(event.target.value)}
              value={section}
            />
          </label>
          <label>
            <span>Capacity</span>
            <div className="input-suffix">
              <input
                min="1"
                onChange={(event) => setCapacity(event.target.value)}
                required
                type="number"
                value={capacity}
              />
              <b>L</b>
            </div>
          </label>
          <label>
            <span>Tank type</span>
            <select
              onChange={(event) =>
                setTankType(event.target.value as Vessel['tankType'])
              }
              value={tankType}
            >
              <option value="standard">Standard</option>
              <option value="small">Small lot</option>
              <option value="barrel-group">Barrel group</option>
            </select>
          </label>
          <label>
            <span>Sanitation state</span>
            <select
              onChange={(event) =>
                setCleanliness(
                  event.target.value as Vessel['cleanliness'],
                )
              }
              value={cleanliness}
            >
              <option value="clean">Clean</option>
              <option value="needs-cleaning">Needs cleaning</option>
            </select>
          </label>
          <label>
            <span>Last sanitized</span>
            <input
              onChange={(event) => setLastSanitizedAt(event.target.value)}
              required
              type="datetime-local"
              value={lastSanitizedAt}
            />
          </label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer split-footer">
          {vessel && (
            <button
              className="danger-button"
              onClick={() => setError(onDelete(vessel.id))}
              type="button"
            >
              Delete tank
            </button>
          )}
          <span />
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" type="submit">
            Save tank
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

function ReceiveLotModal({
  onClose,
  onSubmit,
  products,
}: {
  onClose: () => void
  onSubmit: (draft: InventoryLotDraft) => string | null
  products: TreatmentProduct[]
}) {
  const activeProducts = products.filter((product) => product.active)
  const [productId, setProductId] = useState(activeProducts[0]?.id ?? '')
  const [lotNumber, setLotNumber] = useState('')
  const [quantity, setQuantity] = useState('10')
  const [lowStockAt, setLowStockAt] = useState('2')
  const [receivedAt, setReceivedAt] = useState(localDateTimeValue())
  const [expiresAt, setExpiresAt] = useState(() =>
    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10),
  )
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const product = products.find((item) => item.id === productId)

  return (
    <ModalFrame
      eyebrow="TREATMENT INVENTORY"
      onClose={onClose}
      title="Receive supplier lot"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setError(
            onSubmit({
              productId,
              lotNumber,
              startingQuantity: Number(quantity),
              lowStockAt: Number(lowStockAt),
              receivedAt: new Date(receivedAt).toISOString(),
              expiresAt: new Date(`${expiresAt}T12:00:00`).toISOString(),
              comment: comment.trim() || undefined,
            }),
          )
        }}
      >
        <div className="form-stack">
          <label>
            <span>Product</span>
            <select
              onChange={(event) => setProductId(event.target.value)}
              value={productId}
            >
              {activeProducts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.producer}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Supplier lot number</span>
            <input
              onChange={(event) => setLotNumber(event.target.value)}
              required
              value={lotNumber}
            />
          </label>
          <div className="form-grid">
            <label>
              <span>Received quantity</span>
              <div className="input-suffix">
                <input
                  min="0.001"
                  onChange={(event) => setQuantity(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={quantity}
                />
                <b>{product?.inventoryUnit ?? ''}</b>
              </div>
            </label>
            <label>
              <span>Low-stock threshold</span>
              <div className="input-suffix">
                <input
                  min="0"
                  onChange={(event) => setLowStockAt(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={lowStockAt}
                />
                <b>{product?.inventoryUnit ?? ''}</b>
              </div>
            </label>
            <label>
              <span>Received at</span>
              <input
                onChange={(event) => setReceivedAt(event.target.value)}
                required
                type="datetime-local"
                value={receivedAt}
              />
            </label>
            <label>
              <span>Expires</span>
              <input
                onChange={(event) => setExpiresAt(event.target.value)}
                required
                type="date"
                value={expiresAt}
              />
            </label>
          </div>
          <label>
            <span>Comment</span>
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
          <button className="primary-button" type="submit">
            Receive lot
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

function AnalysisHistoryModal({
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

function LotDetailModal({
  applications,
  batches,
  lot,
  movements,
  onClose,
  onOpenBatch,
}: {
  applications: TreatmentApplication[]
  batches: Batch[]
  lot?: InventoryLot
  movements: InventoryMovement[]
  onClose: () => void
  onOpenBatch: (batchId: string) => void
}) {
  if (!lot) {
    return (
      <ModalFrame
        eyebrow="TRACEABILITY"
        onClose={onClose}
        title="Lot unavailable"
      >
        <p className="empty-modal-copy">
          This inventory lot no longer exists.
        </p>
      </ModalFrame>
    )
  }
  const lotApplications = applications
    .filter((application) => application.lotId === lot.id)
    .sort(
      (left, right) =>
        new Date(right.appliedAt).getTime() -
        new Date(left.appliedAt).getTime(),
    )
  const lotMovements = movements
    .filter((movement) => movement.lotId === lot.id)
    .sort(
      (left, right) =>
        new Date(right.occurredAt).getTime() -
        new Date(left.occurredAt).getTime(),
    )

  return (
    <ModalFrame
      eyebrow={`${lot.product} · ${lot.lotNumber}`}
      onClose={onClose}
      title="Lot traceability"
      wide
    >
      <div className="lot-summary">
        <span>
          <small>Available stock</small>
          <strong>
            {lot.currentQuantity.toLocaleString()} {lot.unit}
          </strong>
        </span>
        <span>
          <small>Received</small>
          <strong>
            {formatDate(lot.receivedAt)} · {lot.startingQuantity.toLocaleString()} {lot.unit}
          </strong>
        </span>
        <span>
          <small>Expires</small>
          <strong>{formatDate(lot.expiresAt)}</strong>
        </span>
        <span>
          <small>Producer</small>
          <strong>{lot.producer || '—'}</strong>
        </span>
        <span>
          <small>Affected batches</small>
          <strong>
            {new Set(lotApplications.map((item) => item.batchId)).size}
          </strong>
        </span>
      </div>
      {lot.comment && <p className="lot-comment">{lot.comment}</p>}
      <div className="modal-toolbar">
        <span>{lotMovements.length} inventory movements</span>
        <button
          className="secondary-button"
          onClick={() =>
            downloadCsv(
              `${lot.lotNumber}-traceability.csv`,
              lotMovements.map((movement) => {
                const batch = movement.batchId
                  ? batches.find((item) => item.id === movement.batchId)
                  : undefined
                return {
                  Date: movement.occurredAt,
                  Kind: movement.kind,
                  Quantity: movement.quantity,
                  Unit: lot.unit,
                  Batch: batch?.number ?? '',
                  Category: batch?.category ?? '',
                  Variety: batch?.variety ?? '',
                  Actor: movement.actor,
                  Comment: movement.comment ?? '',
                }
              }),
            )
          }
          type="button"
        >
          <Icon name="download" size={16} />
          Export recall CSV
        </button>
      </div>
      <div className="table-scroll modal-table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Movement</th>
              <th>Quantity</th>
              <th>Batch</th>
              <th>Category</th>
              <th>Variety</th>
              <th>Actor</th>
            </tr>
          </thead>
          <tbody>
            {lotMovements.map((movement) => {
              const batch = movement.batchId
                ? batches.find((item) => item.id === movement.batchId)
                : undefined
              return (
                <tr key={movement.id}>
                  <td>{formatDateTime(movement.occurredAt)}</td>
                  <td>{movement.kind}</td>
                  <td>
                    {movement.quantity > 0 ? '+' : ''}
                    {movement.quantity.toLocaleString()} {lot.unit}
                  </td>
                  <td>
                    {batch ? (
                      <button className="table-link" onClick={() => onOpenBatch(batch.id)} type="button">
                        {batch.number}
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{batch?.category ?? '—'}</td>
                  <td>{batch?.variety ?? '—'}</td>
                  <td>{movement.actor}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </ModalFrame>
  )
}

const MODE_KEY = 'winerywatcher.mode'
const DEMO_ACTOR = 'Emma Pinnell'
const cloudConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
)
const CloudApp = lazy(() => import('./cloud/CloudApp'))

type AppMode = 'demo' | 'cloud'

/** An invite link (#join=<token>) opens the shared-winery sign-in. */
function initialMode(): AppMode {
  const match = window.location.hash.match(/^#join=([0-9a-f]{48})$/i)
  if (match) {
    sessionStorage.setItem(JOIN_TOKEN_KEY, match[1].toLowerCase())
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    if (cloudConfigured) {
      localStorage.setItem(MODE_KEY, 'cloud')
      return 'cloud'
    }
  }
  return cloudConfigured && localStorage.getItem(MODE_KEY) === 'cloud' ? 'cloud' : 'demo'
}

function DemoApp({ onSignIn }: { onSignIn?: () => void }) {
  const data = useLocalWinery()
  useEffect(() => {
    setActorName(DEMO_ACTOR)
  }, [])
  return (
    <Workspace
      data={data}
      mode="demo"
      onSignIn={onSignIn}
      storagePrefix="winerywatcher.v3"
      wineryName="Juniper Ridge"
      winerySubtitle="Willamette Valley"
    />
  )
}

export default function App() {
  const [mode, setMode] = useState<AppMode>(initialMode)
  const choose = (next: AppMode) => {
    localStorage.setItem(MODE_KEY, next)
    setMode(next)
  }

  if (mode === 'cloud') {
    return (
      <Suspense fallback={<FullScreenMessage title="Opening WineryWatcher…" />}>
        <CloudApp onExitToDemo={() => choose('demo')} />
      </Suspense>
    )
  }
  return <DemoApp onSignIn={cloudConfigured ? () => choose('cloud') : undefined} />
}
