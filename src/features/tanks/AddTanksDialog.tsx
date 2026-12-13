import { useState } from 'react'
import { tankRun, nextTankName } from '../../domain/domain'
import { sectionChoice } from '../../domain/layout'
import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { addTanks, maxTanksAtOnce, tankTypes } from '../../systems/tanks'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Input, Select } from '../../ui/Input'
import { useDraft } from '../../ui/useDraft'
import { SectionField } from './SectionField'

const t = strings.tanks
const b = t.bulk

/** Adds a numbered run of tanks to a cellar in one go, such as T01 to T12. */
/** onAdded receives the cellar the tanks went into, so the map can show it. */
export function AddTanksDialog({
  cellarId,
  onAdded,
  onClose,
}: {
  cellarId: string
  onAdded: (cellarId: string) => void
  onClose: () => void
}) {
  const { cellars, cellarSections, vessels } = useWinery().data.state
  const add = useCommand(addTanks)
  const last = vessels.at(-1)
  const [draft, bind] = useDraft({
    cellarId,
    first: last ? nextTankName(last.name, vessels) : 'T01',
    count: '6',
    capacityL: last ? String(last.capacityL) : '',
    // A run continues the last tank's kind, unless that kind is no longer offered.
    tankType: (last && tankTypes.includes(last.tankType) ? last.tankType : 'standard') as Vessel['tankType'],
  })
  const [sectionId, setSectionId] = useState('')
  const count = Number(draft.count)
  const names = Number.isInteger(count) && count >= 1 && count <= maxTanksAtOnce ? tankRun(draft.first, count) : null
  return (
    <Dialog eyebrow={t.configEyebrow} onClose={onClose} size="wide" title={b.title}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (add.run({ ...draft, sectionId: sectionChoice(cellarSections, draft.cellarId, sectionId).sectionId })) {
            onAdded(draft.cellarId)
          }
        }}
      >
        <FormGrid>
          <Field label={t.cellar}>
            <Select {...bind('cellarId')}>
              {cellars.map((cellar) => (
                <option key={cellar.id} value={cellar.id}>
                  {cellar.name}
                </option>
              ))}
            </Select>
          </Field>
          <SectionField cellarId={draft.cellarId} hint={b.sectionHint} onChange={setSectionId} value={sectionId} />
          <Field hint={names ? b.preview(count, names[0], names[count - 1]) : b.firstHint} label={b.first}>
            <Input required {...bind('first')} />
          </Field>
          <Field label={b.count}>
            <Input max={maxTanksAtOnce} min="1" required step="1" type="number" {...bind('count')} />
          </Field>
          <Field hint={draft.tankType === 'barrel' ? t.barrelCapacity : undefined} label={t.capacity}>
            <Input min="1" required type="number" {...bind('capacityL')} />
          </Field>
          <Field label={t.type}>
            <Select {...bind('tankType')}>
              {tankTypes.map((type) => (
                <option key={type} value={type}>
                  {t.types[type]}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        {add.error && <FormError>{add.error}</FormError>}
        <DialogFooter>
          <Button onClick={onClose}>{strings.common.cancel}</Button>
          <Button icon="check" type="submit" variant="primary">
            {b.submit(names ? count : 0, draft.tankType === 'barrel')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
