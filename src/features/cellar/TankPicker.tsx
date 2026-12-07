import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { mapPosition, vesselLabel, winerySettings } from '../../domain/domain'
import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field } from '../../ui/Field'
import { Select } from '../../ui/Input'
import { Note } from '../../ui/Note'
import { MapRoom, MapSection, MapSections, MapVessel } from './CellarMap'
import styles from './TankPicker.module.css'

const m = strings.map

/** A tank field with a button to choose the tank on the cellar map instead. */
export function ChooseOnMap({
  allowed,
  children,
  onPick,
  selectedId,
  title,
}: {
  /** The tanks the field offers; the map dims the rest. */
  allowed: Vessel[]
  children: ReactNode
  onPick: (vesselId: string) => void
  selectedId?: string
  title: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className={styles.choice}>
      {children}
      <Button
        icon="cellar"
        onClick={() => setOpen(true)}
        size="small"
        unavailable={allowed.length === 0 ? m.pickNoneFree : undefined}
      >
        {m.pick}
      </Button>
      {/* On the page body, so the operation's form and styles don't reach into the map. */}
      {open &&
        createPortal(
          <TankPickerDialog
            allowed={allowed}
            onClose={() => setOpen(false)}
            onPick={onPick}
            selectedId={selectedId}
            title={title}
          />,
          document.body,
        )}
    </div>
  )
}

/** The cellar map in selection mode: tanks that can't be used are dimmed, and the choice is confirmed. */
function TankPickerDialog({
  allowed,
  onClose,
  onPick,
  selectedId,
  title,
}: {
  allowed: Vessel[]
  onClose: () => void
  onPick: (vesselId: string) => void
  selectedId?: string
  title: string
}) {
  const { batches, cellarLayout, cellarSections, cellars, settings, vessels } = useWinery().data.state
  const allowedIds = new Set(allowed.map((vessel) => vessel.id))
  const [chosenId, setChosenId] = useState(selectedId && allowedIds.has(selectedId) ? selectedId : '')
  const chosen = allowed.find((vessel) => vessel.id === chosenId)
  const [cellarId, setCellarId] = useState((chosen ?? allowed[0])?.cellarId ?? cellars[0]?.id ?? '')
  const shown = vessels.filter((vessel) => vessel.cellarId === cellarId)
  const cellar = cellars.find((item) => item.id === cellarId)
  return (
    <Dialog eyebrow={m.pickEyebrow} onClose={onClose} size="full" title={title}>
      <div className={styles.picker}>
        <Note>{m.pickNote}</Note>
        {cellars.length > 1 && (
          <Field label={m.cellar}>
            <Select onChange={(event) => setCellarId(event.target.value)} value={cellarId}>
              {cellars.map((cellar) => (
                <option key={cellar.id} value={cellar.id}>
                  {cellar.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="cellar-map-scroll">
          <MapRoom
            cellar={cellar}
            label={m.mapOf(cellar?.name ?? m.cellar)}
            overlay={
              shown.length === 0 && (
                <div className="empty-map-state">
                  <strong>{m.noTanks}</strong>
                </div>
              )
            }
            unit={winerySettings(settings).lengthUnit}
          >
            <MapSections>
              {cellarSections
                .filter((section) => section.cellarId === cellarId)
                .sort((left, right) => left.layer - right.layer)
                .map((section) => (
                  <MapSection key={section.id} section={section} />
                ))}
            </MapSections>
            {shown.map((vessel) => (
              <MapVessel
                action="choose"
                batch={batches.find((batch) => batch.id === vessel.batchId)}
                disabled={!allowedIds.has(vessel.id)}
                isSelected={vessel.id === chosenId}
                key={vessel.id}
                onClick={() => setChosenId(vessel.id)}
                position={mapPosition(cellarLayout, vessel.id)}
                showDetails
                vessel={vessel}
              />
            ))}
          </MapRoom>
        </div>
      </div>
      <DialogFooter>
        <Button onClick={onClose}>{strings.common.cancel}</Button>
        <Button
          disabled={!chosen}
          onClick={() => {
            if (!chosen) return
            onPick(chosen.id)
            onClose()
          }}
          variant="primary"
        >
          {chosen ? m.use(vesselLabel(chosen)) : m.chooseFirst}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
