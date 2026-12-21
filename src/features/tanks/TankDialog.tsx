import { useState } from 'react'
import { localDateTimeValue, vesselLabel } from '../../domain/domain'
import { sectionChoice } from '../../domain/layout'
import { inUse, tankRemoval } from '../../domain/removal'
import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { archiveTank, deleteTank, removalProblem, saveTank, tankTypes } from '../../systems/tanks'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field, FormError } from '../../ui/Field'
import { FormGrid } from '../../ui/FormGrid'
import { Input, Select } from '../../ui/Input'
import { LinkEditor } from '../../ui/LinkEditor'
import { useDraft } from '../../ui/useDraft'
import { SectionField } from './SectionField'
import { TankTypePicker } from './TankTypePicker'
import styles from './TankDialog.module.css'

const t = strings.tanks

/**
 * Adds a tank to a cellar, or edits the one given: archiving it, or deleting
 * it if no wine has been in it. An archived tank opens to be restored.
 */
export function TankDialog({
  cellarId,
  onClose,
  onSaved,
  vessel,
}: {
  cellarId: string
  onClose: () => void
  /** Called with the cellar the tank is in, once saved. */
  onSaved: (cellarId: string) => void
  vessel?: Vessel
}) {
  const { state } = useWinery().data
  const { cellars, cellarSections } = state
  const save = useCommand(saveTank)
  const remove = useCommand(deleteTank)
  const archive = useCommand(archiveTank)
  const restoring = vessel !== undefined && !inUse(vessel)
  // An archived tank whose cellar has since been deleted comes back into the one on screen.
  const homeCellarId = vessel && cellars.some((cellar) => cellar.id === vessel.cellarId) ? vessel.cellarId : cellarId
  const [draft, bind] = useDraft({
    cellarId: homeCellarId,
    prefix: vessel?.prefix ?? '',
    name: vessel?.name ?? '',
    description: vessel?.description ?? '',
    capacityL: String(vessel?.capacityL ?? 5000),
    tankType: vessel?.tankType ?? ('standard' as Vessel['tankType']),
    cleanliness: vessel?.cleanliness ?? ('clean' as Vessel['cleanliness']),
    lastSanitizedAt: localDateTimeValue(vessel ? new Date(vessel.lastSanitizedAt) : undefined),
    cardLabel: vessel?.cardLabel ?? ('number' as NonNullable<Vessel['cardLabel']>),
  })
  const [links, setLinks] = useState(vessel?.links ?? [])
  // Only a new tank is placed by section; an existing one moves on the map.
  const [sectionId, setSectionId] = useState('')
  const preview = vesselLabel({ prefix: draft.prefix.trimStart(), name: draft.name.trim().toUpperCase() })
  const removal = vessel ? tankRemoval(vessel, state) : null
  const problem = removal ? (removalProblem(removal) ?? undefined) : undefined
  const error = save.error ?? remove.error ?? archive.error
  return (
    <Dialog
      eyebrow={vessel ? vesselLabel(vessel) : t.configEyebrow}
      onClose={onClose}
      title={restoring ? t.remove.restoreTitle : vessel ? t.editTitle : t.addTitle}
      size="wide"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const placed = vessel ? undefined : sectionChoice(cellarSections, draft.cellarId, sectionId).sectionId
          const lastSanitizedAt = new Date(draft.lastSanitizedAt).toISOString()
          if (save.run({ ...draft, id: vessel?.id, lastSanitizedAt, links, sectionId: placed, restore: restoring })) {
            onSaved(draft.cellarId)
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
          {!vessel && (
            <SectionField cellarId={draft.cellarId} hint={t.sectionHint} onChange={setSectionId} value={sectionId} />
          )}
          <Field hint={draft.prefix.trim() ? t.shownAs(preview) : t.prefixHint} label={t.prefix}>
            <Input {...bind('prefix')} />
          </Field>
          <Field label={t.name}>
            <Input required {...bind('name')} />
          </Field>
          <Field label={t.description} wide>
            <Input {...bind('description')} />
          </Field>
          <TankTypePicker
            {...bind('tankType')}
            types={vessel?.tankType === 'barrel-group' ? [...tankTypes, vessel.tankType] : tankTypes}
          />
          <Field hint={draft.tankType === 'barrel' ? t.barrelCapacity : undefined} label={t.capacity}>
            <Input min="1" required type="number" {...bind('capacityL')} />
          </Field>
          <Field label={t.cleanliness}>
            <Select {...bind('cleanliness')}>
              {(vessel?.cleanliness === 'stored'
                ? (['clean', 'needs-cleaning', 'stored'] as const)
                : (['clean', 'needs-cleaning'] as const)
              ).map((state) => (
                <option key={state} value={state}>
                  {t.cleanlinessOptions[state]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t.lastSanitized}>
            <Input required type="datetime-local" {...bind('lastSanitizedAt')} />
          </Field>
          <Field label={t.cardLabel}>
            <Select {...bind('cardLabel')}>
              {(['number', 'designation'] as const).map((label) => (
                <option key={label} value={label}>
                  {t.cardLabels[label]}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <LinkEditor links={links} onChange={setLinks} />
        {error && <FormError>{error}</FormError>}
        <DialogFooter>
          {vessel && removal && (removal.deletable || !restoring) && (
            <span className={styles.remove}>
              {removal.deletable && (
                <Button
                  onClick={() =>
                    window.confirm(t.confirmDelete(vesselLabel(vessel), removal.cleanings)) && remove.run(vessel.id) && onClose()
                  }
                  unavailable={problem}
                  variant="danger"
                >
                  {t.delete}
                </Button>
              )}
              {!restoring && (
                <Button
                  onClick={() => window.confirm(t.remove.confirmArchive(vesselLabel(vessel))) && archive.run(vessel.id) && onClose()}
                  unavailable={problem}
                >
                  {t.remove.archive}
                </Button>
              )}
            </span>
          )}
          <span className={styles.submit}>
            <Button onClick={onClose}>{strings.common.cancel}</Button>
            <Button icon="check" type="submit" variant="primary">
              {restoring ? t.remove.restore : vessel ? t.save : t.addTitle}
            </Button>
          </span>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
