import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'
import styles from './Menu.module.css'

/** What a popup's button needs, to open it and say so to screen readers. */
export type PopupTriggerProps = {
  id: string
  'aria-controls': string
  'aria-expanded': boolean
  'aria-haspopup': 'menu' | 'dialog'
  onClick: () => void
}

/**
 * A button and what it opens, such as a menu or a few tips. What it opens
 * floats over everything, so a map or dialog doesn't cut it off, under the
 * button, or over it when there's no room below; it follows the button as the
 * page scrolls. A click elsewhere or Escape closes it.
 */
export function Popup({
  children,
  kind,
  label,
  onKeyDown,
  trigger,
}: {
  /** What it shows, given a way to close it that puts focus back on the button. */
  children: (close: () => void) => ReactNode
  kind: 'menu' | 'dialog'
  /** Names what it opens, for screen readers. */
  label: string
  onKeyDown?: (event: ReactKeyboardEvent<HTMLDivElement>) => void
  trigger: (props: PopupTriggerProps) => ReactNode
}) {
  const id = useId()
  const triggerId = useId()
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const close = () => {
    setOpen(false)
    document.getElementById(triggerId)?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    const node = panel.current
    if (!open || !node) return
    if ('showPopover' in node) node.showPopover()
    const place = () => {
      const box = anchor.current?.getBoundingClientRect()
      if (!box) return
      const own = node.getBoundingClientRect()
      const [gap, margin] = [4, 8]
      // The page's own width and height, without its scroll bars.
      const { clientHeight: height, clientWidth: width } = document.documentElement
      const below = box.bottom + gap + own.height <= height - margin || box.top - gap - own.height < margin
      node.style.top = `${below ? box.bottom + gap : box.top - gap - own.height}px`
      node.style.left = `${Math.max(margin, Math.min(box.left, width - margin - own.width))}px`
    }
    place()
    // A menu starts on its first item; a popup with fields, such as a filter, on its first field.
    if (kind === 'menu') node.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
    else node.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true })
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, kind])

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false)
    }
    // Caught first, so Escape closes this before anything else, such as full screen, sees it.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      document.getElementById(triggerId)?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open, triggerId])

  return (
    <span className={styles.anchor} ref={anchor}>
      {trigger({ id: triggerId, 'aria-controls': id, 'aria-expanded': open, 'aria-haspopup': kind, onClick: () => setOpen((current) => !current) })}
      {open && (
        <div
          aria-label={label}
          className={cx(styles.panel, kind === 'menu' && styles.menu)}
          id={id}
          onKeyDown={onKeyDown}
          popover="manual"
          ref={panel}
          role={kind}
        >
          {children(close)}
        </div>
      )}
    </span>
  )
}

export type MenuItem = {
  label: string
  onSelect: () => void
  /** Why it can't be used yet; it shows under the item, which stays greyed out. */
  unavailable?: string
  danger?: boolean
  /** A heading the item is listed under; items next to each other with the same one share it. */
  group?: string
  /** The likeliest choice: give it first. It's drawn stronger, with `note` under it. */
  suggested?: boolean
  /** A word or two under the item, such as why it's suggested. */
  note?: string
}

/** Up and down arrows, Home, and End move between a menu's items. */
function moveFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  const at = items.indexOf(document.activeElement as HTMLElement)
  const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key]
  if (next === undefined) return
  event.preventDefault()
  items[(next + items.length) % items.length]?.focus()
}

/** Items next to each other under the same heading, or none. */
function runsOf(items: MenuItem[]) {
  const runs: Array<{ group?: string; items: MenuItem[] }> = []
  for (const item of items) {
    const last = runs.at(-1)
    if (last && last.group === item.group) last.items.push(item)
    else runs.push({ group: item.group, items: [item] })
  }
  return runs
}

/** A button that opens a short list of actions, under headings if they have them. */
export function Menu({ items, label, trigger }: { items: MenuItem[]; label: string; trigger: (props: PopupTriggerProps) => ReactNode }) {
  return (
    <Popup kind="menu" label={label} onKeyDown={moveFocus} trigger={trigger}>
      {(close) => {
        const button = (item: MenuItem) => (
          <button
            aria-disabled={item.unavailable ? true : undefined}
            className={cx(styles.item, item.danger && styles.danger, item.suggested && styles.suggested)}
            key={item.label}
            onClick={() => {
              if (item.unavailable) return
              close()
              item.onSelect()
            }}
            role="menuitem"
            type="button"
          >
            {item.label}
            {(item.unavailable ?? item.note) && <small>{item.unavailable ?? item.note}</small>}
          </button>
        )
        return runsOf(items).map((run, index) =>
          run.group ? (
            <div aria-label={run.group} className={styles.group} key={`${run.group}-${index}`} role="group">
              <span aria-hidden="true" className={styles.heading}>
                {run.group}
              </span>
              {run.items.map(button)}
            </div>
          ) : (
            run.items.map(button)
          ),
        )
      }}
    </Popup>
  )
}
