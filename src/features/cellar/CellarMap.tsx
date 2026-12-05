import type {
  CSSProperties,
  ReactNode,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import { cardBatchLabel, formatVolume, getVesselState, vesselLabel } from '../../domain/domain'
import { zoomSteps } from '../../domain/layout'
import type { Batch, CellarLayoutPosition, CellarSection, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { cx } from '../../ui/cx'
import { Icon } from '../../ui/ui'
import styles from './CellarMap.module.css'

const m = strings.map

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

/** Marks north on a cellar map. */
export function NorthMark() {
  return (
    <div className="map-north-arrow" aria-hidden="true">
      <span>{m.northMark}</span>
      <i />
    </div>
  )
}

/** Holds a map's sections under its tanks; later children are drawn on top. */
export function MapSections({ children }: { children: ReactNode }) {
  return <div className={styles.sections}>{children}</div>
}

/** A section drawn on a cellar map. While editing it can be chosen and moved. */
export function MapSection({
  editing = false,
  onKeyDown,
  onPointerDown,
  onZoomTo,
  section,
  selected = false,
}: {
  editing?: boolean
  onKeyDown?: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
  /** Starts moving the section. */
  onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onZoomTo?: () => void
  section: CellarSection
  selected?: boolean
}) {
  const s = m.sections
  return (
    <div
      className={cx(styles.section, editing && styles.editing, selected && styles.selected)}
      data-section={section.id}
      style={{
        height: `${section.heightPercent}%`,
        left: `${section.xPercent}%`,
        top: `${section.yPercent}%`,
        width: `${section.widthPercent}%`,
      }}
    >
      <span className={styles.sectionName}>{section.name}</span>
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
        onZoomTo && (
          <Button
            aria-label={s.zoomTo(section.name)}
            className={styles.zoomTo}
            icon="zoom-in"
            onClick={onZoomTo}
            size="small"
            title={s.zoomTo(section.name)}
            variant="ghost"
          />
        )
      )}
    </div>
  )
}

/** The chosen section's corner handle, drawn over the tanks so it can always be reached. */
export function SectionHandle({
  onKeyDown,
  onPointerDown,
  section,
}: {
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
      style={{
        left: `${section.xPercent + section.widthPercent}%`,
        top: `${section.yPercent + section.heightPercent}%`,
      }}
      type="button"
    />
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
