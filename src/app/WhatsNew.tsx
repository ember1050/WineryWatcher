import { useId, useState } from 'react'
import { changesSeen, markChangesSeen, releaseItems, releases, unseenChanges } from '../lib/changes'
import { strings } from '../strings'
import { Button } from '../ui/Button'
import styles from './WhatsNew.module.css'

/** What the versions since this browser last looked brought, over the page until it's put away. */
export function WhatsNew() {
  const titleId = useId()
  const [shown, setShown] = useState(() => unseenChanges(releases, changesSeen()))
  if (shown.length === 0) return null
  const w = strings.whatsNew
  return (
    <section aria-labelledby={titleId} className={styles.note}>
      <div className={styles.text}>
        <h2 id={titleId}>{w.title}</h2>
        {shown.map((release) => (
          <div key={release.version}>
            <h3>{w.version(release.version)}</h3>
            <ul>
              {releaseItems(release).map((item) => (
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
