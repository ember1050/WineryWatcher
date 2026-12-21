import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { cx } from './cx'
import styles from './SortableList.module.css'
import { Icon } from './ui'

/**
 * Rows people put in order: drag one by its handle, or focus the handle and
 * use the up and down arrow keys. `onMove` gets the ids in their new order.
 */
export function SortableList<T extends { id: string }>({
  actions,
  handleLabel,
  items,
  label,
  moved,
  onMove,
  render,
}: {
  /** Buttons at the end of a row, such as removing it. */
  actions?: (item: T) => ReactNode
  /** The handle's name, saying how to move the row. */
  handleLabel: (item: T) => string
  items: T[]
  label: string
  /** Read out after the arrow keys move a row, such as "pH is 2 of 4." */
  moved: (item: T, position: number, count: number) => string
  onMove: (ids: string[]) => void
  render: (item: T) => ReactNode
}) {
  const list = useRef<HTMLOListElement>(null)
  // A drag outlives the render it started in, so it calls the latest onMove.
  const onMoveRef = useRef(onMove)
  useEffect(() => {
    onMoveRef.current = onMove
  })
  const [dragging, setDragging] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  /** The rows' ids in the order they're shown. */
  const shownIds = () => [...(list.current?.children ?? [])].map((row) => (row as HTMLElement).dataset.id ?? '')

  const place = (id: string, index: number) => {
    const others = shownIds().filter((rowId) => rowId !== id)
    if (index < 0 || index > others.length || shownIds().indexOf(id) === index) return false
    others.splice(index, 0, id)
    onMoveRef.current(others)
    return true
  }

  // Window listeners follow the pointer even as rows move under it, which ends a pointer capture.
  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0) return
    event.preventDefault()
    setDragging(id)
    // The row goes before the first other row whose middle is below the pointer.
    const follow = (move: PointerEvent) => {
      const rows = [...(list.current?.children ?? [])].filter((row) => (row as HTMLElement).dataset.id !== id)
      const below = rows.findIndex((row) => {
        const box = row.getBoundingClientRect()
        return move.clientY < box.top + box.height / 2
      })
      place(id, below < 0 ? rows.length : below)
    }
    const stop = () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      setDragging(null)
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  const moveWithKeys = (event: KeyboardEvent<HTMLButtonElement>, item: T) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!by) return
    event.preventDefault()
    const index = shownIds().indexOf(item.id) + by
    if (place(item.id, index)) setAnnouncement(moved(item, index + 1, items.length))
  }

  return (
    <>
      <ol aria-label={label} className={styles.list} ref={list}>
        {items.map((item) => (
          <li className={cx(styles.row, dragging === item.id && styles.dragging)} data-id={item.id} key={item.id}>
            <button
              aria-label={handleLabel(item)}
              className={styles.handle}
              onKeyDown={(event) => moveWithKeys(event, item)}
              onPointerDown={(event) => startDrag(event, item.id)}
              title={handleLabel(item)}
              type="button"
            >
              <Icon name="grip" size={16} />
            </button>
            <div className={styles.content}>{render(item)}</div>
            {actions && <div className={styles.actions}>{actions(item)}</div>}
          </li>
        ))}
      </ol>
      <span aria-live="polite" className={styles.announcement}>
        {announcement}
      </span>
    </>
  )
}
