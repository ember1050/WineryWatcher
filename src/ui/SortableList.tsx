import type { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { cx } from './cx'
import { useRowMoves } from './rowMoves'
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
  const { announcement, dragging, listRef, moveWithKeys, startDrag } = useRowMoves({ count: items.length, moved, onMove })
  return (
    <>
      <ol aria-label={label} className={styles.list} ref={listRef}>
        {items.map((item) => (
          <li className={cx(styles.row, dragging === item.id && styles.dragging)} data-id={item.id} key={item.id}>
            <RowHandle
              label={handleLabel(item)}
              onKeyDown={(event) => moveWithKeys(event, item)}
              onPointerDown={(event) => startDrag(event, item.id)}
            />
            <div className={styles.content}>{render(item)}</div>
            {actions && <div className={styles.actions}>{actions(item)}</div>}
          </li>
        ))}
      </ol>
      <MoveAnnouncement>{announcement}</MoveAnnouncement>
    </>
  )
}

/** The grip a row is moved by. */
export function RowHandle({
  label,
  onKeyDown,
  onPointerDown,
}: {
  label: string
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void
}) {
  return (
    <button aria-label={label} className={styles.handle} onKeyDown={onKeyDown} onPointerDown={onPointerDown} title={label} type="button">
      <Icon name="grip" size={16} />
    </button>
  )
}

/** Where a move by keys is read out; not shown. */
export function MoveAnnouncement({ children }: { children: string }) {
  return (
    <span aria-live="polite" className={styles.announcement}>
      {children}
    </span>
  )
}
