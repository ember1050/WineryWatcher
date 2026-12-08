import { cx } from './cx'
import styles from './StepMark.module.css'

/** A step's number in a circle, filled in once the step is done. */
export function StepMark({ done, number }: { done: boolean; number: number }) {
  return (
    <span aria-hidden="true" className={cx(styles.mark, done && styles.done)}>
      {number}
    </span>
  )
}
