import { useEffect, useLayoutEffect, useRef } from 'react'
import { vesselLabel } from '../../domain/domain'
import type { CellarSection, LengthUnit, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button, IconButton } from '../../ui/Button'
import { Menu, Popup } from '../../ui/Menu'
import { Icon } from '../../ui/ui'
import { keepSize } from './keepSize'
import styles from './LayoutTools.module.css'

const t = strings.map.layout
const s = strings.map.sections
const r = strings.map.room

/** Where the tools over the chosen tanks stand, in percent of the room: centred over the tank, or under it near the map's top. */
export type ToolSpot = { side: 'above' | 'below'; x: number; y: number }

/**
 * The tools over the tank chosen last while the layout is edited: − and + for
 * the size of every chosen tank, then for one tank Copy and Edit tank, and for
 * several an Arrange menu and Copy; Delete for any. A click on the floor puts them away.
 */
export function TankTools({
  mapZoom,
  onCopy,
  onDelete,
  onEdit,
  onLineUp,
  onMatchSize,
  onResize,
  onSpaceEvenly,
  selected,
  spot,
}: {
  mapZoom?: number
  /** Copies every chosen tank. */
  onCopy: () => void
  /** Asks before taking every chosen tank off the map. */
  onDelete: () => void
  onEdit: (vesselId: string) => void
  onLineUp: (direction: 'row' | 'column') => void
  onMatchSize: () => void
  onResize: (larger: boolean) => void
  onSpaceEvenly: () => void
  /** The chosen tanks, in the order they were chosen. */
  selected: Vessel[]
  spot: ToolSpot
}) {
  const [first] = selected
  const several = selected.length > 1
  // Over a tank by the room's side, the tools would hang off the map out of reach, as on a phone; they keep to the room.
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const shown = bar.current
    const room = shown?.closest('[data-map-room]')
    if (!shown || !room) return
    shown.style.translate = ''
    const box = shown.getBoundingClientRect()
    const area = room.getBoundingClientRect()
    const shift = box.left < area.left ? area.left - box.left : box.right > area.right ? area.right - box.right : 0
    if (shift !== 0) shown.style.translate = `${shift}px 0`
  })
  return (
    <div
      aria-label={several ? t.many(selected.length) : t.one(vesselLabel(first))}
      className={styles.bar}
      data-map-tools
      data-side={spot.side}
      ref={bar}
      role="group"
      style={{ ...keepSize(mapZoom), left: `${spot.x}%`, top: `${spot.y}%` }}
    >
      <span aria-label={t.size} className={styles.size} role="group">
        <IconButton icon="minus" label={t.smaller} onClick={() => onResize(false)} />
        <IconButton icon="plus" label={t.larger} onClick={() => onResize(true)} />
      </span>
      <span aria-hidden="true" className={styles.divider} />
      {several ? (
        <>
          <Menu
            items={[
              { label: t.sameSize, onSelect: onMatchSize },
              { label: t.row, onSelect: () => onLineUp('row') },
              { label: t.column, onSelect: () => onLineUp('column') },
              { label: t.spaceEvenly, onSelect: onSpaceEvenly, unavailable: selected.length < 3 ? t.spaceNeedsThree : undefined },
            ]}
            label={t.arrange}
            trigger={(props) => (
              <Button {...props} size="small" variant="ghost">
                {t.arrange}
                <Icon name="chevron-down" size={12} />
              </Button>
            )}
          />
          <IconButton icon="copy" label={t.copy} onClick={onCopy} />
        </>
      ) : (
        <>
          <IconButton icon="copy" label={t.copy} onClick={onCopy} />
          <IconButton icon="pencil" label={t.editTank} onClick={() => onEdit(first.id)} />
        </>
      )}
      <IconButton icon="trash" label={t.delete} onClick={onDelete} />
    </div>
  )
}

/**
 * A chosen section's name, to change in place, and a menu to layer or delete
 * it. It stands on the section's top edge, over its name tab. A section just
 * added has its name ready to type over.
 */
export function SectionTools({
  mapZoom,
  naming = false,
  onDelete,
  onLayer,
  onNamed,
  onRename,
  section,
}: {
  mapZoom?: number
  naming?: boolean
  onDelete: () => void
  onLayer: (front: boolean) => void
  /** Once the new name is ready to type over. */
  onNamed?: () => void
  onRename: (name: string) => void
  section: CellarSection
}) {
  const nameField = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!naming || !nameField.current) return
    nameField.current.focus()
    nameField.current.select()
    onNamed?.()
  }, [naming, onNamed])
  return (
    <div
      aria-label={section.name}
      className={styles.sectionBar}
      data-map-tools
      role="group"
      style={{ ...keepSize(mapZoom), left: `${section.xPercent}%`, top: `${section.yPercent}%` }}
    >
      <input
        aria-label={s.name}
        className={styles.name}
        onChange={(event) => onRename(event.target.value)}
        ref={nameField}
        size={Math.max(8, section.name.length + 1)}
        value={section.name}
      />
      <Menu
        items={[
          { label: s.toFront, onSelect: () => onLayer(true) },
          { label: s.toBack, onSelect: () => onLayer(false) },
          { danger: true, label: s.remove, onSelect: onDelete },
        ]}
        label={s.more(section.name)}
        trigger={(props) => <IconButton {...props} icon="more" label={s.more(section.name)} />}
      />
    </div>
  )
}

/** Rotate, Snap, and the tips, at the start of the map's controls while the layout is edited. */
export function EditControls({
  onRotate,
  onSnap,
  rotateUnavailable,
  snap,
  unit,
}: {
  onRotate: () => void
  /** Turns snapping into line on or off, on this device. */
  onSnap: (on: boolean) => void
  /** Why the room can't be turned yet. */
  rotateUnavailable?: string
  snap: boolean
  unit: LengthUnit
}) {
  return (
    <>
      <Button
        aria-label={r.rotate}
        icon="rotate"
        onClick={onRotate}
        size="small"
        title={r.rotate}
        unavailable={rotateUnavailable}
        variant="ghost"
      />
      <IconButton aria-pressed={snap} className={styles.toggle} icon="magnet" label={t.snap} onClick={() => onSnap(!snap)} title={t.snapHint} />
      <Popup kind="dialog" label={t.tips} trigger={(props) => <IconButton {...props} icon="help" label={t.tips} />}>
        {() => (
          <ul className={styles.tips}>
            {t.tipList(strings.units[unit].one).map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        )}
      </Popup>
    </>
  )
}
