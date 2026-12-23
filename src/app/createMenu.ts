import type { ViewId } from './places'

/** What the header's + menu can start. */
export type CreateAction =
  | 'start'
  | 'reading'
  | 'treatment'
  | 'rack'
  | 'put-in'
  | 'split'
  | 'blend'
  | 'volume'
  | 'finish'
  | 'work-order'
  | 'receive-stock'
  | 'tank'

/** Where the + menu opens: the screen, the batch whose page is open if any, and what this person may do. */
export interface CreatePlace {
  view: ViewId
  batch?: { active: boolean; inTank: boolean }
  /** Owners add tanks. */
  canManage: boolean
  /** Whether the cellar on screen has tanks yet; until it does, an owner's likeliest step is adding one. */
  cellarHasTanks: boolean
}

/** The screen's likeliest action, if it has one. */
function suggestedAction(place: CreatePlace): CreateAction | undefined {
  if (place.batch) return place.batch.active ? 'reading' : undefined
  switch (place.view) {
    case 'cellar':
    case 'vessels':
      return place.canManage && !place.cellarHasTanks ? 'tank' : 'start'
    case 'batches':
      return 'start'
    case 'work-orders':
      return 'work-order'
    case 'treatments':
      return 'receive-stock'
    default:
      return undefined
  }
}

/**
 * The + menu's actions: the screen's likeliest first, then what's done to a
 * batch (the open one, or one asked for), then new records. The suggested
 * action isn't listed again in its group. A finished batch's page offers no
 * batch actions; a batch not in a tank is put in one rather than racked.
 */
export function createActions(place: CreatePlace) {
  const suggested = suggestedAction(place)
  const forBatch: CreateAction[] =
    place.batch && !place.batch.active
      ? []
      : ['reading', 'treatment', place.batch && !place.batch.inTank ? 'put-in' : 'rack', 'split', 'blend', 'volume', 'finish']
  const fresh: CreateAction[] = ['start', 'work-order', 'receive-stock', ...(place.canManage ? ['tank' as const] : [])]
  return {
    suggested,
    forBatch: forBatch.filter((action) => action !== suggested),
    fresh: fresh.filter((action) => action !== suggested),
  }
}
