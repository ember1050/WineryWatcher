import { readingUnit, shownReading } from '../domain/density'
import type { Batch } from '../domain/types'
import { strings } from '../strings'
import { CommandError, type Command } from './winery'

const r = strings.readings

export interface CorrectReadingInput {
  batchId: string
  observationId: string
  value: string
  reason: string
}

/**
 * Changes a recorded value, keeping the earlier one, who changed it, and why
 * on the reading and in the batch's timeline.
 */
export const correctReading: Command<CorrectReadingInput> = (state, input, { actor, at }) => {
  const batch = state.batches.find((item) => item.id === input.batchId)
  const reading = batch?.observations.find((item) => item.id === input.observationId)
  if (!batch || !reading) throw new CommandError(r.readingMissing)
  const value = input.value.trim() === '' ? Number.NaN : Number(input.value)
  if (!Number.isFinite(value)) throw new CommandError(r.valueInvalid)
  if (value === reading.value) throw new CommandError(r.valueUnchanged)
  const reason = input.reason.trim()
  if (!reason) throw new CommandError(strings.common.reasonRequired)

  const corrected = { ...reading, value, corrections: [...(reading.corrections ?? []), { from: reading.value, actor, at, reason }] }
  const observations = batch.observations.map((item) => (item.id === reading.id ? corrected : item))
  const newest = observations
    .filter((item) => item.metricId === reading.metricId)
    .reduce((latest, item) => (Date.parse(item.observedAt) > Date.parse(latest.observedAt) ? item : latest))
  const definition = state.analysisDefinitions.find((item) => item.id === reading.metricId)
  const name = definition?.name ?? reading.metricId
  const next: Batch = {
    ...batch,
    observations,
    // The latest result shown on the batch came from this reading.
    analyses: batch.analyses.map((result) =>
      result.id === reading.metricId && result.observedAt === reading.observedAt ? { ...result, value } : result,
    ),
    currentTemperatureC:
      reading.metricId === 'temperature' && newest.id === reading.id ? value : batch.currentTemperatureC,
    updatedAt: at,
    events: [
      {
        id: crypto.randomUUID(),
        kind: 'analysis',
        title: r.correctedTitle(name),
        // As read at the time, so the history stays true if the unit changes later (#6).
        detail: definition
          ? r.correctedDetail(shownReading(definition, reading.value), shownReading(definition, value), readingUnit(definition), reason)
          : r.correctedDetail(reading.value, value, '', reason),
        occurredAt: at,
        actor,
      },
      ...batch.events,
    ],
  }
  return {
    changes: { batches: state.batches.map((item) => (item.id === batch.id ? next : item)) },
    notice: r.corrected(name),
  }
}
