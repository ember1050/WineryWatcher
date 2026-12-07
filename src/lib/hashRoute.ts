import { useSyncExternalStore } from 'react'

/**
 * Each history entry the app adds records how many steps it is from where the
 * app was opened, so Back can tell whether it would leave the app.
 */
interface EntryState {
  depth: number
  /** Set by go({ resume: true }); see resuming(). */
  resume?: boolean
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  window.addEventListener('hashchange', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
    window.removeEventListener('hashchange', listener)
  }
}

const currentHash = () => window.location.hash
const entry = (): EntryState => (window.history.state as EntryState | null) ?? { depth: 0 }

/** The address's # part, kept in step with Back, Forward, and go(). */
export const useHash = () => useSyncExternalStore(subscribe, currentHash)

/**
 * Shows another address. It adds a history entry, so Back returns here;
 * `replace` changes the current entry instead, for choices within a screen.
 */
export function go(hash: string, { replace = false, resume = false } = {}) {
  if (hash === window.location.hash && !resume) return
  const depth = entry().depth + (replace ? 0 : 1)
  const state: EntryState = resume ? { depth, resume } : { depth }
  if (replace) window.history.replaceState(state, '', hash)
  else window.history.pushState(state, '', hash)
  listeners.forEach((listener) => listener())
}

/** True when the current entry asked to pick up where this browser left off. */
export const resuming = () => entry().resume === true

/** Steps back within the app; when there's nothing to go back to, shows `fallback` in place of this entry instead. */
export function goBack(fallback: string) {
  if (entry().depth > 0) window.history.back()
  else go(fallback, { replace: true })
}
