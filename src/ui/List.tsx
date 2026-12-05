import { Children, type ReactNode } from 'react'
import { cx } from './cx'
import styles from './List.module.css'

/** A bordered list of items. Long lists scroll unless `scroll` is false. */
export function List({
  children,
  empty,
  label,
  scroll = true,
}: {
  children: ReactNode
  /** Shown instead when there are no items. */
  empty?: ReactNode
  label: string
  scroll?: boolean
}) {
  if (empty && Children.count(children) === 0) return <p className={styles.empty}>{empty}</p>
  return (
    <ul aria-label={label} className={cx(styles.list, scroll && styles.scroll)}>
      {children}
    </ul>
  )
}

/** One item: a title with optional lines under it, and actions at the end. Children replace the text, for example with a form. */
export function ListItem({
  actions,
  children,
  detail,
  leading,
  meta,
  title,
}: {
  actions?: ReactNode
  children?: ReactNode
  detail?: ReactNode
  /** Shown before the text, such as an avatar. */
  leading?: ReactNode
  meta?: ReactNode
  title?: ReactNode
}) {
  return (
    <li className={styles.item}>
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
