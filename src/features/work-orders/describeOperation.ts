import { formatVolume, vesselLabel } from '../../domain/domain'
import { doseText, measuresIngredient } from '../../domain/dosage'
import { lotName } from '../../domain/inventory'
import type { PlannedOperation } from '../../domain/types'
import type { WineryState } from '../../storage/wineryData'
import { strings } from '../../strings'

const w = strings.workOrders

/** A work order's planned operation in a sentence, such as "Rack to B01". */
export function describeOperation(operation: PlannedOperation, state: WineryState) {
  const tank = (id: string | undefined) => {
    const vessel = state.vessels.find((item) => item.id === id)
    return vessel ? vesselLabel(vessel) : w.unknown
  }
  const batchNumber = (id: string) => state.batches.find((item) => item.id === id)?.number ?? w.unknown
  switch (operation.kind) {
    case 'rack':
      return w.describe.rack(
        operation.input.destinations
          ?.map((part) => w.part(tank(part.vesselId), formatVolume(part.volumeL)))
          .join(', ') ?? tank(operation.input.destinationVesselId),
        operation.input.lossVolumeL,
        Boolean(operation.input.filtration),
      )
    case 'split':
      return w.describe.split(
        operation.input.destinations.map((part) => w.part(tank(part.vesselId), formatVolume(part.volumeL))).join(', '),
      )
    case 'blend':
      return w.describe.blend(
        operation.input.contributions
          .map((part) => w.part(batchNumber(part.batchId), formatVolume(part.volumeL)))
          .join(', '),
        tank(operation.input.targetVesselId ?? operation.input.destinationVesselId),
        Boolean(operation.input.filtration),
      )
    case 'volume':
      return w.describe.volume(formatVolume(operation.input.newVolumeL))
    case 'treatment': {
      const product = state.treatmentProducts.find((item) => item.id === operation.input.productId)
      const lot = state.inventoryLots.find((item) => item.id === operation.input.lotId)
      const unit = operation.input.dosageUnit ?? product?.dosageUnit
      return w.describe.treatment(
        product?.name ?? w.unknown,
        unit
          ? doseText(operation.input.dosage, unit, product && measuresIngredient(product) ? product.ingredient : null)
          : String(operation.input.dosage),
        lot && lotName(lot),
      )
    }
  }
}
