import { formatDate, formatDateTime, tankHistory } from '../../domain/domain'
import type { SanitationRecord, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { LinkList } from '../../ui/LinkList'
import { List, ListItem } from '../../ui/List'

const t = strings.tanks

type Entry =
  | { kind: 'stay'; at: string; stay: ReturnType<typeof tankHistory>[number] }
  | { kind: 'cleaning'; at: string; cleaning: SanitationRecord }

/** A tank's links, then the batches it has held, its cleanings, and a barrel's care, newest first. */
export function TankHistoryDialog({
  onClose,
  onOpenBatch,
  vessel,
}: {
  onClose: () => void
  onOpenBatch: (batchId: string) => void
  vessel: Vessel
}) {
  const { batches, sanitationRecords } = useWinery().data.state
  const entries: Entry[] = [
    ...tankHistory(vessel.id, batches).map((stay) => ({ kind: 'stay' as const, at: stay.from, stay })),
    ...sanitationRecords
      .filter((cleaning) => cleaning.vesselId === vessel.id)
      .map((cleaning) => ({ kind: 'cleaning' as const, at: cleaning.at, cleaning })),
  ].sort((left, right) => Date.parse(right.at) - Date.parse(left.at))
  return (
    <Dialog eyebrow={t.eyebrow} onClose={onClose} title={t.historyTitle(vessel.name)}>
      <LinkList label={strings.links.title} links={vessel.links ?? []} />
      <List empty={t.historyEmpty} label={t.historyTitle(vessel.name)} scroll={false}>
        {entries.map((entry) => {
          if (entry.kind === 'cleaning') {
            const { at, by, id, kind, note } = entry.cleaning
            // Barrel care says what was done, with its note.
            const meta = t.cleanedBy(formatDateTime(at), by)
            return (
              <ListItem
                key={id}
                meta={note ? `${meta} · ${note}` : meta}
                title={kind ? strings.barrels.done[kind] : t.cleaned}
              />
            )
          }
          const { batch, from, to } = entry.stay
          return (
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
          )
        })}
      </List>
    </Dialog>
  )
}
