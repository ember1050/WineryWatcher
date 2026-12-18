// Notices when this tab runs an older version of the app than the one deployed (#7). A tab keeps
// the code it loaded until it's reloaded, so this compares the page's entry script with the one
// the live index.html names. When someone comes back to the tab after a while and a reload would
// lose nothing, the tab reloads; otherwise it says a new version is ready. A save the server
// refused as coming from an older version says so too, as that change wasn't saved.

export type UpdateState = 'current' | 'ready' | 'refused'

/** Being away at least this long, then coming back, lets the tab reload itself. */
const AWAY_MS = 10_000
/** How often a tab on screen checks for a new version. */
const CHECK_MS = 10 * 60_000

let state: UpdateState = 'current'
const listeners = new Set<() => void>()
const holds = new Set<() => boolean>()

function setState(next: UpdateState) {
  // A refused save says more than a version being ready, so it isn't replaced.
  if (state === next || state === 'refused') return
  state = next
  listeners.forEach((listener) => listener())
}

export const getUpdateState = () => state

export function subscribeUpdate(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Keeps the tab from reloading itself while `busy` says a reload would lose something, such as changes still saving. */
export function holdReload(busy: () => boolean) {
  holds.add(busy)
  return () => {
    holds.delete(busy)
  }
}

/** The server refused a save from this version of the app, so that change wasn't saved. */
export function reportRefused() {
  setState('refused')
}

/** The file name of the first module script in some HTML, such as "index-CPCxgHSs.js". */
export function entryScript(html: string) {
  for (const tag of html.match(/<script\b[^>]*>/gi) ?? []) {
    if (!/\btype=["']module["']/i.test(tag)) continue
    const src = /\bsrc=["']([^"']+)["']/i.exec(tag)?.[1]
    if (src) return src.split('/').pop() ?? null
  }
  return null
}

const typed = (field: Element) =>
  field instanceof HTMLTextAreaElement ||
  (field instanceof HTMLInputElement &&
    !['checkbox', 'radio', 'button', 'submit', 'reset', 'hidden', 'range', 'color', 'file'].includes(field.type))

/**
 * Forms someone has typed or chosen something in. A form's defaults aren't edits, so a value alone
 * can't tell; a form stays edited until it closes or the page moves on, even if emptied again.
 */
const edited = new WeakSet<HTMLFormElement>()

/**
 * Whether reloading now would lose nothing: no dialog open, no editor marked data-editing, no
 * form edited, no field being typed in or holding text outside a form, and nothing held, such as
 * a shared winery's changes still saving.
 */
export function reloadIsSafe() {
  if (document.querySelector('dialog[open], [data-editing]')) return false
  const active = document.activeElement
  if (active && (typed(active) || (active instanceof HTMLElement && active.isContentEditable))) return false
  if ([...document.querySelectorAll('form')].some((form) => edited.has(form))) return false
  for (const field of document.querySelectorAll('input, textarea')) {
    if (typed(field) && !field.closest('form') && (field as HTMLInputElement | HTMLTextAreaElement).value.trim() !== '') return false
  }
  return ![...holds].some((busy) => busy())
}

let checking = false
let awaySince: number | null = null

async function check(returning: boolean) {
  const script = document.querySelector('script[type="module"][src]')
  const running = script ? entryScript(script.outerHTML) : null
  if (!running || checking) return
  if (state === 'current') {
    checking = true
    try {
      const response = await fetch(import.meta.env.BASE_URL, { cache: 'no-store' })
      const live = response.ok ? entryScript(await response.text()) : null
      if (live && live !== running) setState('ready')
    } catch {
      // Offline: coming back, focus, or the next check tries again.
    } finally {
      checking = false
    }
  }
  if (returning && state !== 'current' && reloadIsSafe()) window.location.reload()
}

function leave() {
  awaySince ??= Date.now()
}

function comeBack() {
  const returning = awaySince !== null && Date.now() - awaySince >= AWAY_MS
  awaySince = null
  void check(returning)
}

if (typeof window !== 'undefined' && import.meta.env.PROD) {
  const markEdited = (event: Event) => {
    const form = event.target instanceof Element ? event.target.closest('form') : null
    if (form) edited.add(form)
  }
  document.addEventListener('input', markEdited, true)
  document.addEventListener('change', markEdited, true)
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? leave() : comeBack()))
  window.addEventListener('blur', leave)
  window.addEventListener('focus', comeBack)
  window.addEventListener('online', () => void check(false))
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void check(false)
  }, CHECK_MS)
}
