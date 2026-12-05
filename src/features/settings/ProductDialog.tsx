import { useId } from 'react'
import { dosageUnits, inventoryUnits, type TreatmentProduct } from '../../domain/types'
import { strings } from '../../strings'
import { saveProduct } from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Input, Select, TextArea } from '../../ui/Input'
import { useDraft } from '../../ui/useDraft'

const s = strings.settings

/** Adds a treatment product, or edits the one given. */
export function ProductDialog({ onClose, product }: { onClose: () => void; product?: TreatmentProduct }) {
  const { inventoryLots, treatmentProducts } = useWinery().data.state
  const save = useCommand(saveProduct)
  const typesId = useId()
  const types = [...new Set(treatmentProducts.map((item) => item.type).filter(Boolean))].sort()
  const hasLots = product !== undefined && inventoryLots.some((lot) => lot.productId === product.id)
  const [draft, bind] = useDraft({
    name: product?.name ?? '',
    producer: product?.producer ?? '',
    standardDosage: String(product?.standardDosage ?? 10),
    dosageUnit: product?.dosageUnit ?? dosageUnits[0],
    inventoryUnit: product?.inventoryUnit ?? inventoryUnits[0],
    type: product?.type ?? '',
    packSize: product?.packSize ? String(product.packSize) : '',
    packUnit: product?.packUnit ?? product?.inventoryUnit ?? inventoryUnits[0],
    procedureName: product?.procedureName ?? '',
    procedure: product?.procedure ?? '',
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
          <Field label={s.products.type}>
            <Input list={typesId} {...bind('type')} />
            <datalist id={typesId}>
              {types.map((type) => (
                <option key={type} value={type} />
              ))}
            </datalist>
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
          <Field label={s.products.packSize}>
            <Input min="0" step="any" type="number" {...bind('packSize')} />
          </Field>
          <Field label={s.products.packUnit}>
            <Select {...bind('packUnit')}>
              {inventoryUnits.map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </Select>
          </Field>
          <Field label={s.products.procedureName} wide>
            <Input {...bind('procedureName')} />
          </Field>
          <Field hint={s.products.procedureHint} label={s.products.procedure} wide>
            <TextArea rows={4} {...bind('procedure')} />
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
