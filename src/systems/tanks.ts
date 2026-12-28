import { formatVolume, mapPosition, nextTankName, tankRun, vesselLabel } from '../domain/domain'
import { arrangeInRows, mapBounds, sectionAt, sectionBounds } from '../domain/layout'
import { inUse, tankRemoval, type TankRemoval } from '../domain/removal'
import type { CellarLayoutPosition, Vessel, WebLink } from '../domain/types'
import type { WineryState } from '../storage/wineryData'
import { strings } from '../strings'
import { cleanLinks } from './links'
import { CommandError, type Command } from './winery'

const t = strings.tanks

/** The kinds of tank a new one can be. Barrel racks, one record for a whole rack, are kept only for tanks that have them. */
export const tankTypes: Vessel['tankType'][] = ['standard', 'small', 'open-top', 'egg', 'barrel']

export interface TankInput {
  id?: string
  cellarId: string
  prefix: string
  name: string
  description: string
  /** A new tank goes inside this drawn section of its cellar, if given. */
  sectionId?: string
  capacityL: string
  tankType: Vessel['tankType']
  cleanliness: Vessel['cleanliness']
  /** ISO time. */
  lastSanitizedAt: string
  cardLabel: NonNullable<Vessel['cardLabel']>
  links: WebLink[]
  /** Brings an archived tank back into use, with these details. */
  restore?: boolean
}

/**
 * Adds a tank, placed near the middle of its section or of the map, or edits
 * one. Names are checked against tanks in use; an archived tank's can be reused.
 */
export const saveTank: Command<TankInput> = (state, input) => {
  const name = input.name.trim().toUpperCase()
  if (!name) throw new CommandError(t.nameRequired)
  const taken = state.vessels.some(
    (vessel) => vessel.id !== input.id && inUse(vessel) && vessel.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
  )
  if (taken) throw new CommandError(t.nameTaken)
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
    capacityL,
    tankType: input.tankType,
    cleanliness: input.cleanliness,
    lastSanitizedAt: input.lastSanitizedAt,
    cardLabel: input.cardLabel,
    links: links.length > 0 ? links : undefined,
    archivedAt: input.restore ? undefined : existing?.archivedAt,
  }
  if (existing) {
    return {
      changes: { vessels: state.vessels.map((item) => (item.id === vessel.id ? vessel : item)) },
      notice: input.restore ? t.remove.restored(vesselLabel(vessel)) : t.updated(vesselLabel(vessel)),
    }
  }
  // Each new tank lands a little apart from the last, so they don't stack.
  const count = state.vessels.length
  const offset = (step: number) => ((count * step) % 30) - 15
  const section = state.cellarSections.find((item) => item.id === input.sectionId && item.cellarId === input.cellarId)
  const position = section
    ? {
        xPercent: Math.round((section.xPercent + (section.widthPercent * (50 + offset(7))) / 100) * 100) / 100,
        yPercent: Math.round((section.yPercent + (section.heightPercent * (50 + offset(11))) / 100) * 100) / 100,
        scale: 1,
      }
    : { xPercent: 50 + offset(7), yPercent: 50 + offset(11), scale: 1 }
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
  /** The tanks go in rows inside this drawn section of the cellar, if given. */
  sectionId?: string
}

export const maxTanksAtOnce = 100

/**
 * Adds a run of clean, empty tanks (T01, T02, ...) laid out in rows, inside a
 * section when one is chosen. Where tanks already stand they may overlap, so
 * the notice says how to tidy.
 */
export const addTanks: Command<TanksInput> = (state, input, { at }) => {
  const count = Number(input.count)
  if (!Number.isInteger(count) || count < 1 || count > maxTanksAtOnce) {
    throw new CommandError(t.bulk.countInvalid(maxTanksAtOnce))
  }
  const names = tankRun(input.first, count)
  if (!names) throw new CommandError(t.bulk.firstInvalid)
  const existing = new Set(state.vessels.filter(inUse).map((vessel) => vessel.name.toLocaleLowerCase()))
  const taken = names.filter((name) => existing.has(name.toLocaleLowerCase()))
  if (taken.length > 0) throw new CommandError(t.bulk.taken(taken.join(', ')))
  const capacityL = Number(input.capacityL)
  if (!(capacityL > 0)) throw new CommandError(t.capacityInvalid)
  const added: Vessel[] = names.map((name) => ({
    id: crypto.randomUUID(),
    cellarId: input.cellarId,
    name,
    description: '',
    capacityL,
    tankType: input.tankType,
    cleanliness: 'clean',
    lastSanitizedAt: at,
    cardLabel: 'number',
  }))
  const section = state.cellarSections.find((item) => item.id === input.sectionId && item.cellarId === input.cellarId)
  const crowded = state.vessels.some(
    (vessel) =>
      vessel.cellarId === input.cellarId &&
      (!section || sectionAt(state.cellarSections, vessel.cellarId, mapPosition(state.cellarLayout, vessel.id)) === section),
  )
  const positions = arrangeInRows(
    added,
    Object.fromEntries(added.map((vessel) => [vessel.id, { xPercent: 50, yPercent: 50, scale: 1 }])),
    section ? sectionBounds(section) : mapBounds,
  )
  const notice = t.bulk.added(count, names[0], names[count - 1], input.tankType === 'barrel')
  return {
    changes: { vessels: [...state.vessels, ...added], cellarLayout: { ...state.cellarLayout, ...positions } },
    notice: crowded ? `${notice} ${t.bulk.tidy}` : notice,
  }
}

/**
 * Adds a tank set up like another, with the next free number, into the cellar
 * on screen: beside the original, in its section, when it's the same cellar.
 */
