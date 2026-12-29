import type { ReactNode } from 'react'
import styles from './ChoiceList.module.css'
import { cx } from './cx'
import { Icon } from './ui'

export interface Choice {
  id: string
  title: string
  description?: string
  /** Shown in the round mark: initials or an icon. */
  mark: ReactNode
  /** A short word beside the choice, such as Due, which also picks it out. */
  flag?: string
}

/** Large buttons for picking one way forward, such as a winery to open. */
export function ChoiceList({
  choices,
  label,
  onChoose,
}: {
  choices: Choice[]
  label: string
  onChoose: (id: string) => void
}) {
  return (
    <ul aria-label={label} className={styles.list}>
      {choices.map((choice) => (
        <li key={choice.id}>
          <button className={cx(styles.choice, choice.flag && styles.flagged)} onClick={() => onChoose(choice.id)} type="button">
            <span aria-hidden="true" className={styles.mark}>
              {choice.mark}
            </span>
            <span className={styles.text}>
              <strong>{choice.title}</strong>
              {choice.description && <small>{choice.description}</small>}
            </span>
            {choice.flag && <span className={styles.flag}>{choice.flag}</span>}
            <Icon name="chevron-right" size={16} />
          </button>
        </li>
      ))}
    </ul>
  )
}
