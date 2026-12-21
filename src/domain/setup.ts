import { inUse } from './removal'
import type { Vessel } from './types'

export type SetupStepId = 'tanks' | 'settings' | 'team' | 'batch' | 'work' | 'stock'

export interface SetupStep {
  id: SetupStepId
  done: boolean
}

/**
 * A new winery's first steps, each done once its records show it. Looking
 * over the settings can't be read from records, so the caller says whether
 * a Cellar setup section of Settings has been opened.
 */
export function setupSteps(
  records: { vessels: Pick<Vessel, 'archivedAt'>[]; batches: unknown[]; workOrders: unknown[]; inventoryLots: unknown[] },
  { memberCount, settingsSeen, shared }: { memberCount: number; settingsSeen: boolean; shared: boolean },
): SetupStep[] {
  return [
    { id: 'tanks', done: records.vessels.some(inUse) },
    { id: 'settings', done: settingsSeen },
    ...(shared ? [{ id: 'team' as const, done: memberCount > 1 }] : []),
    { id: 'batch', done: records.batches.length > 0 },
    { id: 'work', done: records.workOrders.length > 0 },
    { id: 'stock', done: records.inventoryLots.length > 0 },
  ]
}
