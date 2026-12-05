import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import { cardBatchLabel, formatVolume, getVesselState, vesselLabel } from '../../domain/domain'
import type { Batch, CellarLayoutPosition, Vessel } from '../../domain/types'
import { initialCellars } from '../../storage/sampleData'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/ui'
import styles from './CellarMap.module.css'

const m = strings.map
const zoomSteps = [0.5, 0.75, 1, 1.25, 1.5, 2]

/** Zooms a cellar map out, back to 100%, or in. */
export function MapZoom({ onZoom, zoom }: { onZoom: (zoom: number) => void; zoom: number }) {
  const step = zoomSteps.indexOf(zoom)
  return (
    <div aria-label={m.zoom} className={styles.zoom} role="group">
      <Button
        aria-label={m.zoomOut}
        disabled={step <= 0}
        icon="zoom-out"
        onClick={() => onZoom(zoomSteps[step - 1])}
        size="small"
        variant="ghost"
      />
      <Button onClick={() => onZoom(1)} size="small" title={m.zoomReset} variant="ghost">
        {m.zoomLevel(Math.round(zoom * 100))}
      </Button>
      <Button
        aria-label={m.zoomIn}
        disabled={step >= zoomSteps.length - 1}
        icon="zoom-in"
        onClick={() => onZoom(zoomSteps[step + 1])}
        size="small"
        variant="ghost"
      />
    </div>
  )
}

/** The drawn floor plan under the tanks. Only the sample cellar has one; others show the grid. */
export function CellarFloor({ cellarId }: { cellarId: string }) {
  return (
    <>
      {cellarId === initialCellars[0].id && (
        <>
          <div className="map-zone north-zone">
            <strong>{m.floor.north}</strong>
            <span>{m.floor.northUse}</span>
          </div>
          <div className="map-zone south-zone">
            <strong>{m.floor.south}</strong>
            <span>{m.floor.southUse}</span>
          </div>
          <div className="map-zone small-lot-zone">
            <strong>{m.floor.smallLots}</strong>
            <span>{m.floor.smallLotsUse}</span>
          </div>
          <div className="map-aisle main-aisle">
            <span>{m.floor.aisle}</span>
          </div>
          <div className="map-receiving">
            <Icon name="arrow-left" size={14} />
            {m.floor.receiving}
          </div>
        </>
      )}
      <div className="map-north-arrow" aria-hidden="true">
        <span>{m.floor.northMark}</span>
        <i />
      </div>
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
  disabled,
  isSelected,
  onClick,
  onKeyDown,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  position,
  showDetails,
  vessel,
}: {
  action?: 'open' | 'move' | 'choose'
  batch?: Batch
  behindPlan?: boolean
  disabled?: boolean
  /** Shown as pressed; leave out where tanks can't be selected. */
  isSelected?: boolean
  onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void
  onKeyDown?: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
  onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerMove?: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerUp?: (event: ReactPointerEvent<HTMLButtonElement>) => void
  position: CellarLayoutPosition
  showDetails: boolean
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

  return (
    <button
      aria-label={
        moving
          ? m.moveVessel(label, Math.round(position.xPercent), Math.round(position.yPercent))
          : m.vessel(label, stateLabel, behindPlan)
      }
      aria-pressed={isSelected}
      className={`map-vessel state-${state} size-${size} ${
        moving ? 'editing' : ''
      } ${isSelected ? 'selected' : ''} ${behindPlan ? 'behind-plan' : ''}`}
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
      title={moving ? m.move(label) : action === 'choose' ? m.choose(label) : m.open(label)}
      type="button"
    >
      <span className="map-vessel-status">
        <span className={`state-dot ${state}`} />
        <span>{stateLabel}</span>
        {behindPlan && <b className="map-plan-flag">{m.behindPlan}</b>}
      </span>
      {vessel.tankType === 'barrel-group' ? (
        <span className="map-barrel-rack">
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
          <span className="map-barrel-copy">
            <strong>{label}</strong>
            <small>
              {batch
                ? m.barrelsFull(fillPercent, formatVolume(batch.currentVolumeL))
                : state === 'ready'
                  ? m.readyEmpty
                  : m.cleaningEmpty}
            </small>
          </span>
        </span>
      ) : (
        <span className="map-tank-shell">
          <span className="map-tank-neck" />
          <span className="map-tank-fill" />
          <span className="map-tank-copy">
            <strong>{label}</strong>
            {batch ? (
              <>
                <small>{m.full(fillPercent)}</small>
                <b>{formatVolume(batch.currentVolumeL)}</b>
              </>
            ) : (
              <>
                <small>{state === 'ready' ? m.ready : m.cleaning}</small>
                <b>{m.empty}</b>
              </>
            )}
          </span>
        </span>
      )}
      {showDetails && (
        <span className="map-vessel-caption">
          <b>{batch ? cardBatchLabel(vessel, batch) : stateLabel}</b>
          <small>
            {batch
              ? m.batchCaption(batch.variety, formatVolume(vessel.capacityL), vessel.tankType === 'barrel-group')
              : m.emptyCaption(formatVolume(vessel.capacityL), state === 'ready')}
          </small>
        </span>
      )}
      {moving && (
        <span className="map-drag-handle">
          <Icon name="settings" size={12} />
        </span>
      )}
    </button>
  )
}
