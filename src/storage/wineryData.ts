import {
  initialAnalysisDefinitions,
  initialBatches,
  initialCategories,
  initialCellarLayout,
  initialCellarSections,
  initialCellars,
  initialFermentationPlans,
  initialInventoryLots,
  initialInventoryMovements,
  initialLineage,
  initialListItems,
  initialPlanTemplates,
  initialQualityGrades,
  initialSanitationRecords,
  initialSettings,
  initialTreatmentApplications,
  initialTreatmentProducts,
  initialVarieties,
  initialVessels,
  initialWorkOrderTemplates,
  initialWorkOrders,
} from './sampleData'
import type {
  AnalysisDefinition,
  Batch,
  BatchLineage,
  CategoryDefinition,
  Cellar,
  CellarLayoutPosition,
  CellarSection,
  FermentationPlan,
  FermentationPlanTemplate,
  InventoryLot,
  InventoryMovement,
  ListItem,
  QualityGradeDefinition,
  SanitationRecord,
  TreatmentApplication,
  TreatmentProduct,
  VarietyDefinition,
  Vessel,
  WinerySettings,
  WorkOrder,
  WorkOrderTemplate,
} from '../domain/types'
import type { Dispatch, SetStateAction } from 'react'

/** Everything the app stores for one winery. */
export interface WineryState {
  cellars: Cellar[]
  vessels: Vessel[]
  cellarLayout: Record<string, CellarLayoutPosition>
  cellarSections: CellarSection[]
  categories: CategoryDefinition[]
  varieties: VarietyDefinition[]
  analysisDefinitions: AnalysisDefinition[]
  batches: Batch[]
  lineage: BatchLineage[]
  workOrders: WorkOrder[]
  treatmentProducts: TreatmentProduct[]
  inventoryLots: InventoryLot[]
  inventoryMovements: InventoryMovement[]
  treatmentApplications: TreatmentApplication[]
  planTemplates: FermentationPlanTemplate[]
  fermentationPlans: FermentationPlan[]
  settings: WinerySettings[]
  qualityGrades: QualityGradeDefinition[]
  sanitationRecords: SanitationRecord[]
  workOrderTemplates: WorkOrderTemplate[]
  listItems: ListItem[]
}

export type WineryKey = keyof WineryState

export type WinerySetters = {
  [K in WineryKey]: Dispatch<SetStateAction<WineryState[K]>>
}

export interface WineryData {
  state: WineryState
  set: WinerySetters
  /** Replaces every collection at once, for example when importing a backup. */
  replaceAll: (next: WineryState) => void
}

export interface CollectionSpec {
  key: WineryKey
  /** Name used by local storage keys and the database's collection column. */
  storage: string
  kind: 'list' | 'map'
  /** Where the app adds new records; lists load from the database in that order. */
  order: 'prepend' | 'append'
  /** Items an owner puts in order (`position`), which loading keeps. */
  positioned?: true
}

export const collections: CollectionSpec[] = [
  { key: 'cellars', storage: 'cellars', kind: 'list', order: 'append' },
  { key: 'vessels', storage: 'vessels', kind: 'list', order: 'append' },
  { key: 'cellarLayout', storage: 'layout', kind: 'map', order: 'append' },
  { key: 'cellarSections', storage: 'cellar-sections', kind: 'list', order: 'append' },
  { key: 'categories', storage: 'categories', kind: 'list', order: 'append', positioned: true },
  { key: 'varieties', storage: 'varieties', kind: 'list', order: 'append', positioned: true },
  {
    key: 'analysisDefinitions',
    storage: 'analysis-definitions',
    kind: 'list',
    order: 'append',
  },
  { key: 'batches', storage: 'batches', kind: 'list', order: 'prepend' },
  { key: 'lineage', storage: 'lineage', kind: 'list', order: 'prepend' },
  { key: 'workOrders', storage: 'work-orders', kind: 'list', order: 'prepend' },
  {
    key: 'treatmentProducts',
    storage: 'treatment-products',
    kind: 'list',
    order: 'append',
    positioned: true,
  },
  {
    key: 'inventoryLots',
    storage: 'inventory-lots',
    kind: 'list',
    order: 'prepend',
  },
  {
    key: 'inventoryMovements',
    storage: 'inventory-movements',
    kind: 'list',
    order: 'prepend',
  },
  {
    key: 'treatmentApplications',
    storage: 'treatment-applications',
    kind: 'list',
    order: 'prepend',
  },
  {
    key: 'planTemplates',
    storage: 'plan-templates',
    kind: 'list',
    order: 'append',
  },
  {
    key: 'fermentationPlans',
    storage: 'fermentation-plans',
    kind: 'list',
    order: 'prepend',
  },
  { key: 'settings', storage: 'settings', kind: 'list', order: 'append' },
  { key: 'qualityGrades', storage: 'quality-grades', kind: 'list', order: 'append', positioned: true },
  { key: 'sanitationRecords', storage: 'sanitation-records', kind: 'list', order: 'prepend' },
  { key: 'workOrderTemplates', storage: 'work-order-templates', kind: 'list', order: 'append', positioned: true },
  { key: 'listItems', storage: 'list-items', kind: 'list', order: 'append', positioned: true },
]

