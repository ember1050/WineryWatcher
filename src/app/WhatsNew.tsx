import { useId, useState } from 'react'
import { changesSeen, markChangesSeen, releaseItems, releases, unseenChanges } from '../lib/changes'
import { strings } from '../strings'
import { Button } from '../ui/Button'
import styles from './WhatsNew.module.css'

/**
 * What the newest version brought, over the page until it's put away. Older versions this
 * browser missed are counted, not listed, so the note stays short however many there were.
 */
export function WhatsNew() {
  const titleId = useId()
  const [shown, setShown] = useState(() => unseenChanges(releases, changesSeen()))
  if (shown.length === 0) return null
  const [newest] = shown
  const earlier = shown.length - 1
  const w = strings.whatsNew
  return (
    <section aria-labelledby={titleId} className={styles.note}>
      <div className={styles.text}>
        <h2 id={titleId}>{w.title}</h2>
        <h3>{w.version(newest.version)}</h3>
        <ul>
          {releaseItems(newest).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        {earlier > 0 && <p className={styles.earlier}>{w.earlier(earlier)}</p>}
      </div>
      <div className={styles.actions}>
        <a href={w.allUrl} rel="noreferrer" target="_blank">
          {w.all}
        </a>
        <Button
          icon="check"
          onClick={() => {
            markChangesSeen()
            setShown([])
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
