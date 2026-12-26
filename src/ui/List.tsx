import { Children, type ReactNode, type Ref } from 'react'
import { cx } from './cx'
import styles from './List.module.css'

/** A bordered list of items. Long lists scroll unless `scroll` is false. */
export function List({
  children,
  empty,
  label,
  listRef,
  scroll = true,
}: {
  children: ReactNode
  /** Shown instead when there are no items. */
  empty?: ReactNode
  label: string
  /** For rows that can be moved (see useRowMoves). */
  listRef?: Ref<HTMLUListElement>
  scroll?: boolean
}) {
  if (empty && Children.count(children) === 0) return <p className={styles.empty}>{empty}</p>
  return (
    <ul aria-label={label} className={cx(styles.list, scroll && styles.scroll)} ref={listRef}>
      {children}
    </ul>
  )
}

/** One item: a title with optional lines under it, and actions at the end. Children replace the text, for example with a form. */
export function ListItem({
  actions,
  children,
  current = false,
  detail,
  dragging = false,
  id,
  leading,
  meta,
  title,
}: {
  actions?: ReactNode
  children?: ReactNode
  /** The item being edited elsewhere, such as in the form under its list. */
  current?: boolean
  detail?: ReactNode
  /** The row being dragged into place, lifted off the list. */
  dragging?: boolean
  /** The item's id, for moving rows. */
  id?: string
  /** Shown before the text, such as an avatar. */
  leading?: ReactNode
  meta?: ReactNode
  title?: ReactNode
}) {
  return (
    <li aria-current={current || undefined} className={cx(styles.item, dragging && styles.dragging, current && styles.current)} data-id={id}>
      {leading}
      {children ?? (
        <div className={styles.text}>
          <strong className={styles.title}>{title}</strong>
          {meta && <span className={styles.meta}>{meta}</span>}
          {detail && <span className={styles.detail}>{detail}</span>}
        </div>
      )}
      {actions && <div className={styles.actions}>{actions}</div>}
    </li>
  )
}
