import { initialsFor } from '../domain/domain'
import styles from './Avatar.module.css'

/** A person's initials in a circle. */
export function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className={styles.avatar}>
      {initialsFor(name)}
    </span>
  )
}
