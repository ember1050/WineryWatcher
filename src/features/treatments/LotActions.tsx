import { formatNumber } from '../../domain/format'
import { useState } from 'react'
import { winerySettings } from '../../domain/domain'
import type { InventoryLot } from '../../domain/types'
import { strings } from '../../strings'
import { closeLot, countLot, editLot, reopenLot, writeOffLot } from '../../systems/stock'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Field, FormError } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input, TextArea } from '../../ui/Input'
import { Note } from '../../ui/Note'
import { useDraft } from '../../ui/useDraft'
import styles from './LotActions.module.css'

const t = strings.stock

type FormName = 'count' | 'write-off' | 'close' | 'details'
type FormProps = { lot: InventoryLot; onDone: () => void }

/** What the crew can do to a lot from its detail. */
export function LotActions({ lot }: { lot: InventoryLot }) {
  const { can } = useWinery()
  const reopen = useCommand(reopenLot)
  const [form, setForm] = useState<FormName | null>(null)
  if (!can.edit) return null
  const close = () => setForm(null)
  const button = (name: FormName, label: string) => (
    <Button onClick={() => setForm(name)} size="small">
      {label}
    </Button>
  )
  return (
    <div className={styles.actions}>
      {form === null && (
        <div className={styles.buttons}>
          {lot.closedAt ? (
            <Button onClick={() => reopen.run(lot.id)} size="small">
              {t.reopen}
            </Button>
          ) : (
            <>
              {button('count', t.count)}
              {lot.currentQuantity > 0 && button('write-off', t.writeOff)}
              {button('close', t.close)}
            </>
          )}
          {button('details', t.editDetails)}
        </div>
      )}
      {reopen.error && <FormError>{reopen.error}</FormError>}
      {form === 'count' && <CountForm lot={lot} onDone={close} />}
      {form === 'write-off' && <WriteOffForm lot={lot} onDone={close} />}
      {form === 'close' && <CloseForm lot={lot} onDone={close} />}
      {form === 'details' && <DetailsForm lot={lot} onDone={close} />}
    </div>
  )
}

function CountForm({ lot, onDone }: FormProps) {
  const count = useCommand(countLot)
  const [draft, bind] = useDraft({ counted: String(lot.currentQuantity), reason: '' })
  return (
    <InlineForm
      error={count.error}
      focusFirst
      onCancel={onDone}
      onSubmit={() => count.run({ ...draft, lotId: lot.id }) && onDone()}
      submitLabel={t.saveCount}
    >
      <Field label={t.counted(lot.unit)}>
        <Input min="0" step="any" type="number" {...bind('counted')} />
      </Field>
      <Field label={strings.common.reason}>
        <Input {...bind('reason')} />
      </Field>
    </InlineForm>
  )
}

function WriteOffForm({ lot, onDone }: FormProps) {
  const writeOff = useCommand(writeOffLot)
  const [draft, bind] = useDraft({ quantity: '', reason: '' })
  return (
    <InlineForm
      error={writeOff.error}
      focusFirst
      onCancel={onDone}
      onSubmit={() => writeOff.run({ ...draft, lotId: lot.id }) && onDone()}
      submitLabel={t.writeOff}
    >
      <Field label={t.writeOffAmount(lot.unit)}>
        <Input min="0" step="any" type="number" {...bind('quantity')} />
      </Field>
      <Field label={strings.common.reason}>
        <Input {...bind('reason')} />
      </Field>
    </InlineForm>
  )
}

function CloseForm({ lot, onDone }: FormProps) {
  const closeIt = useCommand(closeLot)
  const [reason, setReason] = useState('')
  const left = lot.currentQuantity > 0
  return (
    <div className={styles.actions}>
      <Note>{left ? t.closeLeft(formatNumber(lot.currentQuantity), lot.unit) : t.closeEmpty}</Note>
      <InlineForm
        error={closeIt.error}
        focusFirst
        onCancel={onDone}
        onSubmit={() => closeIt.run({ lotId: lot.id, reason }) && onDone()}
        submitLabel={t.close}
      >
        {left && (
          <Field label={strings.common.reason}>
            <Input onChange={(event) => setReason(event.target.value)} value={reason} />
          </Field>
        )}
      </InlineForm>
    </div>
  )
}

function DetailsForm({ lot, onDone }: FormProps) {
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
      focusFirst
      onCancel={onDone}
      onSubmit={() =>
        save.run({ ...draft, lotId: lot.id, expiresAt: new Date(`${draft.expiresAt}T12:00:00`).toISOString() }) &&
        onDone()
      }
      submitLabel={strings.common.save}
    >
      <Field hint={t.lotNumberHint} label={t.lotNumber}>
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
