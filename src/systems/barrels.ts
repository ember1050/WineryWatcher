import { barrelStorage, isBarrel } from '../domain/barrels'
import { vesselLabel, winerySettings } from '../domain/domain'
import type { BarrelCare, SanitationRecord } from '../domain/types'
import { strings } from '../strings'
import { CommandError, type Command } from './winery'

const b = strings.barrels

export interface BarrelCareInput {
  vesselIds: string[]
  kind: BarrelCare
  /** ISO time it was done. */
  at: string
  note: string
}

/**
 * Records sulfur burned in empty barrels, or their holding water filled or
 * topped up. They're then in storage until they're drained and rinsed.
 */
export const careForBarrels: Command<BarrelCareInput> = (state, input, { actor }) => {
  if (Number.isNaN(Date.parse(input.at))) throw new CommandError(b.whenInvalid)
  const barrels = input.vesselIds.map((id) => state.vessels.find((vessel) => vessel.id === id))
  if (barrels.length === 0 || barrels.some((vessel) => !vessel || !isBarrel(vessel) || vessel.batchId)) {
    throw new CommandError(b.onlyEmptyBarrels)
  }
  const settings = winerySettings(state.settings)
  const now = Date.parse(input.at)
  if (
    input.kind === 'topped-up' &&
    barrels.some((vessel) => barrelStorage(vessel!, state.sanitationRecords, settings, now)?.method !== 'water')
  ) {
    throw new CommandError(b.onlyWater)
  }
  const note = input.note.trim()
  const records: SanitationRecord[] = barrels.map((vessel) => ({
    id: crypto.randomUUID(),
    vesselId: vessel!.id,
    at: input.at,
    by: actor,
    kind: input.kind,
    ...(note ? { note } : {}),
  }))
  // Burning sulfur and filling holding water sanitize the barrel; a top-up only adds water.
  // Care recorded for an earlier day keeps a later sanitation date.
  const sanitizes = input.kind !== 'topped-up'
  return {
    changes: {
      vessels: state.vessels.map((vessel) =>
        input.vesselIds.includes(vessel.id)
          ? {
              ...vessel,
              cleanliness: 'stored' as const,
              ...(sanitizes && now > Date.parse(vessel.lastSanitizedAt) ? { lastSanitizedAt: input.at } : {}),
            }
          : vessel,
      ),
      sanitationRecords: [...records, ...state.sanitationRecords],
    },
    notice: b.recorded(b.done[input.kind], barrels.map((vessel) => vesselLabel(vessel!))),
  }
}
