import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import styles from './Tabs.module.css'

export interface Tab<T extends string> {
  id: T
  label: string
}

/** The ids that tie a tab to its panel. */
const tabIds = (prefix: string, id: string) => ({ tab: `${prefix}-tab-${id}`, panel: `${prefix}-panel-${id}` })

/**
 * A row of tabs that scrolls sideways when it doesn't fit. Arrow keys, Home,
 * and End move between tabs; the screen renders the chosen tab's panel.
 */
export function Tabs<T extends string>({
  idPrefix,
  label,
  onChange,
  tabs,
  value,
}: {
  idPrefix: string
  label: string
  onChange: (id: T) => void
  tabs: Tab<T>[]
  value: T
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  useEffect(() => {
    buttons.current.get(value)?.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'nearest' })
  }, [value])

  const keyDown = (event: KeyboardEvent) => {
    const index = tabs.findIndex((tab) => tab.id === value)
    const target = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    onChange(tabs[target].id)
    buttons.current.get(tabs[target].id)?.focus()
  }

  return (
    <div aria-label={label} className={styles.tabs} onKeyDown={keyDown} role="tablist">
      {tabs.map((tab) => {
        const ids = tabIds(idPrefix, tab.id)
        const selected = tab.id === value
        return (
          <button
            aria-controls={ids.panel}
            aria-selected={selected}
            className={styles.tab}
            id={ids.tab}
            key={tab.id}
            onClick={() => onChange(tab.id)}
            ref={(node) => {
              if (node) buttons.current.set(tab.id, node)
              else buttons.current.delete(tab.id)
            }}
            role="tab"
            tabIndex={selected ? 0 : -1}
            type="button"
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

/** The chosen tab's content, named by its tab. */
export function TabPanel({ children, id, idPrefix }: { children: ReactNode; id: string; idPrefix: string }) {
  const ids = tabIds(idPrefix, id)
  return (
    <div aria-labelledby={ids.tab} className={styles.panel} id={ids.panel} role="tabpanel">
      {children}
    </div>
  )
}
