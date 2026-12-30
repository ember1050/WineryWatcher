import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { getSnapshot, listMyWineries, toCloudError, type MyWinery } from '../../storage/cloud/api'
import { stateFromRecords } from '../../storage/cloud/records'
import type { WineryState } from '../../storage/wineryData'
import { strings } from '../../strings'
import { copiedCount, copySetup, copySetupFrom, setupKinds, type SetupKind } from '../../systems/setupCopy'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { CheckboxField, Field, FormError } from '../../ui/Field'
import { Select } from '../../ui/Input'
import { Note } from '../../ui/Note'
import { Panel } from '../../ui/Panel'
import styles from './CopySetupPanel.module.css'

const c = strings.settings.copySetup

/**
 * Copies another of the owner's wineries' setup into this one, kinds chosen, with what each brings and what's
 * already here shown first (Emma 2026-12-29, 4B). Shown to owners who are in another winery.
 */
export function CopySetupPanel({ client, wineryId }: { client: SupabaseClient; wineryId: string }) {
  const { data } = useWinery()
  const copy = useCommand(copySetupFrom)
  const [others, setOthers] = useState<MyWinery[] | null>(null)
  const [fromId, setFromId] = useState('')
  const [source, setSource] = useState<{ id: string; state: WineryState } | null>(null)
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null)
  const [kinds, setKinds] = useState<SetupKind[]>([...setupKinds])

  useEffect(() => {
    let active = true
    listMyWineries(client)
      .then((rows) => {
        if (active) setOthers(rows.filter((row) => row.wineryId !== wineryId))
      })
      .catch(() => {
        if (active) setOthers([])
      })
    return () => {
      active = false
    }
  }, [client, wineryId])

  useEffect(() => {
    if (!fromId) return
    let active = true
    getSnapshot(client, fromId)
      .then((snapshot) => {
        if (active) setSource({ id: fromId, state: stateFromRecords(snapshot.records) })
      })
      .catch((caught) => {
        if (active) setFailed({ id: fromId, message: toCloudError(caught as Error).message })
      })
    return () => {
      active = false
    }
  }, [client, fromId])

  const loaded = source?.id === fromId ? source.state : null
  const loadError = failed?.id === fromId ? failed.message : null
  // What each kind brings on its own, beside it, and what the ticked ones bring together.
  const each = useMemo(() => (loaded ? copySetup(loaded, data.state, setupKinds) : null), [loaded, data.state])
  const chosen = useMemo(() => (loaded ? copySetup(loaded, data.state, kinds) : null), [loaded, data.state, kinds])
  if (!others || others.length === 0) return null

  const unique = (names: string[]) => [...new Set(names)]
  const also = chosen ? unique(setupKinds.filter((kind) => !kinds.includes(kind)).flatMap((kind) => chosen.copied[kind])) : []
  const skipped = chosen ? unique(kinds.flatMap((kind) => chosen.skipped[kind])) : []
  const toggle = (kind: SetupKind, on: boolean) =>
    setKinds((current) => setupKinds.filter((each) => (each === kind ? on : current.includes(each))))

  return (
    <Panel description={c.description} eyebrow={strings.settings.page.sections.data} padded title={c.title}>
      <div className={styles.copy}>
        <Field label={c.from}>
          <Select onChange={(event) => setFromId(event.target.value)} value={fromId}>
            <option value="">{c.choose}</option>
            {others.map((winery) => (
              <option key={winery.wineryId} value={winery.wineryId}>
                {winery.name}
              </option>
            ))}
          </Select>
        </Field>
        {fromId && !loaded && !loadError && <p className={styles.waiting}>{c.loading}</p>}
        {loadError && <FormError>{loadError}</FormError>}
        {loaded && each && chosen && (
          <>
            <fieldset className={styles.kinds}>
              <legend className={styles.legend}>{c.title}</legend>
              {setupKinds.map((kind) => (
                <CheckboxField
                  checked={kinds.includes(kind)}
                  key={kind}
                  label={
                    <span>
                      {c.kinds[kind]} <small className={styles.count}>{c.counts(each.copied[kind].length, each.skipped[kind].length)}</small>
                    </span>
                  }
                  onChange={(event) => toggle(kind, event.target.checked)}
                />
              ))}
            </fieldset>
            {also.length > 0 && <Note>{c.also(c.names(also))}</Note>}
            {skipped.length > 0 && <p className={styles.skipped}>{c.skipped(c.names(skipped))}</p>}
            {copy.error && <FormError>{copy.error}</FormError>}
            <div>
              <Button
                disabled={copiedCount(chosen) === 0}
                icon="copy"
                onClick={() =>
                  copy.run({ source: loaded, kinds, wineryName: others.find((winery) => winery.wineryId === fromId)?.name ?? '' })
                }
                variant="primary"
              >
                {c.copy}
              </Button>
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}
