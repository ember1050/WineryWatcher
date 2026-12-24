import { localDateTimeValue, winerySettings } from '../../domain/domain'
import { strings } from '../../strings'
import { receiveLot } from '../../systems/stock'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Input, Select, TextArea } from '../../ui/Input'
import { Note } from '../../ui/Note'
import { useDraft } from '../../ui/useDraft'

const t = strings.stock
const inAYear = () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

/** Records a supplier lot arriving, with its starting stock. */
export function ReceiveLotDialog({ onClose }: { onClose: () => void }) {
  const { settings, treatmentProducts } = useWinery().data.state
  const products = treatmentProducts.filter((product) => product.active)
  const { currency } = winerySettings(settings)
  const receive = useCommand(receiveLot)
  const [draft, bind] = useDraft({
    productId: products[0]?.id ?? '',
    lotNumber: '',
    quantity: '10',
    lowStockAt: '2',
    receivedAt: localDateTimeValue(),
    expiresAt: inAYear(),
    price: '',
    comment: '',
  })
  const unit = products.find((product) => product.id === draft.productId)?.inventoryUnit ?? ''
  return (
    <Dialog eyebrow={t.eyebrow} onClose={onClose} title={t.receiveTitle}>
      {products.length === 0 ? (
        <Note>{t.noProducts}</Note>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const done = receive.run({
              ...draft,
              receivedAt: new Date(draft.receivedAt).toISOString(),
              expiresAt: new Date(`${draft.expiresAt}T12:00:00`).toISOString(),
            })
            if (done) onClose()
          }}
        >
          <FormGrid>
            <Field label={t.product} wide>
              <Select {...bind('productId')}>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field hint={t.lotNumberHint} label={t.lotNumber} wide>
              <Input {...bind('lotNumber')} />
            </Field>
            <Field hint={unit} label={t.quantity}>
              <Input min="0.001" required step="any" type="number" {...bind('quantity')} />
            </Field>
            <Field hint={unit} label={t.lowStockAt}>
              <Input min="0" step="any" type="number" {...bind('lowStockAt')} />
            </Field>
            <Field label={t.receivedAt}>
              <Input required type="datetime-local" {...bind('receivedAt')} />
            </Field>
            <Field label={t.expiresAt}>
              <Input required type="date" {...bind('expiresAt')} />
            </Field>
            <Field hint={t.priceHint} label={t.price(unit, currency)} wide>
              <Input min="0" step="any" type="number" {...bind('price')} />
            </Field>
            <Field label={t.comment} wide>
              <TextArea rows={3} {...bind('comment')} />
            </Field>
          </FormGrid>
          {receive.error && <FormError>{receive.error}</FormError>}
          <DialogFooter>
            <Button onClick={onClose}>{strings.common.cancel}</Button>
            <Button icon="check" type="submit" variant="primary">
              {t.receive}
            </Button>
          </DialogFooter>
        </form>
      )}
    </Dialog>
  )
}
