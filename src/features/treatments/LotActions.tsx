import { useState } from 'react'
import { winerySettings } from '../../domain/domain'
import type { InventoryLot } from '../../domain/types'
import { strings } from '../../strings'
import { editLot } from '../../systems/stock'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input, TextArea } from '../../ui/Input'
import { useDraft } from '../../ui/useDraft'
import styles from './LotActions.module.css'

const t = strings.stock

/** What the crew can do to a lot from its detail. */
export function LotActions({ lot }: { lot: InventoryLot }) {
  const { can } = useWinery()
  const [form, setForm] = useState<'details' | null>(null)
  if (!can.edit) return null
  const close = () => setForm(null)
  return (
    <div className={styles.actions}>
      {form === null && (
        <div className={styles.buttons}>
          <Button onClick={() => setForm('details')} size="small">
            {t.editDetails}
          </Button>
        </div>
      )}
      {form === 'details' && <DetailsForm lot={lot} onDone={close} />}
    </div>
  )
}

function DetailsForm({ lot, onDone }: { lot: InventoryLot; onDone: () => void }) {
  const { currency } = winerySettings(useWinery().data.state.settings)
  const save = useCommand(editLot)
  const [draft, bind] = useDraft({
    lotNumber: lot.lotNumber,
    lowStockAt: String(lot.lowStockAt),
    expiresAt: lot.expiresAt.slice(0, 10),
    price: lot.price === null || lot.price === undefined ? '' : String(lot.price),
    comment: lot.comment ?? '',
  })
  return (
    <InlineForm
      error={save.error}
      onCancel={onDone}
      onSubmit={() =>
        save.run({ ...draft, lotId: lot.id, expiresAt: new Date(`${draft.expiresAt}T12:00:00`).toISOString() }) &&
        onDone()
      }
      submitLabel={strings.common.save}
    >
      <Field label={t.lotNumber}>
        <Input {...bind('lotNumber')} />
      </Field>
      <Field label={t.lowStockAt}>
        <Input min="0" step="any" type="number" {...bind('lowStockAt')} />
      </Field>
      <Field label={t.expiresAt}>
        <Input type="date" {...bind('expiresAt')} />
      </Field>
      <Field label={t.price(lot.unit, currency)}>
        <Input min="0" step="any" type="number" {...bind('price')} />
      </Field>
      <Field label={t.comment} wide>
        <TextArea rows={2} {...bind('comment')} />
      </Field>
    </InlineForm>
  )
}
