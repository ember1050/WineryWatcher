import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { formatDateTime } from '../../domain/domain'
import { listActivity, toCloudError, type ActivityEntry, type ActivityFilter, type Member } from '../../storage/cloud/api'
import { namedRecords, type NamedRecord } from '../../storage/cloud/records'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Field, FormError } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Input, Select } from '../../ui/Input'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import { useDraft } from '../../ui/useDraft'
import styles from './ActivityPanel.module.css'

const a = strings.activityLog
const pageSize = 50
/** Records named under each save before the rest are counted. */
const namesShown = 8

const kindOptions = Object.entries(a.kinds)
  .map(([collection, [, many]]) => ({ collection, label: many.charAt(0).toUpperCase() + many.slice(1) }))
  .sort((left, right) => left.label.localeCompare(right.label))

/** The start of a local day given as YYYY-MM-DD, `days` later, as an ISO time. */
function dayStart(date: string, days = 0) {
  const at = new Date(`${date}T00:00:00`)
  at.setDate(at.getDate() + days)
  return at.toISOString()
}

type Page = { key: string; entries: ActivityEntry[]; more: boolean; error: string | null }

/**
 * Settings › Activity, for owners of a shared winery: every save, newest first,
 * with who made it, when, and the records it changed, filtered by person,
 * kind of record, and dates.
 */
export function ActivityPanel({
  client,
  members,
  onOpenBatch,
  wineryId,
}: {
  client: SupabaseClient
  members: Member[]
  onOpenBatch: (batchId: string) => void
  wineryId: string
}) {
  const { state } = useWinery().data
  const [draft, bind] = useDraft({ actorId: '', collection: '', from: '', to: '' })
  const filter: ActivityFilter = {
    actorId: draft.actorId || undefined,
    collection: draft.collection || undefined,
    since: draft.from ? dayStart(draft.from) : undefined,
    until: draft.to ? dayStart(draft.to, 1) : undefined,
  }
  const key = JSON.stringify(filter)
  const [page, setPage] = useState<Page | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    listActivity(client, wineryId, JSON.parse(key) as ActivityFilter, undefined, pageSize).then(
      (entries) => active && setPage({ key, entries, more: entries.length === pageSize, error: null }),
      (caught) => active && setPage({ key, entries: [], more: false, error: toCloudError(caught as Error).message }),
    )
    return () => {
      active = false
    }
  }, [client, key, wineryId])

  // Until this filter's first page arrives, show that it's loading.
  const current = page?.key === key ? page : null
  const showOlder = async (shown: Page) => {
    setBusy(true)
    try {
      const entries = await listActivity(client, wineryId, filter, shown.entries.at(-1)?.id, pageSize)
      setPage((latest) =>
        latest?.key === shown.key
          ? { ...latest, entries: [...latest.entries, ...entries], more: entries.length === pageSize, error: null }
          : latest,
      )
    } catch (caught) {
      setPage((latest) => (latest?.key === shown.key ? { ...latest, error: toCloudError(caught as Error).message } : latest))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel description={a.description} eyebrow={strings.settings.page.sections.activity} padded title={a.title}>
      <FormGrid>
        <Field label={a.person}>
          <Select {...bind('actorId')}>
            <option value="">{a.everyone}</option>
            {members.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.displayName}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={a.records}>
          <Select {...bind('collection')}>
            <option value="">{a.allRecords}</option>
            {kindOptions.map((option) => (
              <option key={option.collection} value={option.collection}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={a.from}>
          <Input max={draft.to || undefined} type="date" {...bind('from')} />
        </Field>
        <Field label={a.to}>
          <Input min={draft.from || undefined} type="date" {...bind('to')} />
        </Field>
      </FormGrid>
      {current?.error && <FormError>{current.error}</FormError>}
      {current ? (
        <List empty={current.error ? undefined : a.empty} label={a.label} scroll={false}>
          {current.entries.map((entry) => {
            const named = namedRecords(entry.changes, state, filter.collection)
            return (
              <ListItem
                detail={named.length > 0 && <Names named={named} onOpenBatch={onOpenBatch} />}
                key={entry.id}
                meta={a.meta(entry.actorName ?? a.formerMember, formatDateTime(entry.createdAt))}
                title={entry.summary}
              />
            )
          })}
        </List>
      ) : (
        <p className={styles.status} role="status">
          {a.loading}
        </p>
      )}
      {current?.more && (
        <div className={styles.more}>
          <Button disabled={busy} onClick={() => void showOlder(current)}>
            {a.older}
          </Button>
        </div>
      )}
    </Panel>
  )
}

/** The records a save changed, by name; batches open. */
function Names({ named, onOpenBatch }: { named: NamedRecord[]; onOpenBatch: (batchId: string) => void }) {
  const shown = named.slice(0, namesShown)
  return (
    <span className={styles.names}>
      {shown.map((record, index) => (
        <span key={`${record.collection}/${record.id}`}>
          {index > 0 && ', '}
          {record.collection === 'batches' ? (
            <button
              aria-label={a.openBatch(record.name)}
              className={styles.batch}
              onClick={() => onOpenBatch(record.id)}
              type="button"
            >
              {record.name}
            </button>
          ) : (
            record.name
          )}
        </span>
      ))}
      {named.length > shown.length && ` ${a.more(named.length - shown.length)}`}
    </span>
  )
}
