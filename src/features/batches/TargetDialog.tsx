import { targetLimitsC } from '../../domain/fermentation'
import type { Batch } from '../../domain/types'
import { strings } from '../../strings'
import { setTarget } from '../../systems/targets'
import { useCommand } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { Input } from '../../ui/Input'
import { useDraft } from '../../ui/useDraft'

const t = strings.targets

/** Sets or clears a batch's target temperature by hand. */
export function TargetDialog({ batch, onClose }: { batch: Batch; onClose: () => void }) {
  const save = useCommand(setTarget)
  const [draft, bind] = useDraft({ value: batch.targetTemperatureC === null ? '' : String(batch.targetTemperatureC) })
  const run = (value: string) => save.run({ batchId: batch.id, value }) && onClose()
  return (
    <Dialog eyebrow={batch.number} onClose={onClose} title={t.title}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          run(draft.value)
        }}
      >
        <Field hint={t.hint} label={t.label}>
          <Input
            autoFocus
            inputMode="decimal"
            max={targetLimitsC.max}
            min={targetLimitsC.min}
            step="any"
            type="number"
            {...bind('value')}
          />
        </Field>
        {save.error && <FormError>{save.error}</FormError>}
        <DialogFooter>
          {batch.targetTemperatureC !== null && <Button onClick={() => run('')}>{t.clear}</Button>}
          <Button onClick={onClose}>{strings.common.cancel}</Button>
          <Button icon="check" type="submit" variant="primary">
            {t.save}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
