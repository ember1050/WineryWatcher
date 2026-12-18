import { useSyncExternalStore } from 'react'
import { getUpdateState, subscribeUpdate } from '../lib/appUpdate'
import { strings } from '../strings'
import { Button } from '../ui/Button'
import styles from './UpdateBanner.module.css'

/** Asks for a reload when a newer version is deployed, or when the server refused a save from this one (#7). */
export function UpdateBanner() {
  const state = useSyncExternalStore(subscribeUpdate, getUpdateState)
  if (state === 'current') return null
  const u = strings.update
  return (
    <div className={styles.banner} role={state === 'refused' ? 'alert' : 'status'}>
      <span>{state === 'refused' ? u.refused : u.ready}</span>
      <Button onClick={() => window.location.reload()} size="small" variant="primary">
        {u.reload}
      </Button>
    </div>
  )
}
