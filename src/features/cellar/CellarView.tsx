import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { initialCellarLayout, initialCellars } from '../../storage/sampleData'
import { cardBatchLabel, formatVolume, getVesselState, vesselLabel } from '../../domain/domain'
import { planProgress } from '../../domain/fermentation'
import type {
  Batch,
  Cellar,
  CellarLayoutPosition,
  FermentationPlan,
  Vessel,
  VesselState,
} from '../../domain/types'
import { Icon } from '../../ui/ui'
import type { Permissions } from '../../systems/winery'

export function CellarView({
  batches,
  can,
  cellars,
  layoutPositions,
  now,
  onAddVessel,
  onEditVessel,
  onLayoutChange,
  onNotice,
  onOpenVessel,
  onSelectCellar,
  plans,
  selectedCellarId,
  vessels,
}: {
  batches: Batch[]
  can: Permissions
  cellars: Cellar[]
  layoutPositions: Record<string, CellarLayoutPosition>
  now: number
  onAddVessel: (cellarId: string) => void
  onEditVessel: (vesselId: string) => void
  onLayoutChange: (
    updater: (
      current: Record<string, CellarLayoutPosition>,
    ) => Record<string, CellarLayoutPosition>,
  ) => void
  onNotice: (message: string) => void
  onOpenVessel: (vessel: Vessel) => void
  onSelectCellar: (cellarId: string) => void
  plans: FermentationPlan[]
  selectedCellarId: string
  vessels: Vessel[]
}) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<'all' | VesselState>('all')
  const [sectionFilter, setSectionFilter] = useState('all')
  const [showDetails, setShowDetails] = useState(true)
  const [isEditingLayout, setIsEditingLayout] = useState(false)
  // Moves stay in a draft until Save; Cancel throws them away.
  const [draftLayout, setDraftLayout] = useState<Record<string, CellarLayoutPosition>>({})
  const hasUnsavedLayout = Object.keys(draftLayout).length > 0
  const positionOf = (vesselId: string) =>
    draftLayout[vesselId] ?? layoutPositions[vesselId] ?? { xPercent: 50, yPercent: 50 }
  const [draggingVesselId, setDraggingVesselId] = useState<string | null>(null)
  const [selectedLayoutVesselId, setSelectedLayoutVesselId] = useState<
    string | null
  >(null)
  const cellarVessels = vessels.filter(
    (vessel) => vessel.cellarId === selectedCellarId,
  )
  const activeCount = cellarVessels.filter((vessel) => vessel.batchId).length
  const readyCount = cellarVessels.filter(
    (vessel) => getVesselState(vessel, batches) === 'ready',
  ).length
  const dirtyCount = cellarVessels.filter(
    (vessel) => getVesselState(vessel, batches) === 'needs-cleaning',
  ).length
  const attentionVessel = cellarVessels.find(
    (vessel) => getVesselState(vessel, batches) === 'attention',
  )
  const behindPlan = new Map(
    plans
      .filter((plan) => plan.status === 'active')
      .map((plan) => {
        const batch = batches.find((item) => item.id === plan.batchId)
        return [
          plan.batchId,
          batch ? planProgress(plan, batch.observations, now) : null,
        ] as const
      })
      .filter(([, progress]) => progress?.state === 'behind'),
  )
  const behindVessels = cellarVessels.filter(
    (vessel) => vessel.batchId && behindPlan.has(vessel.batchId),
  )
  const reviewCount = new Set([
    ...cellarVessels
      .filter((vessel) => getVesselState(vessel, batches) === 'attention')
      .map((vessel) => vessel.id),
    ...behindVessels.map((vessel) => vessel.id),
  ]).size
  const behindVessel = attentionVessel ? undefined : behindVessels[0]
  const reviewVessel = attentionVessel ?? behindVessel
  const attentionBatch = batches.find(
    (batch) => batch.id === reviewVessel?.batchId,
  )
  const behindProgress = behindVessel?.batchId
    ? behindPlan.get(behindVessel.batchId)
    : undefined

  const availableSections = Array.from(
    new Set(cellarVessels.map((vessel) => vessel.section)),
  )
  const filteredVessels = cellarVessels.filter((vessel) => {
    if (sectionFilter !== 'all' && vessel.section !== sectionFilter) return false
    if (filter === 'all') return true
    return getVesselState(vessel, batches) === filter
  })

  const setVesselPosition = (
    vesselId: string,
    position: CellarLayoutPosition,
  ) => {
    setDraftLayout((current) => ({
      ...current,
      [vesselId]: { ...positionOf(vesselId), ...current[vesselId], ...position },
    }))
  }

  const moveVesselFromPointer = (
    event: ReactPointerEvent<HTMLButtonElement>,
    vesselId: string,
  ) => {
    if (!isEditingLayout || draggingVesselId !== vesselId) return
    const canvas = canvasRef.current
    if (!canvas) return

    const bounds = canvas.getBoundingClientRect()
    const xPercent = Math.min(
      95,
      Math.max(5, ((event.clientX - bounds.left) / bounds.width) * 100),
    )
    const yPercent = Math.min(
      91,
      Math.max(9, ((event.clientY - bounds.top) / bounds.height) * 100),
    )
    setVesselPosition(vesselId, { xPercent, yPercent })
  }

  const moveVesselFromKeyboard = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    vesselId: string,
  ) => {
    if (!isEditingLayout) return
    const direction = {
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
    }[event.key]
    if (!direction) return

    event.preventDefault()
    const step = event.shiftKey ? 5 : 1
    const current = positionOf(vesselId)
    setSelectedLayoutVesselId(vesselId)
    setVesselPosition(vesselId, {
      xPercent: Math.min(
        95,
        Math.max(5, current.xPercent + direction[0] * step),
      ),
      yPercent: Math.min(
        91,
        Math.max(9, current.yPercent + direction[1] * step),
      ),
    })
  }

  const finishEditing = () => {
    setDraggingVesselId(null)
    setIsEditingLayout(false)
    setSelectedLayoutVesselId(null)
    setDraftLayout({})
  }

  const saveLayout = () => {
    const changes = draftLayout
    if (Object.keys(changes).length > 0) {
      onLayoutChange((current) => ({ ...current, ...changes }))
      onNotice('Cellar map saved.')
    }
    finishEditing()
  }

  const cancelLayout = () => {
    if (hasUnsavedLayout) onNotice('Layout changes discarded.')
    finishEditing()
  }

  // Only the sample cellar has a drawn layout to go back to.
  const canResetLayout = cellarVessels.some((vessel) => initialCellarLayout[vessel.id])
  const resetLayout = () => {
    const next: Record<string, CellarLayoutPosition> = {}
    cellarVessels.forEach((vessel) => {
      if (initialCellarLayout[vessel.id]) next[vessel.id] = initialCellarLayout[vessel.id]
    })
    setDraftLayout((current) => ({ ...current, ...next }))
    setSelectedLayoutVesselId(null)
  }

  /** Lays the cellar's tanks out in rows, one or more per map section. */
  const arrangeInRows = () => {
    const perRow = 6
    const rows: Vessel[][] = []
    availableSections.forEach((section) => {
      const tanks = cellarVessels
        .filter((vessel) => vessel.section === section)
        .sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
      for (let index = 0; index < tanks.length; index += perRow) rows.push(tanks.slice(index, index + perRow))
    })
    const next: Record<string, CellarLayoutPosition> = {}
    rows.forEach((row, rowIndex) => {
      const yPercent = rows.length === 1 ? 50 : 14 + (72 * rowIndex) / (rows.length - 1)
      row.forEach((vessel, column) => {
        const xPercent = row.length === 1 ? 50 : 10 + (80 * column) / (perRow - 1)
        next[vessel.id] = { ...positionOf(vessel.id), xPercent, yPercent }
      })
    })
    setDraftLayout((current) => ({ ...current, ...next }))
    setSelectedLayoutVesselId(null)
  }

  return (
    <div className="screen-stack cellar-console">
      <section className="summary-grid" aria-label="Cellar summary">
        <SummaryCard
          accent="forest"
          label="Active batches"
          meta={`${
            cellarVessels.length
              ? Math.round((activeCount / cellarVessels.length) * 100)
              : 0
          }% vessel occupancy`}
          value={activeCount}
        />
        <SummaryCard
          accent="sage"
          label="Ready vessels"
          meta="Clean and available"
          value={readyCount}
        />
        <SummaryCard
          accent="amber"
          label="Need cleaning"
          meta="Before the next fill"
          value={dirtyCount}
        />
        <SummaryCard
          accent="wine"
          label="Needs review"
          meta="Temperature or fermentation behind plan"
          value={reviewCount}
        />
      </section>

      {reviewVessel && (
        <section className="attention-banner">
          <span className="attention-icon">
            <Icon name="alert" />
          </span>
          <div>
            <strong>
              {attentionVessel
                ? `A manual temperature entry for ${attentionVessel.name} is above target.`
                : `Fermentation in ${behindVessel?.name} is behind plan.`}
            </strong>
            <span>
              {attentionBatch?.variety} {attentionBatch?.number} ·{' '}
              {attentionVessel
                ? 'review before the next cellar operation'
                : behindProgress?.actual !== null &&
                    behindProgress?.actual !== undefined &&
                    behindProgress.expected !== null
                  ? `${behindProgress.actual.toFixed(3)} SG recorded, plan ${behindProgress.expected.toFixed(3)} SG`
                  : 'review the latest density reading'}
              {reviewCount > 1 ? ` · ${reviewCount - 1} more to review` : ''}
            </span>
          </div>
          <button
            onClick={() => {
              if (reviewVessel) onOpenVessel(reviewVessel)
            }}
            type="button"
          >
            Review record
            <Icon name="chevron-right" size={17} />
          </button>
        </section>
      )}

      <div className="cellar-workbench">
        <aside className="cellar-switcher" aria-label="Cellar sections">
          <button
            className={sectionFilter === 'all' ? 'active' : undefined}
            onClick={() => setSectionFilter('all')}
            type="button"
          >
            <span className="cellar-thumbnail">
              <i />
              <i />
              <i />
            </span>
            <b>All</b>
            <small>{cellarVessels.length}</small>
          </button>
          {availableSections.map((section) => (
            <button
              className={sectionFilter === section ? 'active' : undefined}
              key={section}
              onClick={() => setSectionFilter(section)}
              type="button"
            >
              <span className="cellar-thumbnail compact">
                <i />
                <i />
              </span>
              <b>{section}</b>
              <small>
                {
                  cellarVessels.filter(
                    (vessel) => vessel.section === section,
                  ).length
                }
              </small>
            </button>
          ))}
        </aside>

        <section
          className={`panel cellar-panel ${showDetails ? 'show-details' : ''}`}
        >
          <div className="panel-heading cellar-heading">
            <div className="cellar-heading-main">
              <label className="cellar-select">
                <span>Cellar</span>
                <select
                  aria-label="Cellar"
                  onChange={(event) => {
                    onSelectCellar(event.target.value)
                    setSectionFilter('all')
                    setSelectedLayoutVesselId(null)
                  }}
                  value={selectedCellarId}
                >
                  {cellars.map((cellar) => (
                    <option key={cellar.id} value={cellar.id}>
                      {cellar.name}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <p>CELLAR LAYOUT</p>
                <h2>
                  {cellars.find((cellar) => cellar.id === selectedCellarId)
                    ?.name ?? 'Cellar'}
                </h2>
                <span>
                  {cellarVessels.length} tanks · manual operations board
                </span>
              </div>
            </div>
            <div className="cellar-toolbar">
              {can.manage && (
              <div className="cellar-layout-actions">
                <button
                  className="layout-reset-button"
                  onClick={() => onAddVessel(selectedCellarId)}
                  type="button"
                >
                  <Icon name="plus" size={14} />
                  Add tank
                </button>
                {!isEditingLayout ? (
                  <button
                    className="layout-edit-button"
                    onClick={() => {
                      setIsEditingLayout(true)
                      setSelectedLayoutVesselId(null)
                    }}
                    type="button"
                  >
                    <Icon name="settings" size={15} />
                    Edit layout
                  </button>
                ) : (
                  <>
                    <button className="layout-reset-button" onClick={cancelLayout} type="button">
                      Cancel
                    </button>
                    {canResetLayout && (
                      <button className="layout-reset-button" onClick={resetLayout} type="button">
                        Reset
                      </button>
                    )}
                    <button
                      className="layout-reset-button"
                      disabled={cellarVessels.length === 0}
                      onClick={arrangeInRows}
                      type="button"
                    >
                      Arrange in rows
                    </button>
                    <button
                      className="layout-save-button"
                      disabled={!hasUnsavedLayout}
                      onClick={saveLayout}
                      type="button"
                    >
                      <Icon name="check" size={14} />
                      Save layout
                    </button>
                  </>
                )}
              </div>
              )}
              <button
                className={`details-toggle ${showDetails ? 'active' : ''}`}
                onClick={() => setShowDetails((current) => !current)}
                type="button"
              >
                <Icon name="vessels" size={15} />
                More tank info
              </button>
              <div className="filter-row" aria-label="Filter tanks">
                {[
                  ['all', 'All'],
                  ['active', 'Active'],
                  ['ready', 'Ready'],
                  ['needs-cleaning', 'Cleaning'],
                ].map(([id, label]) => (
                  <button
                    className={filter === id ? 'active' : undefined}
                    key={id}
                    onClick={() => setFilter(id as typeof filter)}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="cellar-map-scroll">
            <div
              aria-label="Spatial map of the fermentation cellar"
              className={`cellar-map-canvas ${
                isEditingLayout ? 'editing' : ''
              }`}
              ref={canvasRef}
            >
              {/* The drawn floor plan fits the sample cellar's tanks; other cellars show the grid. */}
              {selectedCellarId === initialCellars[0].id && (
                <>
                  <div className="map-zone north-zone">
                    <strong>North processing row</strong>
                    <span>Primary fermentation</span>
                  </div>
                  <div className="map-zone south-zone">
                    <strong>South processing row</strong>
                    <span>Finishing and transfers</span>
                  </div>
                  <div className="map-zone small-lot-zone">
                    <strong>Small lot bay</strong>
                    <span>Trials and limited lots</span>
                  </div>
                  <div className="map-aisle main-aisle">
                    <span>Main forklift aisle</span>
                  </div>
                  <div className="map-receiving">
                    <Icon name="arrow-left" size={14} />
                    Crush pad / receiving
                  </div>
                </>
              )}
              <div className="map-north-arrow" aria-hidden="true">
                <span>N</span>
                <i />
              </div>

              {filteredVessels.map((vessel) => (
                <MapVessel
                  batch={batches.find((batch) => batch.id === vessel.batchId)}
                  behindPlan={Boolean(
                    vessel.batchId && behindPlan.has(vessel.batchId),
                  )}
                  isEditing={isEditingLayout}
                  isSelected={selectedLayoutVesselId === vessel.id}
                  key={vessel.id}
                  onKeyDown={(event) =>
                    moveVesselFromKeyboard(event, vessel.id)
                  }
                  onOpen={() => onOpenVessel(vessel)}
                  onPointerDown={(event) => {
                    if (!isEditingLayout) return
                    // Stopping the default keeps drags from selecting text, but also stops
                    // the browser focusing the tank, which the arrow keys need.
                    event.preventDefault()
                    event.currentTarget.focus({ preventScroll: true })
                    event.currentTarget.setPointerCapture(event.pointerId)
                    setDraggingVesselId(vessel.id)
                    setSelectedLayoutVesselId(vessel.id)
                  }}
                  onPointerMove={(event) =>
                    moveVesselFromPointer(event, vessel.id)
                  }
                  onPointerUp={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                      event.currentTarget.releasePointerCapture(event.pointerId)
                    }
                    setDraggingVesselId(null)
                  }}
                  onSelect={() => setSelectedLayoutVesselId(vessel.id)}
                  position={positionOf(vessel.id)}
                  showDetails={showDetails}
                  vessel={vessel}
                />
              ))}
              {filteredVessels.length === 0 && (
                <div className="empty-map-state">
                  <strong>No tanks match this view.</strong>
                  <span>Add a tank or change the current filters.</span>
                </div>
              )}
            </div>
          </div>

          {isEditingLayout && (
            <div className="layout-editor-footer">
              <div>
                <strong>Layout editor</strong>
                <span>
                  Drag tanks to match the cellar floor plan. For precise
                  placement, click a tank and use the arrow keys; hold Shift
                  for bigger steps.
                </span>
              </div>
              <p>
                {selectedLayoutVesselId
                  ? `Selected ${
                      vessels.find(
                        (vessel) => vessel.id === selectedLayoutVesselId,
                      )?.name ?? 'tank'
                    }`
                  : 'Select a tank to move it'}
                {hasUnsavedLayout ? ' · Unsaved changes' : ''}
              </p>
              {selectedLayoutVesselId && (
                <button
                  className="layout-reset-button"
                  onClick={() => onEditVessel(selectedLayoutVesselId)}
                  type="button"
                >
                  Edit tank
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function SummaryCard({
  accent,
  label,
  meta,
  value,
}: {
  accent: 'forest' | 'sage' | 'amber' | 'wine'
  label: string
  meta: string
  value: number
}) {
  return (
    <article className={`summary-card ${accent}`}>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <p>{meta}</p>
    </article>
  )
}

function MapVessel({
  batch,
  behindPlan,
  isEditing,
  isSelected,
  onKeyDown,
  onOpen,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onSelect,
  position,
  showDetails,
  vessel,
}: {
  batch?: Batch
  behindPlan: boolean
  isEditing: boolean
  isSelected: boolean
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
  onOpen: () => void
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onSelect: () => void
  position: CellarLayoutPosition
  showDetails: boolean
  vessel: Vessel
}) {
  const state = getVesselState(vessel, batch ? [batch] : [])
  const fillPercent = batch
    ? Math.min(100, Math.round((batch.currentVolumeL / vessel.capacityL) * 100))
    : 0

  const stateLabel: Record<VesselState, string> = {
    active: 'Active',
    attention: 'Attention',
    ready: 'Ready',
    'needs-cleaning': 'Needs cleaning',
  }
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
        isEditing
          ? `Move tank ${vesselLabel(vessel)}. Position ${Math.round(
              position.xPercent,
            )} percent across and ${Math.round(position.yPercent)} percent down.`
          : `${vesselLabel(vessel)}, ${stateLabel[state]}${
              behindPlan ? ', fermentation behind plan' : ''
            }`
      }
      aria-pressed={isEditing ? isSelected : undefined}
      className={`map-vessel state-${state} size-${size} ${
        isEditing ? 'editing' : ''
      } ${isSelected ? 'selected' : ''} ${behindPlan ? 'behind-plan' : ''}`}
      onClick={() => {
        if (isEditing) {
          onSelect()
          return
        }
        onOpen()
      }}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={
        {
          '--map-fill': `${fillPercent}%`,
          left: `${position.xPercent}%`,
          top: `${position.yPercent}%`,
        } as CSSProperties
      }
      title={isEditing ? `Move ${vesselLabel(vessel)}` : `Open ${vesselLabel(vessel)}`}
      type="button"
    >
      <span className="map-vessel-status">
        <span className={`state-dot ${state}`} />
        <span>{stateLabel[state]}</span>
        {behindPlan && <b className="map-plan-flag">Behind plan</b>}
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
            <strong>{vesselLabel(vessel)}</strong>
            <small>
              {batch
                ? `${fillPercent}% full · ${formatVolume(batch.currentVolumeL)}`
                : state === 'ready'
                  ? 'Ready · empty'
                  : 'Cleaning · empty'}
            </small>
          </span>
        </span>
      ) : (
        <span className="map-tank-shell">
          <span className="map-tank-neck" />
          <span className="map-tank-fill" />
          <span className="map-tank-copy">
            <strong>{vesselLabel(vessel)}</strong>
            {batch ? (
              <>
                <small>{fillPercent}% full</small>
                <b>{formatVolume(batch.currentVolumeL)}</b>
              </>
            ) : (
              <>
                <small>{state === 'ready' ? 'Ready' : 'Cleaning'}</small>
                <b>Empty</b>
              </>
            )}
          </span>
        </span>
      )}
      {showDetails && (
        <span className="map-vessel-caption">
          <b>{batch ? cardBatchLabel(vessel, batch) : stateLabel[state]}</b>
          <small>
            {batch
              ? `${batch.variety} · ${formatVolume(vessel.capacityL)} ${
                  vessel.tankType === 'barrel-group' ? 'barrels' : 'tank'
                }`
              : `${formatVolume(vessel.capacityL)} · ${
                  state === 'ready' ? 'Available' : 'Sanitation required'
                }`}
          </small>
        </span>
      )}
      {isEditing && (
        <span className="map-drag-handle">
          <Icon name="settings" size={12} />
        </span>
      )}
    </button>
  )
}
