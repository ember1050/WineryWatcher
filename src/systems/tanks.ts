import { formatVolume, mapPosition, nextTankName, vesselLabel } from '../domain/domain'
import { mapBounds } from '../domain/layout'
import type { Vessel } from '../domain/types'
import { strings } from '../strings'
import { CommandError, type Command } from './winery'

const t = strings.tanks

export interface TankInput {
  id?: string
  cellarId: string
  prefix: string
  name: string
  description: string
  section: string
  capacityL: string
  tankType: Vessel['tankType']
  cleanliness: Vessel['cleanliness']
  /** ISO time. */
  lastSanitizedAt: string
  cardLabel: NonNullable<Vessel['cardLabel']>
}

/** Adds a tank, placed near the middle of the map, or edits one. */
export const saveTank: Command<TankInput> = (state, input) => {
  const name = input.name.trim().toUpperCase()
  if (!name) throw new CommandError(t.nameRequired)
  if (state.vessels.some((vessel) => vessel.id !== input.id && vessel.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    throw new CommandError(t.nameTaken)
  }
  const capacityL = Number(input.capacityL)
  if (!(capacityL > 0)) throw new CommandError(t.capacityInvalid)
  const existing = state.vessels.find((vessel) => vessel.id === input.id)
  const wine = state.batches.find((batch) => batch.id === existing?.batchId)
  if (wine && capacityL < wine.currentVolumeL) throw new CommandError(t.capacityBelowWine(formatVolume(wine.currentVolumeL)))
  if (Number.isNaN(Date.parse(input.lastSanitizedAt))) throw new CommandError(t.dateInvalid)
  const vessel: Vessel = {
    ...existing,
    id: existing?.id ?? crypto.randomUUID(),
    cellarId: input.cellarId,
    prefix: input.prefix.trimStart(),
    name,
    description: input.description.trim(),
    section: input.section.trim(),
    capacityL,
    tankType: input.tankType,
    cleanliness: input.cleanliness,
    lastSanitizedAt: input.lastSanitizedAt,
    cardLabel: input.cardLabel,
  }
  if (existing) {
    return {
      changes: { vessels: state.vessels.map((item) => (item.id === vessel.id ? vessel : item)) },
      notice: t.updated(vesselLabel(vessel)),
    }
  }
  const count = state.vessels.length
  const position = { xPercent: 50 + ((count * 7) % 30) - 15, yPercent: 50 + ((count * 11) % 30) - 15, scale: 1 }
  return {
    changes: { vessels: [...state.vessels, vessel], cellarLayout: { ...state.cellarLayout, [vessel.id]: position } },
    notice: t.added(vesselLabel(vessel)),
  }
}

/**
 * Adds a tank set up like another, with the next free number, into the cellar
 * on screen: beside the original when it's the same cellar.
 */
export const copyTank: Command<{ from: string; id: string; cellarId: string }> = (state, { cellarId, from, id }) => {
  const source = state.vessels.find((vessel) => vessel.id === from)
  if (!source) throw new CommandError(t.missing)
  const vessel: Vessel = { ...source, id, cellarId, name: nextTankName(source.name, state.vessels), batchId: undefined }
  const at = mapPosition(state.cellarLayout, source.id)
  const beside = at.xPercent + 8 <= mapBounds.right ? at.xPercent + 8 : at.xPercent - 8
  const position = cellarId === source.cellarId ? { ...at, xPercent: beside } : { ...at, xPercent: 50, yPercent: 50 }
  return {
    changes: { vessels: [...state.vessels, vessel], cellarLayout: { ...state.cellarLayout, [id]: position } },
    notice: t.copied(vesselLabel(vessel), vesselLabel(source)),
  }
}

export const deleteTank: Command<string> = (state, id) => {
  const vessel = state.vessels.find((item) => item.id === id)
  if (!vessel) throw new CommandError(t.missing)
  if (vessel.batchId) throw new CommandError(t.occupied)
  return {
    changes: {
      vessels: state.vessels.filter((item) => item.id !== id),
      cellarLayout: Object.fromEntries(Object.entries(state.cellarLayout).filter(([vesselId]) => vesselId !== id)),
    },
    notice: t.deleted(vesselLabel(vessel)),
  }
}
