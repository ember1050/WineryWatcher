import { formatDate, formatVolume, isWaiting } from '../../domain/domain'
import type { Batch } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import styles from './WaitingBatches.module.css'

const w = strings.batches.waiting

/**
 * Batches that aren't in a tank yet, each with a way to put it in one. Shows
 * nothing while there are none.
 */
export function WaitingBatches({
  batches,
  onOpenBatch,
  onPutIn,
}: {
  batches: Batch[]
  onOpenBatch: (batchId: string) => void
  /** Left out for people who can't move wine. */
  onPutIn?: (batchId: string) => void
}) {
  const waiting = batches.filter(isWaiting)
  if (waiting.length === 0) return null
  return (
    <Panel className={styles.tray} description={w.count(waiting.length)} title={w.notInTank}>
      <List label={w.trayLabel} scroll={false}>
        {waiting.map((batch) => (
          <ListItem
            actions={
              <>
                {onPutIn && (
                  <Button onClick={() => onPutIn(batch.id)} size="small">
                    {w.putIn}
                  </Button>
                )}
                <Button
                  aria-label={strings.batches.list.open(batch.number)}
                  icon="chevron-right"
                  onClick={() => onOpenBatch(batch.id)}
                  size="small"
                  title={strings.batches.list.open(batch.number)}
                  variant="ghost"
                />
              </>
            }
            key={batch.id}
            // A dashed outline: a tank it isn't in yet.
            leading={<span aria-hidden="true" className={styles.mark} />}
            meta={w.waitingSince(formatVolume(batch.currentVolumeL), batch.variety, formatDate(batch.startedAt))}
            title={batch.number}
          />
        ))}
      </List>
    </Panel>
  )
}
