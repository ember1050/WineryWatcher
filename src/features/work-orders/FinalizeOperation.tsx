import { winerySettings } from '../../domain/domain'
import { inUse } from '../../domain/removal'
import type {
  Batch,
  BlendBatchesInput,
  PlannedOperation,
  RackBatchInput,
  SplitBatchInput,
  TreatmentApplicationInput,
  VolumeChangeInput,
} from '../../domain/types'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { BlendDialog, RackDialog, SplitDialog, TreatmentDialog, VolumeDialog } from '../batches/OperationDialogs'


/** The same dialog as the direct operation, filled in with a work order's plan to review before it's carried out. */
export function FinalizeOperation({
  batch,
  finalize,
  handlers,
  label,
  onClose,
  operation,
}: {
  batch: Batch
  /** Runs the operation, then marks the order done; says whether the move was filtered, for a Filtration step. */
  finalize: (run: () => string | null, filtered: boolean) => string | null
  handlers: {
    handleBlend: (input: BlendBatchesInput) => string | null
    handleRack: (input: RackBatchInput) => string | null
    handleSplit: (input: SplitBatchInput) => string | null
    handleTreatment: (input: TreatmentApplicationInput) => string | null
    handleVolumeChange: (input: VolumeChangeInput) => string | null
  }
  label: string
  onClose: () => void
  operation: PlannedOperation
}) {
  const { state } = useWinery().data
  const settings = winerySettings(state.settings)
  // The operation's choices are the tanks in use, as in the batch's own dialogs.
  const tanks = state.vessels.filter(inUse)
  const through =
    <Input extends object>(handler: (input: Input) => string | null) =>
    (input: Input) =>
      finalize(() => handler(input), Boolean((input as { filtration?: unknown }).filtration))
  const common = { batch, onClose, submitLabel: label }
  switch (operation.kind) {
    case 'rack':
      return <RackDialog {...common} batches={state.batches} initial={operation.input} onRack={through(handlers.handleRack)} vessels={tanks} />
    case 'split':
      return (
        <SplitDialog
          {...common}
          batches={state.batches}
          initial={operation.input}
          onSplit={through(handlers.handleSplit)}
          settings={settings}
          vessels={tanks}
        />
      )
    case 'blend':
      return (
        <BlendDialog
          {...common}
          batches={state.batches}
          initial={operation.input}
          onBlend={through(handlers.handleBlend)}
          qualityGrades={state.qualityGrades}
          settings={settings}
          vessels={tanks}
        />
      )
    case 'volume':
      return (
        <VolumeDialog
          {...common}
          initial={operation.input}
          onVolumeChange={through(handlers.handleVolumeChange)}
          vessels={tanks}
        />
      )
    case 'treatment':
      return (
        <TreatmentDialog
          {...common}
          initial={operation.input}
          inventoryLots={state.inventoryLots}
          onTreatment={through(handlers.handleTreatment)}
          products={state.treatmentProducts}
        />
      )
  }
}

/** An operation's dialog only planning it, for a work order being made: its main button adds the plan to the order. */
export function PlanOperation({
  batch,
  filtered,
  initial,
  kind,
  onClose,
  onPlan,
}: {
  batch: Batch
  /** A rack, split, or blend starts with Filtered ticked, for a Filtration order or step (#15). */
  filtered?: boolean
  /** The plan so far, when changing it. */
  initial?: PlannedOperation
  kind: PlannedOperation['kind']
  onClose: () => void
  onPlan: (operation: PlannedOperation) => void
}) {
  const { state } = useWinery().data
  const settings = winerySettings(state.settings)
  const tanks = state.vessels.filter(inUse)
  // Planning only, so nothing is carried out here.
  const none = () => null
  const common = { batch, onClose, planOnly: true, submitLabel: strings.workOrders.addPlan }
  switch (kind) {
    case 'rack':
      return (
        <RackDialog
          {...common}
          batches={state.batches}
          filtered={filtered}
          initial={initial?.kind === 'rack' ? initial.input : undefined}
          onPlan={(input) => onPlan({ kind: 'rack', input })}
          onRack={none}
          vessels={tanks}
        />
      )
    case 'split':
      return (
        <SplitDialog
          {...common}
          batches={state.batches}
          filtered={filtered}
          initial={initial?.kind === 'split' ? initial.input : undefined}
          onPlan={(input) => onPlan({ kind: 'split', input })}
          onSplit={none}
          settings={settings}
          vessels={tanks}
        />
      )
    case 'blend':
      return (
        <BlendDialog
          {...common}
          batches={state.batches}
          filtered={filtered}
          initial={initial?.kind === 'blend' ? initial.input : undefined}
          onBlend={none}
          onPlan={(input) => onPlan({ kind: 'blend', input })}
          qualityGrades={state.qualityGrades}
          settings={settings}
          vessels={tanks}
        />
      )
    case 'volume':
      return (
        <VolumeDialog
          {...common}
          initial={initial?.kind === 'volume' ? initial.input : undefined}
          onPlan={(input) => onPlan({ kind: 'volume', input })}
          onVolumeChange={none}
          vessels={tanks}
        />
      )
    case 'treatment':
      return (
        <TreatmentDialog
          {...common}
          initial={initial?.kind === 'treatment' ? initial.input : undefined}
          inventoryLots={state.inventoryLots}
          onPlan={(input) => onPlan({ kind: 'treatment', input })}
          onTreatment={none}
          products={state.treatmentProducts}
        />
      )
  }
}
