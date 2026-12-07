import { cx } from './cx'
import styles from './StepMark.module.css'
import { Icon } from './ui'

/** A step's number in a circle, or a tick once it's done. */
export function StepMark({ done, number }: { done: boolean; number: number }) {
  return (
    <span aria-hidden="true" className={cx(styles.mark, done && styles.done)}>
      {done ? <Icon name="check" size={14} strokeWidth={2.6} /> : number}
    </span>
  )
}
