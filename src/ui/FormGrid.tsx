import type { ReactNode } from 'react'
import styles from './FormGrid.module.css'

/** Fields in two columns, one on narrow screens. A wide Field spans both. */
export function FormGrid({ children }: { children: ReactNode }) {
  return <div className={styles.grid}>{children}</div>
}
