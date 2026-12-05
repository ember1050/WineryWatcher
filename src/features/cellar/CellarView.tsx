import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { initialCellarLayout } from '../../storage/sampleData'
import { getVesselState, mapPosition } from '../../domain/domain'
import { arrangeInRows as arrangeRows, lineUp, matchSize, moveTanks, resizeTanks, spaceEvenly, tankSizes } from '../../domain/layout'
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
import { copyTank } from '../../systems/tanks'
import { useCommand, type Permissions } from '../../systems/winery'
import { CellarFloor, MapVessel, MapZoom } from './CellarMap'
import styles from './CellarView.module.css'
import { LayoutTools } from './LayoutTools'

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
  const [zoom, setZoom] = useState(1)
  const [isEditingLayout, setIsEditingLayout] = useState(false)
  // Moves stay in a draft until Save; Cancel throws them away.
  const [draftLayout, setDraftLayout] = useState<Record<string, CellarLayoutPosition>>({})
  const hasUnsavedLayout = Object.keys(draftLayout).length > 0
  const positionOf = (vesselId: string) => draftLayout[vesselId] ?? mapPosition(layoutPositions, vesselId)
  const [draggingVesselId, setDraggingVesselId] = useState<string | null>(null)
  // Tanks chosen in the layout editor, in the order they were chosen.
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  // Set once a press on a tank turns into a drag.
  const dragged = useRef(false)
  const copy = useCommand(copyTank)
  const [copiedId, setCopiedId] = useState<string | null>(null)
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

  const toggleSelected = (vesselId: string) =>
    setSelectedIds((current) =>
      current.includes(vesselId) ? current.filter((id) => id !== vesselId) : [...current, vesselId],
    )

  /** Applies a layout tool to tanks (the chosen ones by default), as a draft until Save. */
  const changeTanks = (
    change: (positions: Record<string, CellarLayoutPosition>) => Record<string, CellarLayoutPosition>,
    ids = selectedIds,
  ) => {
    if (ids.length === 0) return
    const changed = change(Object.fromEntries(ids.map((id) => [id, positionOf(id)])))
    setDraftLayout((current) => ({ ...current, ...changed }))
  }

  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>, vesselId: string) => {
    if (!isEditingLayout) return
    // Stopping the default keeps drags from selecting text, but also stops
    // the browser focusing the tank, which the arrow keys need.
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    if (event.shiftKey) {
      toggleSelected(vesselId)
      return
    }
    if (!selectedIds.includes(vesselId)) setSelectedIds([vesselId])
    dragged.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    setDraggingVesselId(vesselId)
  }

  /** Drags the chosen tanks together, keeping the pressed one under the pointer. */
  const moveVesselFromPointer = (event: ReactPointerEvent<HTMLButtonElement>, vesselId: string) => {
    if (!isEditingLayout || draggingVesselId !== vesselId) return
    const canvas = canvasRef.current
    if (!canvas) return
    const bounds = canvas.getBoundingClientRect()
    const current = positionOf(vesselId)
    dragged.current = true
    changeTanks(
      (positions) =>
        moveTanks(
          positions,
          ((event.clientX - bounds.left) / bounds.width) * 100 - current.xPercent,
          ((event.clientY - bounds.top) / bounds.height) * 100 - current.yPercent,
        ),
      selectedIds.includes(vesselId) ? selectedIds : [vesselId],
    )
  }

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>, vesselId: string) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    // Pressing one of several chosen tanks without dragging chooses just that one.
    if (draggingVesselId === vesselId && !dragged.current && selectedIds.length > 1) setSelectedIds([vesselId])
    setDraggingVesselId(null)
  }

  /** Adds a copy of the copied tank to the cellar on screen, chosen so it can be moved straight away. */
  const pasteTank = () => {
    if (!copiedId) return
    const id = crypto.randomUUID()
    if (copy.run({ from: copiedId, id, cellarId: selectedCellarId })) setSelectedIds([id])
  }

  /** Arrow keys move the chosen tanks, + and − resize them, and Ctrl or ⌘ with C and V copy one. */
  const editFromKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>, vesselId: string) => {
    if (!isEditingLayout) return
    if ((event.metaKey || event.ctrlKey) && ['c', 'v'].includes(event.key.toLowerCase())) {
      event.preventDefault()
      if (event.key.toLowerCase() === 'c') setCopiedId(vesselId)
      else pasteTank()
      return
    }
    const direction = { ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1] }[event.key]
    const resize = { '+': tankSizes.step, '=': tankSizes.step, '-': -tankSizes.step }[event.key]
    if (!direction && resize === undefined) return
    event.preventDefault()
    const ids = selectedIds.includes(vesselId) ? selectedIds : [vesselId]
    if (!selectedIds.includes(vesselId)) setSelectedIds(ids)
    const step = event.shiftKey ? 5 : 1
    changeTanks(
      (positions) =>
        direction ? moveTanks(positions, direction[0] * step, direction[1] * step) : resizeTanks(positions, resize ?? 0),
      ids,
    )
  }

  const finishEditing = () => {
    setDraggingVesselId(null)
    setIsEditingLayout(false)
    setSelectedIds([])
    setCopiedId(null)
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
    setSelectedIds([])
  }

  const arrangeInRows = () => {
    changeTanks((positions) => arrangeRows(cellarVessels, positions), cellarVessels.map((vessel) => vessel.id))
    setSelectedIds([])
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
                    setSelectedIds([])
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
                      setSelectedIds([])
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

          <div className={styles.frame}>
            <div className="cellar-map-scroll">
              <div
                aria-label="Spatial map of the fermentation cellar"
                className={`cellar-map-canvas ${
                  isEditingLayout ? 'editing' : ''
                }`}
                ref={canvasRef}
                // Zoom scales sizes in pixels but not percentages, so the width scales too.
                style={{ width: `${zoom * 100}%`, zoom }}
              >
                <CellarFloor cellarId={selectedCellarId} />

                {filteredVessels.map((vessel) => (
                  <MapVessel
                    action={isEditingLayout ? 'move' : 'open'}
                    batch={batches.find((batch) => batch.id === vessel.batchId)}
                    behindPlan={Boolean(
                      vessel.batchId && behindPlan.has(vessel.batchId),
                    )}
                    isSelected={isEditingLayout ? selectedIds.includes(vessel.id) : undefined}
                    key={vessel.id}
                    onClick={(event) => {
                      if (!isEditingLayout) onOpenVessel(vessel)
                      // Presses choose tanks as they start; this is Enter or Space.
                      else if (event.detail === 0) {
                        if (event.shiftKey) toggleSelected(vessel.id)
                        else setSelectedIds([vessel.id])
                      }
                    }}
                    onKeyDown={(event) => editFromKeyboard(event, vessel.id)}
                    onPointerDown={(event) => startDrag(event, vessel.id)}
                    onPointerMove={(event) => moveVesselFromPointer(event, vessel.id)}
                    onPointerUp={(event) => endDrag(event, vessel.id)}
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
            <MapZoom onZoom={setZoom} zoom={zoom} />
          </div>

          {isEditingLayout && (
            <LayoutTools
              copied={vessels.find((vessel) => vessel.id === copiedId)}
              error={copy.error}
              onCopy={setCopiedId}
              onEditTank={onEditVessel}
              onLineUp={(direction) => changeTanks((positions) => lineUp(positions, selectedIds[0], direction))}
              onMatchSize={() => changeTanks((positions) => matchSize(positions, selectedIds[0]))}
              onPaste={pasteTank}
              onResize={(larger) => changeTanks((positions) => resizeTanks(positions, larger ? tankSizes.step : -tankSizes.step))}
              onSpaceEvenly={() => changeTanks((positions) => spaceEvenly(positions))}
              selected={selectedIds.flatMap((id) => vessels.filter((vessel) => vessel.id === id))}
              unsaved={hasUnsavedLayout}
            />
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
