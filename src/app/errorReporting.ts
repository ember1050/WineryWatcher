// Reports unexpected errors from beta testers' browsers. A reporter is set
// only while someone is signed in to a shared winery.
type Reporter = (message: string, stack: string | undefined, context: Record<string, unknown>) => void

const MAX_REPORTS_PER_PAGE = 10
let reporter: Reporter | null = null
let sent = 0

export function setErrorReporter(next: Reporter | null) {
  reporter = next
}

export function reportAppError(error: unknown, context: Record<string, unknown> = {}) {
  if (!reporter || sent >= MAX_REPORTS_PER_PAGE) return
  sent += 1
  const message = error instanceof Error ? error.message : String(error)
  const stack = error instanceof Error ? error.stack : undefined
  try {
    reporter(message, stack, {
      ...context,
      page: window.location.pathname,
      userAgent: navigator.userAgent,
      online: navigator.onLine,
    })
  } catch {
    // Reporting must never cause another failure.
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) =>
    reportAppError(event.error ?? event.message, { source: 'window' }),
  )
  window.addEventListener('unhandledrejection', (event) =>
    reportAppError(event.reason, { source: 'promise' }),
  )
}
