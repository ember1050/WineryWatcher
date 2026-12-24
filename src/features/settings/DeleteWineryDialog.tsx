import { useEffect, useState } from 'react'
import { downloadJson } from '../../lib/download'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { Input } from '../../ui/Input'
import { Note } from '../../ui/Note'

const d = strings.settings.data

/** How long the delete button waits after the dialog opens, so the owner stops to read. */
const WAIT_SECONDS = 10

/** What an owner gives to delete a shared winery: its name typed out, and their password. */
export interface WineryDeletion {
  name: string
  password: string
}

/**
 * Deletes a shared winery, for every member. It says what goes with it and
 * offers a backup; the owner types its name and their password, and the
 * button waits a few seconds. The server keeps a copy for 14 days.
 */
export function DeleteWineryDialog({
  members,
  name,
  onClose,
  onDelete,
}: {
  /** Everyone in the winery, the owner deleting it included. */
  members: number
  name: string
  onClose: () => void
  onDelete: (deletion: WineryDeletion) => Promise<void>
}) {
  const { state } = useWinery().data
  const [typed, setTyped] = useState('')
  const [password, setPassword] = useState('')
  const [wait, setWait] = useState(WAIT_SECONDS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const timer = window.setInterval(() => setWait((left) => Math.max(0, left - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const confirmed = typed.trim() === name.trim() && password !== ''
  const l = d.deleteLost
  const readings = state.batches.reduce((sum, batch) => sum + batch.observations.length, 0)
  const lost = [
    [state.batches.length, l.batches],
    [readings, l.readings],
    [state.vessels.length, l.tanks],
    [state.workOrders.length, l.workOrders],
    [state.treatmentApplications.length, l.treatments],
    [state.inventoryLots.length, l.lots],
    [members - 1, l.members],
  ] as const
  return (
    <Dialog eyebrow={d.deleteEyebrow} onClose={onClose} title={d.deleteTitle(name)}>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          if (!confirmed || wait > 0 || busy) return
          setBusy(true)
          setError(null)
          try {
            await onDelete({ name: typed.trim(), password })
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : String(caught))
            setBusy(false)
          }
        }}
      >
        <Note>{d.deleteWarning}</Note>
        <Note title={d.deleteLostTitle}>
          {lost
            .filter(([count]) => count > 0)
            .map(([count, line]) => line(count))
            .join('\n')}
        </Note>
        <div>
          <Button
            icon="download"
            onClick={() => downloadJson('winerywatcher-backup.json', { exportedAt: new Date().toISOString(), ...state })}
          >
            {d.deleteBackup}
          </Button>
        </div>
        <Field label={d.deleteConfirm(name)}>
          <Input autoComplete="off" onChange={(event) => setTyped(event.target.value)} value={typed} />
        </Field>
        <Field label={d.deletePassword}>
          <Input autoComplete="current-password" onChange={(event) => setPassword(event.target.value)} type="password" value={password} />
        </Field>
        {error && <FormError>{error}</FormError>}
        <DialogFooter>
          <Button onClick={onClose}>{strings.common.cancel}</Button>
          <Button disabled={!confirmed || wait > 0 || busy} type="submit" variant="danger">
            {busy ? d.deleting : wait > 0 ? d.deleteWait(wait) : d.deleteWinery}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
