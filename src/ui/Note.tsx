import type { ReactNode } from 'react'
import styles from './Note.module.css'

/** A short boxed remark, such as why a page is read-only. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className={styles.note} role="note">
      {children}
    </p>
  )
}
