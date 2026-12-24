import { useState } from 'react'
import { forgetKept, keptToOffer, restoreKept } from '../storage/cloud/keptChanges'
import type { WineryData } from '../storage/wineryData'
import { strings } from '../strings'
import { Button } from '../ui/Button'
import { Dialog, DialogFooter } from '../ui/Dialog'

/** Names listed before the rest are counted. */
const LISTED = 8

/**
 * Changes the server refused because they came from an older version of the app, kept in this
 * browser (#7). Once a newer version opens the winery, they can be saved on the latest records,
 * or discarded. Closing the dialog leaves them for next time.
 */
export function KeptChangesDialog({ canEdit, data, storagePrefix }: { canEdit: boolean; data: WineryData; storagePrefix: string }) {
  const [kept, setKept] = useState(() => keptToOffer(storagePrefix))
  if (!kept) return null
  const k = strings.keptChanges
  const { leftOut } = restoreKept(kept, data.state)
  const listed = kept.names.slice(0, LISTED)
  const done = () => {
    forgetKept(storagePrefix)
    setKept(null)
  }
  return (
    <Dialog onClose={() => setKept(null)} title={k.title}>
      <p>{listed.length > 0 ? k.intro : k.introUnnamed}</p>
      {listed.length > 0 && (
        <ul>
          {listed.map((name) => (
            <li key={name}>{name}</li>
          ))}
          {kept.names.length > LISTED && <li>{k.more(kept.names.length - LISTED)}</li>}
        </ul>
      )}
      {leftOut > 0 && <p>{k.leftOut(leftOut)}</p>}
      <p>{canEdit ? k.choose : k.cantSave}</p>
      <DialogFooter>
        <Button onClick={done}>{k.discard}</Button>
        {canEdit && (
          <Button
            onClick={() => {
              // On the records as they are now, which may have changed since the dialog opened.
              data.replaceAll(restoreKept(kept, data.state).state)
              done()
            }}
            variant="primary"
          >
            {k.save}
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  )
}
