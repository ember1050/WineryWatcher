import type { SupabaseClient } from '@supabase/supabase-js'
import { useState } from 'react'
import { renameWinery, toCloudError } from '../../storage/cloud/api'
import { strings } from '../../strings'
import { Field } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input } from '../../ui/Input'
import { Panel } from '../../ui/Panel'

const m = strings.members

/** Renames a shared winery for every member; owners only. */
export function WineryNamePanel({
  client,
  onChanged,
  wineryId,
  wineryName,
}: {
  client: SupabaseClient
  onChanged: () => Promise<void>
  wineryId: string
  wineryName: string
}) {
  const [draft, setDraft] = useState(wineryName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = draft.trim()
  const rename = async () => {
    setBusy(true)
    setError(null)
    try {
      await renameWinery(client, wineryId, name)
      await onChanged()
    } catch (caught) {
      setError(toCloudError(caught as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel description={m.wineryNameDescription} eyebrow={strings.settings.page.sections.preferences} padded title={m.wineryName}>
      <InlineForm
        error={error}
        onSubmit={() => void rename()}
        submitDisabled={busy || !name || name === wineryName}
        submitLabel={m.rename}
      >
        <Field label={m.wineryName}>
          <Input maxLength={120} onChange={(event) => setDraft(event.target.value)} value={draft} />
        </Field>
      </InlineForm>
    </Panel>
  )
}
