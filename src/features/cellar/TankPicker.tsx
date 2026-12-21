import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { mapPosition, vesselLabel, winerySettings } from '../../domain/domain'
import { roomSize, sectionAt, tileZoom, zoomStepsFor } from '../../domain/layout'
import { inUse } from '../../domain/removal'
import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Field } from '../../ui/Field'
import { Select } from '../../ui/Input'
import { Note } from '../../ui/Note'
import { MapRoom, MapSection, MapSections, MapVessel, MapZoom } from './CellarMap'
import styles from './TankPicker.module.css'
import { useMapFit } from './useMapFit'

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
            onPick={([vesselId]) => onPick(vesselId)}
            selectedIds={selectedId ? [selectedId] : []}
            title={title}
          />,
          document.body,
        )}
    </div>
  )
}

/** A button to choose several tanks on the cellar map at once, such as a whole section of barrels. */
export function ChooseSeveralOnMap({
  allowed,
  onPick,
  title,
}: {
  /** The tanks that can be chosen; the map dims the rest. */
  allowed: Vessel[]
  /** The chosen tanks, in the order they were chosen. */
  onPick: (vesselIds: string[]) => void
  title: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button icon="cellar" onClick={() => setOpen(true)} size="small">
        {m.pickSeveral}
      </Button>
      {open &&
        createPortal(
          <TankPickerDialog allowed={allowed} multiple onClose={() => setOpen(false)} onPick={onPick} title={title} />,
          document.body,
        )}
    </>
  )
}

/**
 * The cellar map in selection mode: tanks that can't be used are dimmed, and
 * the choice is confirmed. With `multiple`, each click adds or removes a tank,
 * and a section's tanks can be chosen all at once.
 */
function TankPickerDialog({
  allowed,
  multiple = false,
  onClose,
  onPick,
  selectedIds = [],
  title,
}: {
  allowed: Vessel[]
  multiple?: boolean
  onClose: () => void
  /** The chosen tanks' ids: just one unless `multiple`, in the order chosen. */
  onPick: (vesselIds: string[]) => void
  selectedIds?: string[]
  title: string
}) {
  const { batches, cellarLayout, cellarSections, cellars, settings, vessels } = useWinery().data.state
  const allowedIds = new Set(allowed.map((vessel) => vessel.id))
  const [chosenIds, setChosenIds] = useState(selectedIds.filter((id) => allowedIds.has(id)))
  const first = allowed.find((vessel) => vessel.id === chosenIds[0])
  const [cellarId, setCellarId] = useState((first ?? allowed[0])?.cellarId ?? cellars[0]?.id ?? '')
  const shown = vessels.filter((vessel) => vessel.cellarId === cellarId && inUse(vessel))
  const cellar = cellars.find((item) => item.id === cellarId)
  // Like the cellar map, it opens showing the whole room, and zooms in from there.
  const scrollRef = useRef<HTMLDivElement>(null)
  const fit = useMapFit(scrollRef, roomSize(cellar))
  const zoomSteps = zoomStepsFor(fit)
  const [zoomFactor, setZoomFactor] = useState(1)
  const factor = Math.min(zoomFactor, zoomSteps[zoomSteps.length - 1])
  const zoom = fit * factor
  const sections = cellarSections
    .filter((section) => section.cellarId === cellarId)
    .sort((left, right) => left.layer - right.layer)
  // Each drawn section's usable tanks, in name order, for choosing a whole section at once.
  const groups = sections
    .map((section) => ({
      section,
      tanks: allowed
        .filter((vessel) => sectionAt(sections, vessel.cellarId, mapPosition(cellarLayout, vessel.id))?.id === section.id)
        .sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true })),
    }))
    .filter((group) => group.tanks.length > 0)
  const toggle = (vesselId: string) =>
    setChosenIds((current) =>
      !multiple ? [vesselId] : current.includes(vesselId) ? current.filter((id) => id !== vesselId) : [...current, vesselId],
    )
  const toggleGroup = (tanks: Vessel[]) =>
    setChosenIds((current) =>
      tanks.every((vessel) => current.includes(vessel.id))
        ? current.filter((id) => !tanks.some((vessel) => vessel.id === id))
        : [...current, ...tanks.map((vessel) => vessel.id).filter((id) => !current.includes(id))],
    )
  return (
    <Dialog eyebrow={m.pickEyebrow} onClose={onClose} size="full" title={title}>
      <div className={styles.picker}>
        <Note>{multiple ? m.pickSeveralNote : m.pickNote}</Note>
        {cellars.length > 1 && (
          <Field label={m.cellar}>
            <Select
              onChange={(event) => {
                setCellarId(event.target.value)
                setZoomFactor(1)
              }}
              value={cellarId}
            >
              {cellars.map((cellar) => (
                <option key={cellar.id} value={cellar.id}>
                  {cellar.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {multiple && groups.length > 0 && (
          <div aria-label={m.pickGroups} className={styles.groups} role="group">
            {groups.map(({ section, tanks }) => (
              <Button
                aria-pressed={tanks.every((vessel) => chosenIds.includes(vessel.id))}
                key={section.id}
                onClick={() => toggleGroup(tanks)}
                size="small"
              >
                {m.pickGroup(section.name, tanks.length)}
              </Button>
            ))}
          </div>
        )}
        <div className={styles.frame}>
          <div className="cellar-map-scroll" ref={scrollRef}>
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
              zoom={zoom}
            >
              <MapSections>
                {sections.map((section) => (
                  <MapSection key={section.id} section={section} />
                ))}
              </MapSections>
              {shown.map((vessel) => (
                <MapVessel
                  action="choose"
                  batch={batches.find((batch) => batch.id === vessel.batchId)}
                  disabled={!allowedIds.has(vessel.id)}
                  isSelected={chosenIds.includes(vessel.id)}
                  key={vessel.id}
                  onClick={() => toggle(vessel.id)}
                  position={mapPosition(cellarLayout, vessel.id)}
                  showDetails
                  tile={zoom < tileZoom}
                  vessel={vessel}
                />
              ))}
            </MapRoom>
          </div>
          <MapZoom factor={factor} onZoom={setZoomFactor} steps={zoomSteps} />
        </div>
      </div>
      <DialogFooter>
        <Button onClick={onClose}>{strings.common.cancel}</Button>
        <Button
          disabled={chosenIds.length === 0}
          icon="check"
          onClick={() => {
            if (chosenIds.length === 0) return
            onPick(chosenIds)
            onClose()
          }}
          variant="primary"
        >
          {chosenIds.length === 0
            ? m.chooseFirst
            : multiple
              ? m.useSeveral(chosenIds.length)
              : first && m.use(vesselLabel(first))}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
