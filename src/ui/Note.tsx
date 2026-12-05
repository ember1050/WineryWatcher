import type { ReactNode } from 'react'
import styles from './Note.module.css'

/** A short boxed remark, such as why a page is read-only. Line breaks in the text are kept. */
export function Note({ children, title }: { children: ReactNode; title?: ReactNode }) {
  return (
    <div className={styles.note} role="note">
      {title && <strong className={styles.title}>{title}</strong>}
      {children}
    </div>
  )
}
