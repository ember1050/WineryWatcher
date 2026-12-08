import { formatVolume, mapPosition, nextTankName, tankRun, vesselLabel } from '../domain/domain'
import { arrangeInRows, mapBounds } from '../domain/layout'
import type { Vessel, WebLink } from '../domain/types'
import { strings } from '../strings'
import { cleanLinks } from './links'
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
  links: WebLink[]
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
  const links = cleanLinks(input.links)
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
    links: links.length > 0 ? links : undefined,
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

export interface TanksInput {
  cellarId: string
  /** The first tank's name, ending in its number. */
  first: string
  count: string
  capacityL: string
  tankType: Vessel['tankType']
  section: string
}

export const maxTanksAtOnce = 100

/**
 * Adds a run of clean, empty tanks (T01, T02, ...) laid out in rows. In a
 * cellar that already has tanks they may overlap, so the notice says how to tidy.
 */
export const addTanks: Command<TanksInput> = (state, input, { at }) => {
  const count = Number(input.count)
  if (!Number.isInteger(count) || count < 1 || count > maxTanksAtOnce) {
    throw new CommandError(t.bulk.countInvalid(maxTanksAtOnce))
  }
  const names = tankRun(input.first, count)
  if (!names) throw new CommandError(t.bulk.firstInvalid)
  const existing = new Set(state.vessels.map((vessel) => vessel.name.toLocaleLowerCase()))
  const taken = names.filter((name) => existing.has(name.toLocaleLowerCase()))
  if (taken.length > 0) throw new CommandError(t.bulk.taken(taken.join(', ')))
  const capacityL = Number(input.capacityL)
  if (!(capacityL > 0)) throw new CommandError(t.capacityInvalid)
  const added: Vessel[] = names.map((name) => ({
    id: crypto.randomUUID(),
    cellarId: input.cellarId,
    name,
    description: '',
    section: input.section.trim(),
    capacityL,
    tankType: input.tankType,
    cleanliness: 'clean',
    lastSanitizedAt: at,
    cardLabel: 'number',
  }))
  const crowded = state.vessels.some((vessel) => vessel.cellarId === input.cellarId)
  const positions = arrangeInRows(added, Object.fromEntries(added.map((vessel) => [vessel.id, { xPercent: 50, yPercent: 50, scale: 1 }])))
  const notice = t.bulk.added(count, names[0], names[count - 1])
  return {
    changes: { vessels: [...state.vessels, ...added], cellarLayout: { ...state.cellarLayout, ...positions } },
    notice: crowded ? `${notice} ${t.bulk.tidy}` : notice,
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
