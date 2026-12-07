import { useState } from 'react'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { Input } from '../../ui/Input'
import { Note } from '../../ui/Note'

const d = strings.settings.data

/** Deletes a shared winery after its name is typed, since nothing can bring it back. */
export function DeleteWineryDialog({
  name,
  onClose,
  onDelete,
}: {
  name: string
  onClose: () => void
  onDelete: () => Promise<void>
}) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmed = typed.trim() === name.trim()
  return (
    <Dialog eyebrow={d.deleteEyebrow} onClose={onClose} title={d.deleteTitle(name)}>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          if (!confirmed || busy) return
          setBusy(true)
          setError(null)
          try {
            await onDelete()
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : String(caught))
            setBusy(false)
          }
        }}
      >
        <Note>{d.deleteWarning}</Note>
        <Field label={d.deleteConfirm(name)}>
          <Input autoComplete="off" onChange={(event) => setTyped(event.target.value)} value={typed} />
        </Field>
        {error && <FormError>{error}</FormError>}
        <DialogFooter>
          <Button onClick={onClose}>{strings.common.cancel}</Button>
          <Button disabled={!confirmed || busy} type="submit" variant="danger">
            {busy ? d.deleting : d.deleteWinery}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
