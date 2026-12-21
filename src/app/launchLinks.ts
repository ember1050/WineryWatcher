import { go } from '../lib/hashRoute'

// The Launch Handler API, which TypeScript doesn't describe yet.
interface LaunchParams {
  readonly targetURL?: string
}
interface LaunchQueue {
  setConsumer: (consumer: (params: LaunchParams) => void) => void
}

/** The address this window opened at, which the launch that opened it repeats. */
const openedAt = typeof window === 'undefined' ? '' : window.location.href

/**
 * Where a link that brought the installed app forward takes its window: the
 * link's page, unless the window shows it already or opened at it. Opening the
 * app itself names no page, so what's on screen stays.
 */
export function launchDestination(targetURL: string | undefined, current: Pick<Location, 'origin' | 'hash'>, opened = openedAt) {
  if (!targetURL || targetURL === opened) return null
  const target = new URL(targetURL)
  if (target.origin !== current.origin || !target.hash || target.hash === current.hash) return null
  return target.hash
}

if (typeof window !== 'undefined') {
  // Links into the installed app come to its open window (the manifest's launch_handler) rather than a new one.
  ;(window as Window & { launchQueue?: LaunchQueue }).launchQueue?.setConsumer((params) => {
    const hash = launchDestination(params.targetURL, window.location)
    if (hash) go(hash)
  })
}
