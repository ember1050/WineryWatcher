import { useState } from 'react'
import { vesselLabel } from '../../domain/domain'
import { lengthIn, roomLimits, sideInRange, toMeters, type RoomSize } from '../../domain/layout'
import type { CellarSection, LengthUnit, MapSide, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button, IconButton } from '../../ui/Button'
import { Field, FormError } from '../../ui/Field'
import { Input, Select } from '../../ui/Input'
import { Note } from '../../ui/Note'
import styles from './LayoutTools.module.css'

const t = strings.map.layout
const s = strings.map.sections
const r = strings.map.room
const sides: MapSide[] = ['top', 'right', 'bottom', 'left']

type Room = { widthM?: number; lengthM?: number; north: MapSide }

/** Tools for the layout editor: for the chosen tanks or section, copies, new sections, and the room. */
export function LayoutTools({
  copied,
  error,
  onAddSection,
  onCopy,
  onDeleteSection,
  onEditTank,
  onLayerSection,
  onLineUp,
  onMatchSize,
  onNorth,
  onPaste,
  onRenameSection,
  onResize,
  onResizeRoom,
  onRotateRoom,
  onSnap,
  onSpaceEvenly,
  overlapNote,
  room,
  roomKey,
  section,
  selected,
  snap,
  unit,
  unsaved,
}: {
  /** The tank last copied, which Paste copies again. */
  copied?: Vessel
  error?: string | null
  onAddSection: () => void
  onCopy: (vesselId: string) => void
  onDeleteSection: () => void
  onEditTank: (vesselId: string) => void
  onLayerSection: (front: boolean) => void
  onLineUp: (direction: 'row' | 'column') => void
  onMatchSize: () => void
  onNorth: (side: MapSide) => void
  onPaste: () => void
  onRenameSection: (name: string) => void
  onResize: (larger: boolean) => void
  /** Gives the room a new size; returns why it can't, if it can't. */
  onResizeRoom: (size: RoomSize) => string | null
  onRotateRoom: () => void
  /** Turns snapping into line on or off, on this device. */
  onSnap: (on: boolean) => void
  onSpaceEvenly: () => void
  /** Which tanks are drawn over each other, when any are. */
  overlapNote?: string | null
  room: Room
  /** Changes when the room changes elsewhere, such as by turning it, so the size fields refill. */
  roomKey: string
  /** The chosen section, when a section rather than tanks is chosen. */
  section?: CellarSection
  selected: Vessel[]
  snap: boolean
  unit: LengthUnit
  unsaved: boolean
}) {
  const [first] = selected
  return (
    <div className={styles.tools}>
      <div className={styles.about}>
        <strong>{t.title}</strong>
        <span>{t.help}</span>
      </div>
      <p className={styles.status}>
        {section
          ? s.selected(section.name)
          : selected.length === 0
            ? t.none
            : selected.length === 1
              ? t.one(vesselLabel(first))
              : t.many(selected.length)}
        {unsaved && <span>{t.unsaved}</span>}
      </p>
      <div aria-label={t.title} className={styles.actions} role="group">
        {section ? (
          <>
            <Field label={s.name}>
              <Input onChange={(event) => onRenameSection(event.target.value)} value={section.name} />
            </Field>
            <Button onClick={() => onLayerSection(true)} size="small">
              {s.toFront}
            </Button>
            <Button onClick={() => onLayerSection(false)} size="small">
              {s.toBack}
            </Button>
            <Button onClick={onDeleteSection} size="small" variant="danger">
              {s.remove}
            </Button>
          </>
        ) : (
          selected.length > 0 && (
            <span aria-label={t.size} className={styles.size} role="group">
              <IconButton icon="minus" label={t.smaller} onClick={() => onResize(false)} />
              <IconButton icon="plus" label={t.larger} onClick={() => onResize(true)} />
            </span>
          )
        )}
        {selected.length > 1 && (
          <>
            <Button onClick={onMatchSize} size="small">
              {t.sameSize}
            </Button>
            <Button onClick={() => onLineUp('row')} size="small">
              {t.row}
            </Button>
            <Button onClick={() => onLineUp('column')} size="small">
              {t.column}
            </Button>
            <Button onClick={onSpaceEvenly} size="small" unavailable={selected.length < 3 ? t.spaceNeedsThree : undefined}>
              {t.spaceEvenly}
            </Button>
          </>
        )}
        {selected.length === 1 && (
          <>
            <Button onClick={() => onCopy(first.id)} size="small">
              {t.copy}
            </Button>
            <Button onClick={() => onEditTank(first.id)} size="small">
              {t.editTank}
            </Button>
          </>
        )}
        {copied && (
          <Button icon="plus" onClick={onPaste} size="small">
            {t.paste(vesselLabel(copied))}
          </Button>
        )}
        <Button icon="plus" onClick={onAddSection} size="small">
          {s.add}
        </Button>
        <Button aria-pressed={snap} className={styles.toggle} icon="magnet" onClick={() => onSnap(!snap)} size="small" title={t.snapHint}>
          {t.snap}
        </Button>
      </div>
      {error && <FormError>{error}</FormError>}
      {overlapNote && <Note>{overlapNote}</Note>}
      <RoomTools key={`${roomKey}|${unit}`} onNorth={onNorth} onResize={onResizeRoom} onRotate={onRotateRoom} room={room} unit={unit} />
    </div>
  )
}

