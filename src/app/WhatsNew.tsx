import { useId, useState } from 'react'
import { formatDay, localDay } from '../domain/format'
import { changeDays, changesSeen, markChangesSeen, unseenChanges } from '../lib/changes'
import { strings } from '../strings'
import { Button } from '../ui/Button'
import styles from './WhatsNew.module.css'

/** What changed since this browser last looked, over the page until it's put away. */
export function WhatsNew() {
  const titleId = useId()
  const [days, setDays] = useState(() => unseenChanges(changeDays, changesSeen()))
  if (days.length === 0) return null
  const w = strings.whatsNew
  return (
    <section aria-labelledby={titleId} className={styles.note}>
      <div className={styles.text}>
        <h2 id={titleId}>{w.title}</h2>
        {days.map((day) => (
          <div key={day.date}>
            <h3>{formatDay(localDay(day.date) ?? day.date)}</h3>
            <ul>
              {day.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className={styles.actions}>
        <a href={w.allUrl} rel="noreferrer" target="_blank">
          {w.all}
        </a>
        <Button
          icon="check"
          onClick={() => {
            markChangesSeen()
            setDays([])
          }}
          size="small"
          variant="primary"
        >
          {w.dismiss}
        </Button>
      </div>
    </section>
  )
}
