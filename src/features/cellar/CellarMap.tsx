import type {
  CSSProperties,
  ReactNode,
  Ref,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import { cardBatchLabel, formatVolume, getVesselState, vesselLabel } from '../../domain/domain'
import { lengthIn, metersPerFoot, nextStep, pixelsPerMeter, roomSize, type SnapGuides } from '../../domain/layout'
import type { Batch, Cellar, CellarLayoutPosition, CellarSection, LengthUnit, MapSide, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { cx } from '../../ui/cx'
import { Icon } from '../../ui/ui'
import styles from './CellarMap.module.css'
import { keepSize } from './keepSize'
import { TankShape } from './TankShape'
import type { BarrelStorage } from '../../domain/barrels'
import { storageText } from '../barrels/storageText'

const m = strings.map


/**
 * Zooms a cellar map in from the whole room, which is 100%, and back out to
 * it; given `onFullScreen`, it can also fill the screen with the map. Other
 * tools, such as the layout editor's, can come first.
 */
export function MapZoom({
  factor,
  fullScreen = false,
  onFullScreen,
  onZoom,
  steps,
  tools,
}: {
  /** The zoom, as a multiple of the zoom that shows the whole room. */
  factor: number
  fullScreen?: boolean
  onFullScreen?: () => void
  onZoom: (factor: number) => void
  steps: number[]
  tools?: ReactNode
}) {
  const out = nextStep(steps, factor, -1)
  const into = nextStep(steps, factor, 1)
  const screen = fullScreen ? m.leaveFullScreen : m.fullScreen
  return (
    <div className={styles.zoom}>
      {tools && (
        <>
          {tools}
          <span aria-hidden="true" className={styles.divider} />
        </>
      )}
      <div aria-label={m.zoom} className={styles.zoomButtons} role="group">
        <Button
          aria-label={m.zoomOut}
          disabled={out === undefined}
          icon="zoom-out"
          onClick={() => out !== undefined && onZoom(out)}
          size="small"
          title={m.zoomOut}
          variant="ghost"
        />
        <Button onClick={() => onZoom(1)} size="small" title={m.zoomReset} variant="ghost">
          {m.zoomLevel(Math.round(factor * 100))}
        </Button>
        <Button
          aria-label={m.zoomIn}
          disabled={into === undefined}
          icon="zoom-in"
          onClick={() => into !== undefined && onZoom(into)}
          size="small"
          title={m.zoomIn}
          variant="ghost"
        />
        {onFullScreen && (
          <Button
            aria-label={screen}
            icon={fullScreen ? 'collapse' : 'expand'}
            onClick={onFullScreen}
            size="small"
            title={screen}
            variant="ghost"
          />
        )}
      </div>
    </div>
  )
}

const northTurn: Record<MapSide, number> = { top: 0, right: 90, bottom: 180, left: 270 }

/** Points to the side of the map that faces north. */
export function NorthMark({ side }: { side: MapSide }) {
  return (
    <div
      aria-label={m.room.northAt(m.room.sides[side])}
      className="map-north-arrow"
      role="img"
      style={{ '--north-turn': `${northTurn[side]}deg` } as CSSProperties}
    >
      <span>{m.northMark}</span>
      <i />
    </div>
  )
}

/**
 * A cellar map's canvas, marked with north. Once the room's size is set it is
 * drawn to scale, one grid square to the unit; until then it fills the space
 * it's given. Tanks and sections, its children, are placed in percent of the
 * room either way, so `roomRef` is what pointer positions are measured against.
 */
export function MapRoom({
  cellar,
  children,
  editing = false,
  label,
  overlay,
  roomRef,
  unit,
  zoom = 1,
}: {
  cellar?: Pick<Cellar, 'widthM' | 'lengthM' | 'north'>
  children: ReactNode
  editing?: boolean
  label: string
  /** Shown over the middle of the map, such as a note that it has no tanks. */
  overlay?: ReactNode
  roomRef?: Ref<HTMLDivElement>
  unit: LengthUnit
  zoom?: number
}) {
  const size = roomSize(cellar)
  const square = pixelsPerMeter * (unit === 'ft' ? metersPerFoot : 1)
  return (
    <div
      aria-label={label}
      className={cx('cellar-map-canvas', styles.canvas, editing && 'editing', size && styles.sized)}
      role="group"
      // Zoom scales sizes in pixels but not percentages, so a map that fills its space widens too. Its tanks
      // read it to keep their reach a finger's width at any zoom.
      style={{ ...(size ? undefined : { width: `${zoom * 100}%` }), zoom, '--map-zoom': zoom } as CSSProperties}
    >
      <NorthMark side={cellar?.north ?? 'top'} />
      <div
        className={size ? styles.room : styles.floor}
        data-map-room
        ref={roomRef}
        style={
          size
            ? ({
                '--grid-square': `${square}px`,
                height: size.lengthM * pixelsPerMeter,
                width: size.widthM * pixelsPerMeter,
              } as CSSProperties)
            : undefined
        }
      >
        {children}
      </div>
      {size && (
        <span className={styles.size}>
          {m.room.size(lengthIn(size.widthM, unit), lengthIn(size.lengthM, unit), strings.units[unit].short)}
        </span>
      )}
      {overlay}
    </div>
  )
}

/** Lines across the room where a dragged tank or section lines up with others. */
export function SnapLines({ guides }: { guides: SnapGuides }) {
  return (
    <>
      {guides.x !== undefined && <span aria-hidden="true" className={styles.snapLine} data-axis="x" style={{ left: `${guides.x}%` }} />}
      {guides.y !== undefined && <span aria-hidden="true" className={styles.snapLine} data-axis="y" style={{ top: `${guides.y}%` }} />}
    </>
  )
}

/** Holds a map's sections under its tanks; later children are drawn on top. */
export function MapSections({ children }: { children: ReactNode }) {
  return <div className={styles.sections}>{children}</div>
}

/**
 * A section drawn on a cellar map. While editing it can be chosen, and moved by its name tab or, once
 * chosen, its body. Otherwise, with `onChoose`, a click on it or its name offers work orders for its tanks (#15),
 * or a chart of their wines.
 */
export function MapSection({
  chooseLabel,
  editing = false,
  mapZoom,
  onChoose,
  onKeyDown,
  onNamePointerDown,
  onPointerDown,
  onZoomTo,
  section,
  selected = false,
  zoomed = false,
}: {
  /** Names what a click on the section does, outside editing. */
  chooseLabel?: string
  editing?: boolean
  /** The map's zoom, which its zoom button undoes to keep its size. */
  mapZoom?: number
  /** A click on the section or its name, outside editing. */
  onChoose?: (event: ReactMouseEvent<HTMLElement>) => void
  onKeyDown?: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
  /** Starts moving the section from its name tab, while the layout is edited. */
  onNamePointerDown?: (event: ReactPointerEvent<HTMLSpanElement>) => void
  /** A press on the section's body: while the layout is edited, or, with `onChoose`, outside it. */
  onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onZoomTo?: () => void
  section: CellarSection
  selected?: boolean
  /** Zoomed to: its magnifier becomes a minus that shows the whole room again. */
  zoomed?: boolean
}) {
  const s = m.sections
  const zoomLabel = zoomed ? m.zoomReset : s.zoomTo(section.name)
  return (
    <div
      className={cx(styles.section, editing && styles.editing, selected && styles.selected, !editing && onChoose && styles.choosable)}
      data-section={section.id}
      style={{
        height: `${section.heightPercent}%`,
        left: `${section.xPercent}%`,
        top: `${section.yPercent}%`,
        width: `${section.widthPercent}%`,
      }}
    >
      <span
        className={styles.sectionName}
        data-section-name
        onClick={editing ? undefined : onChoose}
        onPointerDown={editing ? onNamePointerDown : undefined}
      >
        {section.name}
      </span>
      {editing ? (
        <button
          aria-label={s.move(section.name)}
          aria-pressed={selected}
          className={styles.sectionBody}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          type="button"
        />
      ) : (
        <>
          {onChoose && (
            <button aria-label={chooseLabel} className={styles.sectionBody} onClick={onChoose} onPointerDown={onPointerDown} type="button" />
          )}
          {onZoomTo && (
            <Button
              aria-label={zoomLabel}
              className={styles.zoomTo}
              icon={zoomed ? 'zoom-out' : 'zoom-in'}
              onClick={onZoomTo}
              size="small"
              style={keepSize(mapZoom)}
              title={zoomLabel}
              variant="ghost"
            />
          )}
        </>
      )}
    </div>
  )
}

/** The chosen section's corner handle, drawn over the tanks so it can always be reached. */
export function SectionHandle({
  mapZoom,
  onKeyDown,
  onPointerDown,
  section,
}: {
  mapZoom?: number
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void
  section: CellarSection
}) {
  return (
    <button
      aria-label={m.sections.resize(section.name)}
      className={styles.handle}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      title={m.sections.resize(section.name)}
      style={{
        ...keepSize(mapZoom),
        left: `${section.xPercent + section.widthPercent}%`,
        top: `${section.yPercent + section.heightPercent}%`,
      }}
      type="button"
    >
      <Icon name="resize" size={20} strokeWidth={2.2} />
    </button>
  )
}

/** The room's far corner while the layout is edited; dragging it, or the arrow keys, move the far walls. */
export function RoomHandle({
  inside = false,
  label,
  mapZoom,
  onKeyDown,
  onPointerDown,
}: {
  /** For a room without a size, which fills the map: the room's margin in from its corner, clear of the map's controls. */
  inside?: boolean
  label: string
  mapZoom?: number
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void
}) {
  const corner = inside ? 'calc(100% - var(--room-margin))' : '100%'
  return (
    <>
      <button
        aria-label={label}
        className={styles.handle}
        data-room-handle
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        style={{ ...keepSize(mapZoom), left: corner, top: corner }}
        title={label}
        type="button"
      >
        <Icon name="resize" size={20} strokeWidth={2.2} />
      </button>
      {/* A room without a size says how to give it one, beside its corner. */}
      {inside && (
        <span aria-hidden="true" className={styles.roomHint} style={{ ...keepSize(mapZoom), left: corner, top: corner }}>
          {m.room.dragToSize}
        </span>
      )}
    </>
  )
}

/**
 * A tank on the cellar map. Clicking it opens the tank, selects it to move
 * while the layout is edited, or chooses it as an operation's destination.
 */
export function MapVessel({
  action = 'open',
  batch,
  behindPlan = false,
  checkDue = false,
  disabled,
  isSelected,
  onClick,
  onKeyDown,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  overlapping = false,
  position,
  showDetails,
  storage,
  tile = false,
  vessel,
}: {
  action?: 'open' | 'move' | 'choose'
  batch?: Batch
  behindPlan?: boolean
  /** Its wine is due a fermentation check (Emma 2026-12-28). */
  checkDue?: boolean
  disabled?: boolean
  /** Shown as pressed; leave out where tanks can't be selected. */
  isSelected?: boolean
  onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void
  onKeyDown?: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
  onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerMove?: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerUp?: (event: ReactPointerEvent<HTMLButtonElement>) => void
  /** While the layout is edited: drawn over another tank, so it's outlined to be moved apart. */
  overlapping?: boolean
  position: CellarLayoutPosition
  showDetails: boolean
  /** An empty barrel's storage, shown as a mark on it. */
  storage?: BarrelStorage | null
  /** Too small to read in full, it shows its name, fill and state colour, and says the rest on hover. */
  tile?: boolean
  vessel: Vessel
}) {
  const state = getVesselState(vessel, batch ? [batch] : [])
  const stateLabel = m.states[state]
  const label = vesselLabel(vessel)
  const moving = action === 'move'
  const fillPercent = batch
    ? Math.min(100, Math.round((batch.currentVolumeL / vessel.capacityL) * 100))
    : 0
  const size =
    vessel.capacityL >= 9000
      ? 'large'
      : vessel.capacityL >= 5000
        ? 'medium'
        : 'small'
  // Barrel groups are drawn as a rack, one circle per 225 L barrel (up to 12).
  const barrelCount = Math.min(
    12,
    Math.max(2, Math.round(vessel.capacityL / 225)),
  )
  const filledBarrels = batch
    ? Math.min(barrelCount, Math.round((barrelCount * fillPercent) / 100))
    : 0

  // A barrel in storage says how it's kept, on hover and to screen readers.
  const withStorage = (text: string) => (storage ? strings.barrels.mapLabel(text, storageText(storage)) : text)
  // Its rim shows the same: yellow for sulfur, blue for holding water, amber once the next is due.
  const care = storage ? `care-${storage.method ?? 'kept'}${storage.due ? ' care-due' : ''}` : ''

  return (
    <button
      aria-label={
        moving
          ? m.moveVessel(label, Math.round(position.xPercent), Math.round(position.yPercent))
          : withStorage(m.vessel(label, stateLabel, behindPlan, checkDue))
      }
      aria-pressed={isSelected}
      className={`map-vessel state-${state} size-${size} type-${vessel.tankType} ${care} ${
        moving ? 'editing' : ''
      } ${isSelected ? 'selected' : ''} ${behindPlan ? 'behind-plan' : ''} ${tile ? 'tile' : ''} ${overlapping ? 'overlapping' : ''}`}
      data-vessel-id={vessel.id}
      disabled={disabled}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={
        {
          '--map-fill': `${fillPercent}%`,
          '--map-scale': position.scale ?? 1,
          left: `${position.xPercent}%`,
          top: `${position.yPercent}%`,
        } as CSSProperties
      }
      title={
        moving
          ? m.move(label)
          : withStorage(tile ? m.vessel(label, stateLabel, behindPlan, checkDue) : action === 'choose' ? m.choose(label) : m.open(label))
      }
      type="button"
    >
      <span className="map-vessel-status">
        <span className={`state-dot ${state}`} />
        <span>{stateLabel}</span>
        {behindPlan && <b className="map-plan-flag">{m.behindPlan}</b>}
        {checkDue && <b className="map-plan-flag map-check-flag">{strings.checks.flag}</b>}
      </span>
      {vessel.tankType === 'barrel' ? (
        // A barrel is its round top, numbered as in its row; its section names the row.
        <TankShape type="barrel">
          <b>{/(\d+)$/.exec(label)?.[1] ?? label}</b>
          {storage && <CareMark storage={storage} />}
          <span aria-hidden="true" className="map-vessel-hit" />
        </TankShape>
      ) : vessel.tankType === 'barrel-group' ? (
        <span className="map-barrel-rack">
          <span aria-hidden="true" className="map-vessel-hit" />
          <span
            aria-hidden="true"
            className="map-barrels"
            style={
              {
                '--barrel-columns': Math.min(6, barrelCount),
              } as CSSProperties
            }
          >
            {Array.from({ length: barrelCount }, (_, index) => (
              <i
                className={index < filledBarrels ? 'filled' : undefined}
                key={index}
              />
            ))}
          </span>
          {storage && <CareMark storage={storage} />}
          <span className="map-barrel-copy">
            <strong>{label}</strong>
            <small>{batch ? m.barrelsFull(fillPercent, formatVolume(batch.currentVolumeL)) : m.empty}</small>
          </span>
        </span>
      ) : (
        <TankShape type={vessel.tankType}>
          <span className="map-tank-copy">
            <strong>{label}</strong>
            {batch ? (
              <>
                <small>{m.full(fillPercent)}</small>
                <b>{formatVolume(batch.currentVolumeL)}</b>
              </>
            ) : (
              // The badge above says whether it's ready or needs cleaning.
              <b>{m.empty}</b>
            )}
          </span>
          <span aria-hidden="true" className="map-vessel-hit" />
        </TankShape>
      )}
      {showDetails && (
        <span className="map-vessel-caption">
          {batch && <b>{cardBatchLabel(vessel, batch)}</b>}
          <small>
            {batch
              ? m.batchCaption(batch.variety, formatVolume(vessel.capacityL), vessel.tankType === 'barrel-group')
              : m.emptyCaption(formatVolume(vessel.capacityL), vessel.tankType === 'barrel-group')}
          </small>
        </span>
      )}
    </button>
  )
}

/** An empty barrel's storage, as a mark on it: a flame for sulfur, waves for holding water, amber once it's due. */
function CareMark({ storage }: { storage: BarrelStorage }) {
  if (!storage.method) return null
  return (
    <span aria-hidden="true" className={`map-care-mark ${storage.due ? 'due' : ''}`}>
      <Icon name={storage.method === 'water' ? 'water' : 'sulfur'} size={10} />
    </span>
  )
}

/** Under a map with empty barrels: what each rim means, and the dashed one when a barrel needs cleaning. */
export function CareLegend({ needsCleaning = false }: { needsCleaning?: boolean }) {
  const l = strings.barrels.legend
  const items = [
    ['sulfur', l.sulfur],
    ['water', l.water],
    ['due', l.due],
    ['none', l.none],
    ...(needsCleaning ? [['cleaning', l.cleaning]] : []),
  ]
  return (
    <ul aria-label={l.label} className={styles.careLegend}>
      {items.map(([kind, text]) => (
        <li key={kind}>
          <i aria-hidden="true" data-care={kind} />
          {text}
        </li>
      ))}
    </ul>
  )
}