/** The room's size, a quarter turn, and which side faces north. */
function RoomTools({
  onNorth,
  onResize,
  onRotate,
  room,
  unit,
}: {
  onNorth: (side: MapSide) => void
  onResize: (size: RoomSize) => string | null
  onRotate: () => void
  room: Room
  unit: LengthUnit
}) {
  const sized = Boolean(room.widthM && room.lengthM)
  const short = strings.units[unit].short
  const limits = roomLimits[unit]
  const shown = (meters?: number) => (meters ? String(lengthIn(meters, unit)) : '')
  const [width, setWidth] = useState(shown(room.widthM))
  const [length, setLength] = useState(shown(room.lengthM))
  const [error, setError] = useState<string | null>(null)
  const side = (value: string, onChange: (value: string) => void) => (
    <Input
      max={limits.max}
      min={limits.min}
      onChange={(event) => onChange(event.target.value)}
      required
      step="any"
      type="number"
      value={value}
    />
  )
  return (
    <form
      aria-label={r.title}
      className={styles.room}
      onSubmit={(event) => {
        event.preventDefault()
        const [across, down] = [Number(width), Number(length)]
        if (!sideInRange(across, unit) || !sideInRange(down, unit)) {
          setError(r.sizeRange(limits.min, limits.max, short))
          return
        }
        setError(onResize({ widthM: toMeters(across, unit), lengthM: toMeters(down, unit) }))
      }}
    >
      <p className={styles.roomAbout}>
        <strong>{r.title}</strong>
        <span>{sized ? `${r.help(strings.units[unit].one)} ${r.dragHint}` : r.unsized}</span>
      </p>
      <Field className={styles.side} label={r.width(short)}>
        {side(width, setWidth)}
      </Field>
      <Field className={styles.side} label={r.length(short)}>
        {side(length, setLength)}
      </Field>
      <Button size="small" type="submit">
        {r.setSize}
      </Button>
      <Button onClick={onRotate} size="small" unavailable={sized ? undefined : r.rotateNeedsSize}>
        {r.rotate}
      </Button>
      <Field className={styles.side} label={r.north}>
        <Select onChange={(event) => onNorth(event.target.value as MapSide)} value={room.north}>
          {sides.map((item) => (
            <option key={item} value={item}>
              {r.sides[item]}
            </option>
          ))}
        </Select>
      </Field>
      {error && <FormError>{error}</FormError>}
    </form>
  )
}
