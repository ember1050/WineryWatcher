import { go, goBack } from '../lib/hashRoute'

export type ViewId =
  | 'cellar'
  | 'vessels'
  | 'batches'
  | 'work-orders'
  | 'treatments'
  | 'settings'

/** A workspace screen, and what it shows: a batch, cellar, settings section, or report. */
export interface Screen {
  view: ViewId
  item?: string
}

/** Where the app is, read from its address. */
export type Place =
  | { kind: 'welcome' }
  | { kind: 'demo'; screen: Screen }
  /** The shared wineries: one of them, or the list to choose from. */
  | { kind: 'wineries'; wineryId?: string; screen: Screen }
  /** An invite link: #join=<token>. */
  | { kind: 'join'; token: string }

const paths: Record<ViewId, string> = {
  cellar: 'cellars',
  vessels: 'tanks',
  batches: 'batches',
  'work-orders': 'work-orders',
  treatments: 'treatments',
  settings: 'settings',
}

export const demoBase = '#/demo'
export const wineriesBase = '#/wineries'
export const wineryBase = (wineryId: string) => `${wineriesBase}/${encodeURIComponent(wineryId)}`

const decode = (part: string) => {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

function parseScreen([path, item]: string[]): Screen {
  // Addresses from before Administration became Settings' cellar setup, and Winery its preferences.
  if (path === 'administration') return { view: 'settings', item: item ?? 'cellars' }
  if (path === 'settings' && item === 'winery') return { view: 'settings', item: 'preferences' }
  const view = (Object.keys(paths) as ViewId[]).find((id) => paths[id] === path)
  if (!view) return { view: 'cellar' }
  return item ? { view, item } : { view }
}

export function parsePlace(hash: string): Place {
  const join = /^#join=([0-9a-f]{48})$/i.exec(hash)
  if (join) return { kind: 'join', token: join[1].toLowerCase() }
  const [first, ...rest] = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decode)
  if (first === 'demo') return { kind: 'demo', screen: parseScreen(rest) }
  if (first === 'wineries') {
    const [wineryId, ...screen] = rest
    return wineryId ? { kind: 'wineries', wineryId, screen: parseScreen(screen) } : { kind: 'wineries', screen: { view: 'cellar' } }
  }
  return { kind: 'welcome' }
}

/** A screen's address under `base`; the cellar map without a chosen cellar is the base itself. */
export function screenHash(base: string, { view, item }: Screen) {
  if (view === 'cellar' && !item) return base
  return `${base}/${paths[view]}${item ? `/${encodeURIComponent(item)}` : ''}`
}

/** Moves between a workspace's screens. */
export interface Screens {
  /** Shows a screen; `replace` changes the current history entry instead of adding one. */
  show: (screen: Screen, options?: { replace?: boolean }) => void
  /** Back within the app when it can; otherwise shows `fallback` in place of this screen. */
  back: (fallback: Screen) => void
}

export const screensFor = (base: string): Screens => ({
  show: (screen, { replace = false } = {}) => go(screenHash(base, screen), { replace }),
  back: (fallback) => goBack(screenHash(base, fallback)),
})