export function emptyWineryState(): WineryState {
  return {
    cellars: [],
    vessels: [],
    cellarLayout: {},
    cellarSections: [],
    categories: [],
    varieties: [],
    analysisDefinitions: [],
    batches: [],
    lineage: [],
    workOrders: [],
    treatmentProducts: [],
    inventoryLots: [],
    inventoryMovements: [],
    treatmentApplications: [],
    planTemplates: [],
    fermentationPlans: [],
    settings: [],
    qualityGrades: [],
    sanitationRecords: [],
    workOrderTemplates: [],
    listItems: [],
  }
}

/** The sample winery used by the demo and offered when creating a winery. */
export function sampleWineryState(): WineryState {
  return structuredClone({
    cellars: initialCellars,
    vessels: initialVessels,
    cellarLayout: initialCellarLayout,
    cellarSections: initialCellarSections,
    categories: initialCategories,
    varieties: initialVarieties,
    analysisDefinitions: initialAnalysisDefinitions,
    batches: initialBatches,
    lineage: initialLineage,
    workOrders: initialWorkOrders,
    treatmentProducts: initialTreatmentProducts,
    inventoryLots: initialInventoryLots,
    inventoryMovements: initialInventoryMovements,
    treatmentApplications: initialTreatmentApplications,
    planTemplates: initialPlanTemplates,
    fermentationPlans: initialFermentationPlans,
    settings: [initialSettings],
    qualityGrades: initialQualityGrades,
    sanitationRecords: initialSanitationRecords,
    workOrderTemplates: initialWorkOrderTemplates,
    listItems: initialListItems,
  })
}

/** A new winery's settings without any tanks, wine, or stock. */
export function starterWineryState(): WineryState {
  const sample = sampleWineryState()
  return {
    ...emptyWineryState(),
    cellars: [
      {
        id: 'cellar-main',
        name: 'Main cellar',
        description: 'Add more cellars in Settings',
      },
    ],
    categories: sample.categories,
    varieties: sample.varieties,
    analysisDefinitions: sample.analysisDefinitions,
    treatmentProducts: sample.treatmentProducts,
    qualityGrades: sample.qualityGrades,
    planTemplates: sample.planTemplates,
    workOrderTemplates: sample.workOrderTemplates,
    // The work-order fields the templates ask for, and the Sanitizer list.
    settings: sample.settings,
    listItems: sample.listItems,
  }
}

/**
 * Reads a JSON backup made by "Download JSON backup". Collections missing
 * from the file are left empty.
 */
export function wineryStateFromBackup(value: unknown): WineryState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('That file is not a WineryWatcher backup.')
  }
  const source = value as Record<string, unknown>
  const state = emptyWineryState()
  let found = 0
  for (const spec of collections) {
    const item = source[spec.key]
    if (item === undefined) continue
    const valid =
      spec.kind === 'list'
        ? Array.isArray(item) &&
          item.every(
            (entry) =>
              entry && typeof entry === 'object' && typeof (entry as { id?: unknown }).id === 'string',
          )
        : item !== null && typeof item === 'object' && !Array.isArray(item)
    if (!valid) throw new Error(`The backup's ${spec.storage} data is damaged.`)
    ;(state as unknown as Record<string, unknown>)[spec.key] = structuredClone(item)
    found += 1
  }
  if (found === 0) throw new Error('That file is not a WineryWatcher backup.')
  for (const batch of state.batches) {
    batch.observations ??= []
  }
  // Backups made before grades could be edited used these four.
  if (source.qualityGrades === undefined) state.qualityGrades = structuredClone(initialQualityGrades)
  return state
}