export const copyTank: Command<{ from: string; id: string; cellarId: string }> = (state, { cellarId, from, id }) => {
  const source = state.vessels.find((vessel) => vessel.id === from)
  if (!source) throw new CommandError(t.missing)
  const vessel: Vessel = { ...source, id, cellarId, name: nextTankName(source.name, state.vessels), batchId: undefined }
  const at = mapPosition(state.cellarLayout, source.id)
  const home = sectionAt(state.cellarSections, source.cellarId, at)
  const sides = [at.xPercent + 8, at.xPercent - 8].filter((x) => x >= mapBounds.left && x <= mapBounds.right)
  const beside = sides.find((x) => sectionAt(state.cellarSections, cellarId, { ...at, xPercent: x }) === home) ?? sides[0]
  const position = cellarId === source.cellarId ? { ...at, xPercent: beside ?? at.xPercent } : { ...at, xPercent: 50, yPercent: 50 }
  return {
    changes: { vessels: [...state.vessels, vessel], cellarLayout: { ...state.cellarLayout, [id]: position } },
    notice: t.copied(vesselLabel(vessel), vesselLabel(source)),
  }
}

/** Why a tank can't be deleted or archived yet, or null when it can. */
export function removalProblem(removal: TankRemoval) {
  if (removal.holding !== undefined) return t.remove.holding(removal.holding)
  if (removal.openOrders.length > 0) return t.remove.openOrders(removal.openOrders.map((order) => order.code))
  return null
}

/** Deletes a tank no wine has been in, with its place on the map and its cleaning records. */
export const deleteTank: Command<string> = (state, id) => {
  const vessel = state.vessels.find((item) => item.id === id)
  if (!vessel) throw new CommandError(t.missing)
  const removal = tankRemoval(vessel, state)
  const problem = removalProblem(removal)
  if (problem) throw new CommandError(problem)
  if (!removal.deletable) throw new CommandError(t.remove.hasHistory(vesselLabel(vessel)))
  return {
    changes: {
      vessels: state.vessels.filter((item) => item.id !== id),
      cellarLayout: Object.fromEntries(Object.entries(state.cellarLayout).filter(([vesselId]) => vesselId !== id)),
      ...(removal.cleanings > 0 ? { sanitationRecords: state.sanitationRecords.filter((record) => record.vesselId !== id) } : {}),
    },
    notice: t.deleted(vesselLabel(vessel)),
  }
}

/**
 * Puts an empty tank away, for example for part of a season: off the map and
 * out of lists and choices until restored. Its history still names it.
 */
export const archiveTank: Command<string> = (state, id, { at }) => {
  const vessel = state.vessels.find((item) => item.id === id)
  if (!vessel) throw new CommandError(t.missing)
  const problem = removalProblem(tankRemoval(vessel, state))
  if (problem) throw new CommandError(problem)
  return {
    changes: { vessels: state.vessels.map((item) => (item.id === id ? { ...item, archivedAt: at } : item)) },
    notice: t.remove.archived(vesselLabel(vessel)),
  }
}

/**
 * What taking tanks off the map does to each (Emma 2026-12-28): deleted where no wine has been in it,
 * archived where it has, and left where it holds wine or has work orders open.
 */
export function removalPlan(state: WineryState, ids: string[]) {
  const plan = {
    deleted: [] as Vessel[],
    archived: [] as Vessel[],
    /** With the batch each holds, if any, and the codes of its open work orders. */
    staying: [] as Array<{ vessel: Vessel; holding?: string; orders: string[] }>,
  }
  for (const id of ids) {
    const vessel = state.vessels.find((item) => item.id === id)
    if (!vessel) continue
    const removal = tankRemoval(vessel, state)
    if (removalProblem(removal)) plan.staying.push({ vessel, holding: removal.holding, orders: removal.openOrders.map((order) => order.code) })
    else if (removal.deletable) plan.deleted.push(vessel)
    else plan.archived.push(vessel)
  }
  return plan
}

/** Tanks added and taken off the map while the layout is edited, kept as drafts until it's saved. */
export interface TankDrafts {
  added: Vessel[]
  /** Saved tanks to delete, or archive where wine has been in them. */
  removed: string[]
}

/**
 * Saves the tanks added and taken off the map while the layout was edited (Emma 2026-12-28), all or none:
 * the new ones where they were placed, unless a tank has taken their names meanwhile, and the others
 * deleted, or archived where wine has been in them, unless they now hold wine or have open work orders.
 */
export const saveTankDrafts: Command<TankDrafts & { positions: Record<string, CellarLayoutPosition> }> = (
  state,
  { added, positions, removed },
  context,
) => {
  let next = state
  const changed = new Set<keyof WineryState>()
  const apply = (changes: Partial<WineryState>) => {
    for (const key of Object.keys(changes) as Array<keyof WineryState>) changed.add(key)
    next = { ...next, ...changes }
  }
  for (const id of removed) {
    const vessel = next.vessels.find((item) => item.id === id)
    // Gone already, deleted by someone else meanwhile.
    if (!vessel) continue
    apply((tankRemoval(vessel, next).deletable ? deleteTank : archiveTank)(next, id, context).changes)
  }
  const names = new Set(next.vessels.filter(inUse).map((vessel) => vessel.name.toLocaleLowerCase()))
  const taken = added.filter((vessel) => names.has(vessel.name.toLocaleLowerCase()))
  if (taken.length > 0) throw new CommandError(t.bulk.taken(taken.map(vesselLabel).join(', ')))
  if (added.length > 0) apply({ vessels: [...next.vessels, ...added], cellarLayout: { ...next.cellarLayout, ...positions } })
  return { changes: Object.fromEntries([...changed].map((key) => [key, next[key]])) as Partial<WineryState> }
}
