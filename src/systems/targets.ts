import { targetLimitsC } from '../domain/fermentation'
import type { Batch } from '../domain/types'
import { strings } from '../strings'
import { CommandError, type Command } from './winery'

const t = strings.targets

export interface SetTargetInput {
  batchId: string
  /** Degrees as typed; empty clears the target. */
  value: string
}

/**
 * Sets or clears a batch's target temperature by hand. Each change is kept
 * with the target it replaced, so the chart draws when each one applied.
 */
export const setTarget: Command<SetTargetInput> = (state, input, { actor, at }) => {
  const batch = state.batches.find((item) => item.id === input.batchId)
  if (!batch) throw new CommandError(t.batchMissing)
  const valueC = input.value.trim() === '' ? null : Number(input.value)
  if (valueC !== null && !(valueC >= targetLimitsC.min && valueC <= targetLimitsC.max)) {
    throw new CommandError(t.invalid(targetLimitsC.min, targetLimitsC.max))
  }
  const fromC = batch.targetTemperatureC
  if (valueC === fromC) throw new CommandError(valueC === null ? t.noneToClear : t.unchanged)

  const next: Batch = {
    ...batch,
    targetTemperatureC: valueC,
    targetChanges: [...(batch.targetChanges ?? []), { at, valueC, fromC }],
    updatedAt: at,
    events: [
      {
        id: crypto.randomUUID(),
        kind: 'operation',
        title: valueC === null ? t.clearedTitle : t.setTitle,
        detail: valueC === null ? t.clearedDetail(fromC!) : t.setDetail(fromC, valueC),
        occurredAt: at,
        actor,
      },
      ...batch.events,
    ],
  }
  return {
    changes: { batches: state.batches.map((item) => (item.id === batch.id ? next : item)) },
    notice: valueC === null ? t.cleared : t.saved(valueC),
  }
}
