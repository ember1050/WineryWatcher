import { localDateTimeValue, vesselLabel } from '../../domain/domain'
import type { BarrelCare, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { careForBarrels } from '../../systems/barrels'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Input } from '../../ui/Input'
import { useDraft } from '../../ui/useDraft'

const b = strings.barrels

/** Records sulfur burned in empty barrels, or their holding water filled or topped up. */
export function BarrelCareDialog({ kind, onClose, vesselIds }: { kind: BarrelCare; onClose: () => void; vesselIds: string[] }) {
  const { vessels } = useWinery().data.state
  const care = useCommand(careForBarrels)
  const [draft, bind] = useDraft({ at: localDateTimeValue(), note: '' })
  const names = vesselIds
    .map((id) => vessels.find((vessel) => vessel.id === id))
    .filter((vessel): vessel is Vessel => Boolean(vessel))
    .map(vesselLabel)
  return (
    <Dialog eyebrow={b.eyebrow(names)} onClose={onClose} title={b.action[kind]}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const at = new Date(draft.at)
          const done = care.run({ vesselIds, kind, at: Number.isNaN(at.getTime()) ? '' : at.toISOString(), note: draft.note })
          if (done) onClose()
        }}
      >
        <FormGrid>
          <Field label={b.when}>
            <Input required type="datetime-local" {...bind('at')} />
          </Field>
          <Field hint={b.noteHint[kind]} label={b.note}>
            <Input {...bind('note')} />
          </Field>
        </FormGrid>
        {care.error && <FormError>{care.error}</FormError>}
        <DialogFooter>
          <Button onClick={onClose}>{strings.common.cancel}</Button>
          <Button icon="check" type="submit" variant="primary">
            {b.action[kind]}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
