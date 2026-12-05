import { formatDate, tankHistory } from '../../domain/domain'
import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { List, ListItem } from '../../ui/List'

const t = strings.tanks

/** The batches a tank has held, and when. */
export function TankHistoryDialog({
  onClose,
  onOpenBatch,
  vessel,
}: {
  onClose: () => void
  onOpenBatch: (batchId: string) => void
  vessel: Vessel
}) {
  const stays = tankHistory(vessel.id, useWinery().data.state.batches)
  return (
    <Dialog eyebrow={t.eyebrow} onClose={onClose} title={t.historyTitle(vessel.name)}>
      <List empty={t.historyEmpty} label={t.historyTitle(vessel.name)} scroll={false}>
        {stays.map(({ batch, from, to }) => (
          <ListItem
            actions={
              <Button aria-label={t.openBatch(batch.number)} onClick={() => onOpenBatch(batch.id)} size="small">
                {t.open}
              </Button>
            }
            key={`${batch.id}-${from}`}
            meta={to ? t.stay(formatDate(from), formatDate(to)) : t.stayNow(formatDate(from))}
            title={t.batchTitle(batch.number, batch.variety)}
          />
        ))}
      </List>
    </Dialog>
  )
}
