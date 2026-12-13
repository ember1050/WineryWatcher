import { useId, useState } from 'react'
import { dosageUnitsOf, measuresIngredient, standardDoseText } from '../../domain/dosage'
import { formatNumber } from '../../domain/format'
import { inventoryUnits, type TreatmentProduct, type WebLink } from '../../domain/types'
import { strings } from '../../strings'
import { saveProduct } from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { CheckboxField, Field, FormError } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Input, Select, TextArea } from '../../ui/Input'
import { LinkEditor } from '../../ui/LinkEditor'
import { LinkList } from '../../ui/LinkList'
import { List, ListItem } from '../../ui/List'
import { Note } from '../../ui/Note'
import { useDraft } from '../../ui/useDraft'
import styles from './ProductDialog.module.css'

const s = strings.settings

/** A treatment product's details, for members who can't change it. */
export function ProductDetails({ onClose, product }: { onClose: () => void; product: TreatmentProduct }) {
  const p = s.products
  const facts: Array<[string, string]> = [
    [p.type, product.type],
    [p.producer, product.producer],
    [p.dosage, standardDoseText(product)],
    [p.strength, measuresIngredient(product) ? `${formatNumber(product.strength ?? 0)}%` : ''],
    [p.inventoryUnit, product.inventoryUnit],
    [p.packSize, product.packSize ? `${product.packSize} ${product.packUnit ?? product.inventoryUnit}` : ''],
  ]
  return (
    <Dialog eyebrow={p.dialogEyebrow} onClose={onClose} size="wide" title={product.name}>
      <div className={styles.details}>
        <List label={product.name} scroll={false}>
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <ListItem key={label} meta={value} title={label} />
            ))}
        </List>
        {product.procedure && <Note title={product.procedureName || p.procedure}>{product.procedure}</Note>}
        {(product.documents?.length ?? 0) > 0 && <LinkList label={p.documents} links={product.documents ?? []} />}
      </div>
      <DialogFooter>
        <Button onClick={onClose}>{strings.common.close}</Button>
      </DialogFooter>
    </Dialog>
  )
}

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
    dosageUnit: product?.dosageUnit ?? 'g/hL',
    inventoryUnit: product?.inventoryUnit ?? inventoryUnits[0],
    ingredient: product?.ingredient ?? '',
    strength: product?.strength ? String(product.strength) : '',
    type: product?.type ?? '',
    packSize: product?.packSize ? String(product.packSize) : '',
    packUnit: product?.packUnit ?? product?.inventoryUnit ?? inventoryUnits[0],
    procedureName: product?.procedureName ?? '',
    procedure: product?.procedure ?? '',
  })
  const [byIngredient, setByIngredient] = useState(product !== undefined && measuresIngredient(product))
  const [documents, setDocuments] = useState<WebLink[]>(product?.documents ?? [])
  const units = dosageUnitsOf(draft.inventoryUnit, byIngredient)
  // The stock unit or the ingredient can rule out the chosen unit; the first that suits stands in.
  const dosageUnit = units.includes(draft.dosageUnit) ? draft.dosageUnit : units[0]
  const ingredient = draft.ingredient.trim()
  const strength = Number(draft.strength)
  const strengthShown = draft.strength.trim() !== '' && strength > 0 && strength <= 100
  return (
    <Dialog eyebrow={s.products.dialogEyebrow} onClose={onClose} size="wide" title={product?.name ?? s.products.newTitle}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const dose = byIngredient ? {} : { ingredient: '', strength: '' }
          if (save.run({ ...draft, ...dose, dosageUnit, documents, id: product?.id })) onClose()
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
          <Field hint={hasLots ? s.products.unitLocked : undefined} label={s.products.inventoryUnit}>
            <Select disabled={hasLots} {...bind('inventoryUnit')}>
              {inventoryUnits.map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </Select>
          </Field>
          <CheckboxField
            checked={byIngredient}
            label={s.products.byIngredient}
            onChange={(event) => setByIngredient(event.target.checked)}
            wide
          />
          {byIngredient && (
            <>
              <Field label={s.products.ingredient}>
                <Input {...bind('ingredient')} />
              </Field>
              <Field
                hint={s.products.strengthHint(
                  draft.inventoryUnit === 'L',
                  ingredient,
                  strengthShown ? formatNumber(strength) : undefined,
                  strengthShown ? formatNumber(strength * 10) : undefined,
                )}
                label={s.products.strengthField}
              >
                <Input max="100" min="0.001" step="any" type="number" {...bind('strength')} />
              </Field>
            </>
          )}
          <Field label={byIngredient && ingredient ? s.products.dosageOf(ingredient) : s.products.dosage}>
            <Input min="0.01" step="any" type="number" {...bind('standardDosage')} />
          </Field>
          <Field label={s.products.dosageUnit}>
            <Select {...bind('dosageUnit')} value={dosageUnit}>
              {units.map((unit) => (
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
        <LinkEditor
          addLabel={s.products.addDocument}
          hint={s.products.documentsHint}
          legend={s.products.documents}
          links={documents}
          nameLabel={s.products.documentName}
          onChange={setDocuments}
        />
        {save.error && <FormError>{save.error}</FormError>}
        <DialogFooter>
          <Button onClick={onClose}>{strings.common.cancel}</Button>
          <Button icon="check" type="submit" variant="primary">
            {product ? strings.common.save : s.products.add}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
