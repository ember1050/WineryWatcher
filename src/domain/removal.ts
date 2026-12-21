import type {
  Batch,
  Cellar,
  CellarSection,
  PlannedOperation,
  SanitationRecord,
  Vessel,
  WorkOrder,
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
      return [operation.input.destinationVesselId]
    case 'split':
      return operation.input.destinations.map((part) => part.vesselId)
    case 'blend':
      return [operation.input.destinationVesselId, operation.input.targetVesselId]
    default:
      return []
  }
}

/** Work orders still to do that name the tank: to clean it, or to put wine in it. */
export function openOrdersFor(vesselId: string, orders: WorkOrder[]) {
  return orders.filter(
    (order) =>
      order.status !== 'done' &&
      order.status !== 'cancelled' &&
      (order.vesselId === vesselId || destinations(order.operation).includes(vesselId)),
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
