import { vesselLabel } from '../../domain/domain'
import type { Batch, Vessel } from '../../domain/types'
import { strings } from '../../strings'

/** What an order is for (Emma 2026-12-30, 7A): a tank, with whatever wine is in it, or a wine in no tank. */
export type TargetKey = `tank:${string}` | `wine:${string}`

export const tankKey = (vessel: Pick<Vessel, 'id'>): TargetKey => `tank:${vessel.id}`
/** A wine is chosen by its tank while it's in one. */
export const wineKey = (wine: Pick<Batch, 'id' | 'vesselId'>): TargetKey => (wine.vesselId ? `tank:${wine.vesselId}` : `wine:${wine.id}`)

export interface Target {
  key: TargetKey
  vessel?: Vessel
  /** The wine in the tank, or the wine itself. */
  wine?: Batch
}

/** The tanks and wines the keys name, as they are now; any no longer there are left out. */
export function targetsOf(keys: TargetKey[], vessels: Vessel[], batches: Batch[]): Target[] {
  return keys.flatMap((key): Target[] => {
    const id = key.slice(key.indexOf(':') + 1)
    if (key.startsWith('tank:')) {
      const vessel = vessels.find((item) => item.id === id)
      return vessel ? [{ key, vessel, wine: batches.find((item) => item.id === vessel.batchId) }] : []
    }
    const wine = batches.find((item) => item.id === id)
    return wine ? [{ key, wine }] : []
  })
}

/** What an order for it says it's for: the wine and its tank, an empty tank, or a wine in none. */
export const targetText = (target: Target) =>
  target.vessel ? strings.workOrders.perTank.target(vesselLabel(target.vessel), target.wine?.number) : (target.wine?.number ?? '')

/** How many are chosen, and of what: one or several, tanks too or only wines. */
export interface Choosing {
  one?: boolean
  winesOnly?: boolean
}

/** What the button and the window choosing them say. */
export function chooseText({ one = false, winesOnly = false }: Choosing) {
  const c = strings.workOrders.targets.choose
  return one ? (winesOnly ? c.wine : c.one) : winesOnly ? c.wines : c.any
}
