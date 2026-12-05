import { dosageUnits, inventoryUnits, type TreatmentProduct } from '../../domain/types'
import { strings } from '../../strings'
import { saveProduct } from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Input, Select } from '../../ui/Input'
import { useDraft } from '../../ui/useDraft'

const s = strings.settings

/** Adds a treatment product, or edits the one given. */
export function ProductDialog({ onClose, product }: { onClose: () => void; product?: TreatmentProduct }) {
  const { inventoryLots } = useWinery().data.state
  const save = useCommand(saveProduct)
  const hasLots = product !== undefined && inventoryLots.some((lot) => lot.productId === product.id)
  const [draft, bind] = useDraft({
    name: product?.name ?? '',
    producer: product?.producer ?? '',
    standardDosage: String(product?.standardDosage ?? 10),
    dosageUnit: product?.dosageUnit ?? dosageUnits[0],
    inventoryUnit: product?.inventoryUnit ?? inventoryUnits[0],
  })
  return (
    <Dialog eyebrow={s.products.dialogEyebrow} onClose={onClose} title={product?.name ?? s.products.newTitle} wide>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (save.run({ ...draft, id: product?.id })) onClose()
        }}
      >
        <FormGrid>
          <Field label={s.name}>
            <Input {...bind('name')} />
          </Field>
          <Field label={s.products.producer}>
            <Input {...bind('producer')} />
          </Field>
          <Field label={s.products.dosage}>
            <Input min="0.01" step="any" type="number" {...bind('standardDosage')} />
          </Field>
          <Field label={s.products.dosageUnit}>
            <Select {...bind('dosageUnit')}>
              {dosageUnits.map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </Select>
          </Field>
          <Field hint={hasLots ? s.products.unitLocked : undefined} label={s.products.inventoryUnit}>
            <Select disabled={hasLots} {...bind('inventoryUnit')}>
              {inventoryUnits.map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        {save.error && <FormError>{save.error}</FormError>}
        <DialogFooter>
          <Button onClick={onClose}>{strings.common.cancel}</Button>
          <Button type="submit" variant="primary">
            {product ? strings.common.save : s.products.add}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
