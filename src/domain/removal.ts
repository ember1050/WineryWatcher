import type {
  Batch,
  CategoryDefinition,
  Cellar,
  CellarSection,
  FermentationPlan,
  FermentationPlanTemplate,
  InventoryLot,
  PlannedAddition,
  PlannedOperation,
  QualityGradeDefinition,
  SanitationRecord,
  VarietyDefinition,
  Vessel,
  WorkOrder,
  WorkOrderTemplate,
} from './types'

// What can be removed: delete what nothing uses; archive what history needs.
// A tank that held wine can be archived but not deleted, and a setup item that
// records name can only be hidden.

/** A tank in use: on the map, in lists, and offered for wine. An archived one is kept for its history until restored. */
export const inUse = (vessel: Pick<Vessel, 'archivedAt'>) => !vessel.archivedAt

/** Whether wine was ever in the tank, or a batch's history names it. */
export function heldWine(vesselId: string, batches: Batch[]) {
  return batches.some(
    (batch) =>
      batch.vesselId === vesselId ||
      batch.finish?.vesselId === vesselId ||
      (batch.locations ?? []).some((stay) => stay.vesselId === vesselId) ||
      batch.events.some((event) => (event.mentions ?? []).some((mention) => mention.kind === 'tank' && mention.id === vesselId)),
  )
}

/** The tanks a planned operation would put wine in. */
function destinations(operation: PlannedOperation | undefined): Array<string | undefined> {
  switch (operation?.kind) {
    case 'rack':
      return operation.input.destinations?.map((part) => part.vesselId) ?? [operation.input.destinationVesselId]
    case 'split':
      return operation.input.destinations.map((part) => part.vesselId)
    case 'blend':
      return [operation.input.destinationVesselId, operation.input.targetVesselId]
    default:
      return []
  }
}

/** Work orders still to do that name the tank: to clean it, to put wine in it, or as a row of one over several tanks (#15). */
export function openOrdersFor(vesselId: string, orders: WorkOrder[]) {
  return orders.filter(
    (order) =>
      order.status !== 'done' &&
      order.status !== 'cancelled' &&
      (order.vesselId === vesselId ||
        destinations(order.operation).includes(vesselId) ||
        (order.round?.kind === 'tanks' && order.round.vesselIds.includes(vesselId))),
  )
}

export interface TankRemoval {
  /** No wine has been in it, so it can be deleted. One that has held wine can only be archived, so its history keeps it. */
  deletable: boolean
  /** Set while it holds wine: the batch's number, or '' if that record is missing. It must be emptied first. */
  holding?: string
  /** Work orders still to do that name it; they must be done or cancelled first. */
  openOrders: WorkOrder[]
  /** Its cleanings: deleted with it, kept while it's archived. */
  cleanings: number
}

/** Whether a tank can be deleted or archived, and what must happen first. */
export function tankRemoval(
  vessel: Pick<Vessel, 'id' | 'batchId'>,
  records: { batches: Batch[]; workOrders: WorkOrder[]; sanitationRecords: SanitationRecord[] },
): TankRemoval {
  return {
    deletable: !heldWine(vessel.id, records.batches),
    holding: vessel.batchId ? (records.batches.find((batch) => batch.id === vessel.batchId)?.number ?? '') : undefined,
    openOrders: openOrdersFor(vessel.id, records.workOrders),
    cleanings: records.sanitationRecords.filter((record) => record.vesselId === vessel.id).length,
  }
}

export interface CellarRemoval {
  /** A winery keeps at least one cellar; its last is renamed instead. */
  last: boolean
  /** Tanks in use in it; they must be moved, deleted, or archived first. */
  tanks: number
  /** Sections drawn on its map, deleted with it. */
  sections: number
}

/** What stands in the way of deleting a cellar. Archived tanks in it don't count; restored, they go to another cellar. */
export function cellarRemoval(
  cellarId: string,
  records: { cellars: Cellar[]; vessels: Vessel[]; cellarSections: CellarSection[] },
): CellarRemoval {
  return {
    last: records.cellars.every((cellar) => cellar.id === cellarId),
    tanks: records.vessels.filter((vessel) => vessel.cellarId === cellarId && inUse(vessel)).length,
    sections: records.cellarSections.filter((section) => section.cellarId === cellarId).length,
  }
}

// Batches keep category, variety, and grade as text, so a setup item is in
// use while any batch carries its name, however it's capitalized or spaced.
const sameName = (left: string, right: string) => left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase()

/** A category is in use while varieties belong to it or batches carry it. */
export function categoryInUse(category: Pick<CategoryDefinition, 'id' | 'name'>, records: { varieties: VarietyDefinition[]; batches: Batch[] }) {
  return (
    records.varieties.some((variety) => variety.categoryId === category.id) ||
    records.batches.some((batch) => sameName(batch.category, category.name))
  )
}

export const varietyInUse = (variety: Pick<VarietyDefinition, 'name'>, batches: Batch[]) =>
  batches.some((batch) => sameName(batch.variety, variety.name))

export const gradeInUse = (grade: Pick<QualityGradeDefinition, 'name'>, batches: Batch[]) =>
  batches.some((batch) => sameName(batch.qualityGrade, grade.name))

/** A product is in use while stock was received of it, a plan or a work-order template adds it, or a work order applies it. */
export function productInUse(
  productId: string,
  records: {
    inventoryLots: InventoryLot[]
    planTemplates: FermentationPlanTemplate[]
    fermentationPlans: FermentationPlan[]
    workOrders: WorkOrder[]
    workOrderTemplates: WorkOrderTemplate[]
  },
) {
  const planned = (stages: Array<{ additions: PlannedAddition[] }>) =>
    stages.some((stage) => stage.additions.some((addition) => addition.productId === productId))
  return (
    records.inventoryLots.some((lot) => lot.productId === productId) ||
    records.planTemplates.some((template) => planned(template.stages)) ||
    records.fermentationPlans.some((plan) => planned(plan.stages)) ||
    records.workOrderTemplates.some((template) => Boolean(template.products?.some((row) => row.productId === productId))) ||
    records.workOrders.some(
      (order) =>
        (order.operation?.kind === 'treatment' && order.operation.input.productId === productId) ||
        (order.round?.kind === 'treatment' && order.round.productId === productId) ||
        Boolean(order.additions?.some((line) => line.productId === productId)),
    )
  )
}
