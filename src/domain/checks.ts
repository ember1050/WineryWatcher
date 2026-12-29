import { gravityFromBrix } from './density'
import type { Batch, FermentationPlan, ReadingSet, WinerySettings } from './types'

const HOUR_MS = 3_600_000

/** The reading set every winery starts with for fermentation checks: density and temperature. */
export const checkSetId = 'reading-fermentation-check'

/**
 * A wine's latest known density in SG, and when it was measured: its own last reading; for a part of a
 * wine in several tanks with none yet, the whole wine's; otherwise its starting sugar, at its start.
 */
export function knownDensity(batch: Batch, batches: Batch[]): { sg: number; at: string } | null {
  const own = batch.analyses.find((analysis) => analysis.id === 'density')
  if (own && own.value !== null && own.observedAt) return { sg: own.value, at: own.observedAt }
  const wine = batch.partOf ? batches.find((item) => item.id === batch.partOf) : undefined
  if (wine) return knownDensity(wine, batches)
  return batch.startingSugarBrix === null ? null : { sg: gravityFromBrix(batch.startingSugarBrix), at: batch.startedAt }
}

/** A wine in a tank ferments while it has an active plan, or its latest known density is above dry. */
export function isFermenting(batch: Batch, batches: Batch[], plans: FermentationPlan[], dryAtSg: number) {
  if (batch.status !== 'active' || batch.inParts || !batch.vesselId) return false
  if (plans.some((plan) => plan.batchId === batch.id && plan.status === 'active')) return true
  const density = knownDensity(batch, batches)
  return density !== null && density.sg > dryAtSg
}

/**
 * The fermenting wines due a fermentation check (Gärkontrolle, Emma 2026-12-28): those whose last
 * density reading is as old as the winery's interval, or that have none.
 */
export function checksDue(
  batches: Batch[],
  plans: FermentationPlan[],
  settings: Pick<WinerySettings, 'checkEveryHours' | 'dryAtSg'>,
  now: number,
) {
  return batches.filter((batch) => {
    if (!isFermenting(batch, batches, plans, settings.dryAtSg)) return false
    const density = knownDensity(batch, batches)
    return !density || now - Date.parse(density.at) >= settings.checkEveryHours * HOUR_MS
  })
}

/** The reading set a fermentation check measures: the one provided for it, or else the first with density. */
export const checkReadingSet = (sets: ReadingSet[]) =>
  sets.find((set) => set.id === checkSetId) ?? sets.find((set) => set.items.some((item) => item.metricId === 'density'))
