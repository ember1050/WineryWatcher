import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type SetStateAction,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { initialCellarLayout, initialCellars, initialCellarSections } from '../../storage/sampleData'
import { cardBatchLabel, formatVolume, getVesselState, mapPosition, vesselLabel, winerySettings, winesIn } from '../../domain/domain'
import {
  carrySection,
  copiesPlaces,
  lineUp,
  mapBounds,
  matchSize,
  moveSection,
  moveTanks,
  fromMeters,
  lengthIn,
  pixelsPerMeter,
  resizeRoom,
  resizeSection,
  resizeTanks,
  roomBounds,
  roomLimits,
  roomSize,
  sectionAt,
  setApart,
  shapeContains,
  shapesOverlap,
  snapSection,
  snapTank,
  spaceEvenly,
  stepWithin,
  tankSizes,
  tileZoom,
  toMeters,
  turnLayout,
  zoomStepsFor,
  type DrawnShape,
  type Footprint,
  type RoomSize,
  type SnapGuides,
} from '../../domain/layout'
import { barrelStorage, isBarrel } from '../../domain/barrels'
import { checksDue } from '../../domain/checks'
import { planProgress } from '../../domain/fermentation'
import type {
  Batch,
  Cellar,
  CellarLayoutPosition,
  CellarSection,
  FermentationPlan,
  MapSide,
  Vessel,
  VesselState,
} from '../../domain/types'
import { ChoiceList } from '../../ui/ChoiceList'
import { Dialog, DialogFooter } from '../../ui/Dialog'
import { Icon, ModalFrame } from '../../ui/ui'
import { saveRoom } from '../../systems/definitions'
import { saveSections } from '../../systems/sections'
import { copyTank, removalPlan, saveTankDrafts, type TankDrafts } from '../../systems/tanks'
import {
  tryCommand,
  useCommand,
  useDensityScale,
  useWinery,
  WineryContext,
  type Permissions,
  type WinerySession,
} from '../../systems/winery'
import type { WineryKey, WinerySetters, WineryState } from '../../storage/wineryData'
import { AddTanksDialog } from '../tanks/AddTanksDialog'
import { TankDialog } from '../tanks/TankDialog'
import { strings } from '../../strings'
import { Button } from '../../ui/Button'
import { FormError } from '../../ui/Field'
import { Menu } from '../../ui/Menu'
import { Note } from '../../ui/Note'
import { usePersistentState } from '../../lib/usePersistentState'
import { CareLegend, MapRoom, MapSection, MapSections, MapVessel, MapZoom, RoomHandle, SectionHandle, SnapLines } from './CellarMap'
import styles from './CellarView.module.css'
import { EditControls, SectionTools, TankTools, type ToolSpot } from './LayoutTools'
import { mapSpace, useMapFit, wholeFit } from './useMapFit'

/** A cellar's room as the layout editor changes it: its size, once set, and its north side. */
type Room = Pick<Cellar, 'widthM' | 'lengthM'> & { north: MapSide }

/** Everything the layout editor keeps as drafts until Save, as Undo and Redo step through it. */
type Drafts = {
  layout: Record<string, CellarLayoutPosition>
  sections: Record<string, CellarSection[]>
  rooms: Record<string, Room>
  tanks: TankDrafts
}

/** A tank on the map as drawn on screen: a barrel's round top, or any other tank's box. */
function drawnShape(node: Element): DrawnShape {
  const top = node.querySelector('.map-barrel-top')
  if (top) {
    const box = top.getBoundingClientRect()
    return { kind: 'circle', x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width / 2 }
  }
  const box = (node.querySelector('.map-tank-shell, .map-barrel-rack') ?? node).getBoundingClientRect()
  return { kind: 'box', left: box.left, top: box.top, right: box.right, bottom: box.bottom }
}

/** The tanks drawn at a point on screen, the one on top first. */
function tanksAt(x: number, y: number) {
  // A tank is hit through its drawing's reach, as the rest of it lets clicks through (Emma 2026-12-29).
  const hit = document.elementsFromPoint(x, y).flatMap((node) => {
    const tank = node.closest('.map-vessel[data-vessel-id]')
    return tank && shapeContains(drawnShape(tank), x, y) ? [tank.getAttribute('data-vessel-id') ?? ''] : []
  })
  return [...new Set(hit)]
}

export function CellarView({
  batches,
  can,
  cellars,
  layoutPositions,
  now,
  onAddVessel,
  onAddVessels,
  onCheckDue,
  onCompare,
  onEditVessel,
  onLayoutChange,
  onNewWorkOrders,
  onNotice,
  onOpenVessel,
  onSelectCellar,
  plans,
  selectedCellarId,
  vessels: savedVessels,
}: {
  batches: Batch[]
  can: Permissions
  cellars: Cellar[]
  layoutPositions: Record<string, CellarLayoutPosition>
  now: number
  onAddVessel: (cellarId: string) => void
  /** Opens the dialog that adds a numbered run of tanks. */
  onAddVessels: (cellarId: string) => void
  /** Opens New work order measuring a fermentation check of these wines; left out for those who can't make orders. */
  onCheckDue?: (batchIds: string[]) => void
  /** Compares the wines in the tanks chosen on the map on one chart. */
  onCompare?: (batchIds: string[]) => void
  onEditVessel: (vesselId: string) => void
  onLayoutChange: (
    updater: (
      current: Record<string, CellarLayoutPosition>,
    ) => Record<string, CellarLayoutPosition>,
  ) => void
  /** Opens New work order for the tanks chosen on the map (#15); left out for those who can't make orders. */
  onNewWorkOrders?: (vesselIds: string[]) => void
  onNotice: (message: string) => void
  onOpenVessel: (vessel: Vessel) => void
  onSelectCellar: (cellarId: string) => void
  plans: FermentationPlan[]
  selectedCellarId: string
  vessels: Vessel[]
}) {
  // Tanks and sections are placed in percent of the room, so pointers are measured against it.
  const roomRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<'all' | VesselState>('all')
  const [sectionFilter, setSectionFilter] = useState('all')
  const [showDetails, setShowDetails] = useState(true)
  // The zoom as a multiple of the zoom that shows the whole room, which the controls call 100%.
  const [zoomFactor, setZoomFactor] = useState(1)
  // The section last zoomed to, whose magnifier then shows the whole room again; zooming by hand forgets it.
  const [zoomedSectionId, setZoomedSectionId] = useState<string | null>(null)
  const zoomBy = (next: number) => {
    setZoomFactor(next)
    setZoomedSectionId(null)
  }
  const [fullScreen, setFullScreen] = useState(false)
  const [draggingRoom, setDraggingRoom] = useState(false)
  const [isEditingLayout, setIsEditingLayout] = useState(false)
  // Tanks chosen on the map for work orders (#15): Ctrl- or ⌘-clicked, or in a box a mouse drags.
  const [chosenIds, setChosenIds] = useState<string[]>([])
  const clearChoice = () => setChosenIds([])
  // A section clicked, asking whether to make work orders for its tanks.
  const [askingSectionId, setAskingSectionId] = useState<string | null>(null)
  // A tank chosen by a Mac's Ctrl-click, which is a right-click, so a click that may follow doesn't take it out.
  const contextChosen = useRef<{ id: string; at: number } | null>(null)
  const toggleChosen = (vesselId: string) =>
    setChosenIds((current) => (current.includes(vesselId) ? current.filter((id) => id !== vesselId) : [...current, vesselId]))
  // Moves stay in a draft until Save; Cancel throws them away.
  const [draftLayout, setDraftLayout] = useState<Record<string, CellarLayoutPosition>>({})
  // Tanks added, pasted, or deleted are drafts too (Emma 2026-12-28), so Cancel takes them back.
  const [draftTanks, setDraftTanks] = useState<TankDrafts>({ added: [], removed: [] })
  const vessels = [...savedVessels.filter((vessel) => !draftTanks.removed.includes(vessel.id)), ...draftTanks.added]
  // Section changes are drafts too, kept per cellar.
  const session = useWinery()
  const { cellarSections, sanitationRecords, settings } = session.data.state
  const density = useDensityScale()
  const [draftSections, setDraftSections] = useState<Record<string, CellarSection[]>>({})
  // The room's size and north side are drafts too, kept per cellar.
  const [draftRooms, setDraftRooms] = useState<Record<string, Room>>({})
  // Undo and Redo step through the drafts made since editing began (Emma 2026-12-28).
  const [history, setHistory] = useState<{ past: Drafts[]; future: Drafts[] }>({ past: [], future: [] })
  const drafts: Drafts = { layout: draftLayout, sections: draftSections, rooms: draftRooms, tanks: draftTanks }
  // One step is one action: a whole drag, or all that one click or key changes. Arrow presses on the same
  // tanks or section, and typing a section's name, run on as one step.
  const step = useRef<{ open: boolean; key?: string }>({ open: false })
  const pressing = useRef(false)
  /** Called as the drafts change, so Undo can go back to how they stood before. */
  const remember = (key?: string) => {
    if (step.current.open || (key !== undefined && key === step.current.key)) return
    step.current = { open: true, key }
    setHistory((current) => ({ past: [...current.past, drafts], future: [] }))
    // Outside a drag, the step ends once this event's changes are made.
    if (pressing.current) return
    queueMicrotask(() => {
      step.current.open = false
    })
  }
  const scrollRef = useRef<HTMLDivElement>(null)
  const unit = winerySettings(settings).lengthUnit
  const storageOf = (vessel: Vessel) => barrelStorage(vessel, sanitationRecords, winerySettings(settings), now)
  const selectedCellar = cellars.find((cellar) => cellar.id === selectedCellarId)
  const room: Room = draftRooms[selectedCellarId] ?? {
    widthM: selectedCellar?.widthM,
    lengthM: selectedCellar?.lengthM,
    north: selectedCellar?.north ?? 'top',
  }
  const size = roomSize(room)
  const fit = useMapFit(scrollRef, size, draggingRoom)
  const zoomSteps = zoomStepsFor(fit)
  const factor = Math.min(zoomFactor, zoomSteps[zoomSteps.length - 1])
  const zoom = fit * factor
  // In a room of known size tanks may stand right by the walls.
  const bounds = size ? roomBounds : mapBounds
  const roomSave = useCommand(saveRoom)
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null)
  const sectionsSave = useCommand(saveSections)
  const savedSections = (cellarId: string) => cellarSections.filter((section) => section.cellarId === cellarId)
  const sections = [...(draftSections[selectedCellarId] ?? savedSections(selectedCellarId))].sort(
    (left, right) => left.layer - right.layer,
  )
  const selectedSection = sections.find((section) => section.id === selectedSectionId)
  const hasUnsavedLayout =
    Object.keys(draftLayout).length > 0 ||
    Object.keys(draftSections).length > 0 ||
    Object.keys(draftRooms).length > 0 ||
    draftTanks.added.length > 0 ||
    draftTanks.removed.length > 0
  const positionOf = (vesselId: string) => draftLayout[vesselId] ?? mapPosition(layoutPositions, vesselId)
  const [draggingVesselId, setDraggingVesselId] = useState<string | null>(null)
  // Tanks chosen in the layout editor, in the order they were chosen.
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  // Set once a press on a tank turns into a drag.
  const dragged = useRef(false)
  // Whether the last press on the map was on its floor, away from tanks, sections, handles, and tools:
  // a click there lets go of what was chosen, while a press that drags something or scrolls doesn't.
  const pressedFloor = useRef(false)
  // The box a mouse or pen drags to choose the tanks it touches, in percent of the room.
  const [selectionBox, setSelectionBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  // Set when a press ends a box, so the click that follows doesn't let go of what the box chose.
  const boxed = useRef(false)
  // A section just added, whose name takes the typing.
  const [namingSectionId, setNamingSectionId] = useState<string | null>(null)
  // Dragged tanks and sections snap into line with others, unless turned off on this device or Alt is held.
  const [snap, setSnap] = usePersistentState('winerywatcher.layout-snap', true)
  const [guides, setGuides] = useState<SnapGuides>({})
  const tanksSave = useCommand(saveTankDrafts)
  const [copiedIds, setCopiedIds] = useState<string[]>([])
  const copiedTanks = copiedIds.flatMap((id) => vessels.filter((vessel) => vessel.id === id))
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
  // Wines due a fermentation check (Gärkontrolle, Emma 2026-12-28), across the winery, by tank.
  const tankOf = (batch: Batch) => vessels.find((vessel) => vessel.id === batch.vesselId)
  const due = checksDue(batches, plans, winerySettings(settings), now).sort((left, right) =>
    vesselLabel(tankOf(left) ?? { name: '' }).localeCompare(vesselLabel(tankOf(right) ?? { name: '' }), undefined, { numeric: true }),
  )
  const dueIds = new Set(due.map((batch) => batch.id))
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

  // A tank's section is the drawn one it stands in; the rail lists those with tanks.
  const sectionOf = (vessel: Vessel) => sectionAt(sections, vessel.cellarId, positionOf(vessel.id))
  const tanksIn = (section: CellarSection) => cellarVessels.filter((vessel) => sectionOf(vessel)?.id === section.id)
  const availableSections = sections.filter((section) => tanksIn(section).length > 0)
  const shownSection = availableSections.some((section) => section.id === sectionFilter) ? sectionFilter : 'all'
  const filteredVessels = cellarVessels.filter((vessel) => {
    if (shownSection !== 'all' && sectionOf(vessel)?.id !== shownSection) return false
    if (filter === 'all') return true
    return getVesselState(vessel, batches) === filter
  })
  // Only chosen tanks still shown count, so a filter can't leave one chosen out of sight.
  const chosenShown = chosenIds.filter((id) => filteredVessels.some((vessel) => vessel.id === id))
  const choosingSomething = chosenShown.length > 0
  // Tanks are chosen for work orders (#15), or to compare their wines (Emma 2026-12-28).
  const canChoose = Boolean(onNewWorkOrders || onCompare)
  const chosenWines = winesIn(chosenShown, batches)
  // Escape lets go of them before it does anything else, such as leaving full screen.
  useEffect(() => {
    if (!choosingSomething) return
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return
      event.preventDefault()
      setChosenIds([])
    }
    document.addEventListener('keydown', escape, true)
    return () => document.removeEventListener('keydown', escape, true)
  }, [choosingSomething])
  // The tanks shown in a section, in name order: what a click on it offers work orders or a chart for.
  const shownIn = (section: CellarSection) =>
    filteredVessels
      .filter((vessel) => sectionOf(vessel)?.id === section.id)
      .sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
  const winesShownIn = (section: CellarSection) => winesIn(shownIn(section).map((vessel) => vessel.id), batches)
  const askingSection = sections.find((section) => section.id === askingSectionId)
  const askingTanks = askingSection ? shownIn(askingSection) : []
  const askingWines = askingSection ? winesShownIn(askingSection) : []
  const toggleGroup = (tanks: Vessel[]) =>
    setChosenIds((current) =>
      tanks.every((vessel) => current.includes(vessel.id))
        ? current.filter((id) => !tanks.some((vessel) => vessel.id === id))
        : [...current, ...tanks.map((vessel) => vessel.id).filter((id) => !current.includes(id))],
    )
  /** A click on a section (#15): with Ctrl or ⌘, its tanks join the choice or leave it; otherwise it offers work orders for them, or a chart of their wines. */
  const clickSection = (event: ReactMouseEvent<HTMLElement>, section: CellarSection) => {
    if (boxed.current) return
    if (event.ctrlKey || event.metaKey) toggleGroup(shownIn(section))
    else if (onNewWorkOrders || winesShownIn(section).length > 1) setAskingSectionId(section.id)
  }
  // Empty barrels on the map get a key to what their rims mean.
  const emptyBarrels = filteredVessels.filter((vessel) => isBarrel(vessel) && !vessel.batchId)

  // Tanks drawn over each other (#3): while the layout is edited they're outlined and named, read
  // from the screen, since a room without a size changes shape with it. A click where several are
  // drawn asks which was meant.
  const [overlaps, setOverlaps] = useState<Array<[string, string]>>([])
  const [choosingAmong, setChoosingAmong] = useState<string[] | null>(null)
  const drawnIds = filteredVessels.map((vessel) => vessel.id).join(' ')
  useLayoutEffect(() => {
    const floor = roomRef.current
    if (!isEditingLayout || !floor) return
    const measure = () => {
      const drawn = [...floor.querySelectorAll('.map-vessel[data-vessel-id]')].map((node) => ({
        id: node.getAttribute('data-vessel-id') ?? '',
        shape: drawnShape(node),
      }))
      const found: Array<[string, string]> = []
      drawn.forEach((first, index) => {
        for (const second of drawn.slice(index + 1)) if (shapesOverlap(first.shape, second.shape)) found.push([first.id, second.id])
      })
      setOverlaps((current) => (JSON.stringify(current) === JSON.stringify(found) ? current : found))
    }
    measure()
    // A room without a size takes the shape of the window, so tanks can come to overlap as it changes.
    const observer = new ResizeObserver(measure)
    observer.observe(floor)
    return () => observer.disconnect()
  }, [isEditingLayout, draftLayout, layoutPositions, room.widthM, room.lengthM, room.north, zoom, drawnIds])
  // The chosen tanks' tools stand over the tank chosen last, where tanks in a row don't hide them,
  // read from the screen as the overlaps are; they make way while tanks are dragged.
  const toolsFor = isEditingLayout && !draggingVesselId && !selectionBox ? selectedIds.at(-1) : undefined
  const [toolSpot, setToolSpot] = useState<ToolSpot | null>(null)
  useLayoutEffect(() => {
    const floor = roomRef.current
    const place = () => {
      const node = [...(floor?.querySelectorAll('.map-vessel[data-vessel-id]') ?? [])].find(
        (item) => item.getAttribute('data-vessel-id') === toolsFor,
      )
      const canvas = floor?.closest('.cellar-map-canvas')
      if (!toolsFor || !floor || !node || !canvas) {
        setToolSpot(null)
        return
      }
      const room = floor.getBoundingClientRect()
      const box = node.getBoundingClientRect()
      // Near the top of the map they stand under the tank instead, so they aren't cut off.
      const side = box.top - canvas.getBoundingClientRect().top < 60 ? 'below' : 'above'
      const next: ToolSpot = {
        side,
        x: ((box.left + box.width / 2 - room.left) / room.width) * 100,
        y: (((side === 'above' ? box.top : box.bottom) - room.top) / room.height) * 100,
      }
      setToolSpot((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next))
    }
    place()
    if (!toolsFor || !floor) return
    const observer = new ResizeObserver(place)
    observer.observe(floor)
    return () => observer.disconnect()
  }, [toolsFor, draftLayout, layoutPositions, room.widthM, room.lengthM, zoom, showDetails, drawnIds])
  const shownOverlaps = isEditingLayout ? overlaps : []
  const overlapping = new Set(shownOverlaps.flat())
  const labelOf = (id: string) => {
    const vessel = vessels.find((item) => item.id === id)
    return vessel ? vesselLabel(vessel) : id
  }
  const overlapNote =
    shownOverlaps.length > 0
      ? strings.map.overlap.note(shownOverlaps.map(([first, second]) => strings.map.overlap.pair(labelOf(first), labelOf(second))))
      : null
  /** Opens the tank clicked; where tanks are drawn over each other, asks which. Enter or Space opens the focused one. */
  const openAt = (event: ReactMouseEvent<HTMLButtonElement>, vessel: Vessel) => {
    const here = event.detail === 0 ? [] : tanksAt(event.clientX, event.clientY)
    if (here.length > 1) setChoosingAmong(here)
    else onOpenVessel(vessels.find((item) => item.id === here[0]) ?? vessel)
  }

  const chooseTank = (vesselId: string) => {
    setSelectedSectionId(null)
    setSelectedIds([vesselId])
  }
  const toggleSelected = (vesselId: string) =>
    setSelectedIds((current) =>
      current.includes(vesselId) ? current.filter((id) => id !== vesselId) : [...current, vesselId],
    )

  /** Applies a layout tool to tanks (the chosen ones by default), as a draft until Save. */
  const changeTanks = (
    change: (positions: Record<string, CellarLayoutPosition>) => Record<string, CellarLayoutPosition>,
    ids = selectedIds,
    stepKey?: string,
  ) => {
    if (ids.length === 0) return
    remember(stepKey)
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
    setSelectedSectionId(null)
    dragged.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    setDraggingVesselId(vesselId)
  }

  /** How far a snap pulls, in percent of the room: a few pixels, more for a finger. */
  const snapReach = (box: DOMRect, pointerType: string) => {
    const pixels = pointerType === 'touch' ? 12 : 8
    return { x: (pixels / box.width) * 100, y: (pixels / box.height) * 100 }
  }

  /** Drags the chosen tanks together, keeping the pressed one under the pointer, snapped into line with the others. */
  const moveVesselFromPointer = (event: ReactPointerEvent<HTMLButtonElement>, vesselId: string) => {
    if (!isEditingLayout || draggingVesselId !== vesselId) return
    const box = roomRef.current?.getBoundingClientRect()
    if (!box) return
    const current = positionOf(vesselId)
    dragged.current = true
    const ids = selectedIds.includes(vesselId) ? selectedIds : [vesselId]
    const pointer = { x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 }
    const others = cellarVessels.filter((vessel) => !ids.includes(vessel.id)).map((vessel) => positionOf(vessel.id))
    const target = snap && !event.altKey ? snapTank(pointer, others, snapReach(box, event.pointerType)) : { ...pointer, guides: {} }
    const moved = moveTanks(
      Object.fromEntries(ids.map((id) => [id, positionOf(id)])),
      target.x - current.xPercent,
      target.y - current.yPercent,
      bounds,
    )
    remember()
    setDraftLayout((current) => ({ ...current, ...moved }))
    // A guide shows only where the tank really lined up; the room's edge can stop a group short.
    const landed = moved[vesselId]
    setGuides({
      x: target.guides.x !== undefined && Math.abs(landed.xPercent - target.guides.x) < 0.01 ? target.guides.x : undefined,
      y: target.guides.y !== undefined && Math.abs(landed.yPercent - target.guides.y) < 0.01 ? target.guides.y : undefined,
    })
  }

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>, vesselId: string) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    // Pressing one of several chosen tanks without dragging chooses just that one.
    if (draggingVesselId === vesselId && !dragged.current && selectedIds.length > 1) setSelectedIds([vesselId])
    setDraggingVesselId(null)
    setGuides({})
  }

  /** Keeps the tanks to paste copies of: with Paste, from the Add menu, or with Ctrl or ⌘ and V. */
  const copyTanks = (ids: string[]) => {
    const copied = ids.flatMap((id) => vessels.filter((vessel) => vessel.id === id))
    if (copied.length === 0) return
    setCopiedIds(copied.map((vessel) => vessel.id))
    onNotice(copied.length === 1 ? strings.map.layout.copied(vesselLabel(copied[0])) : strings.map.layout.copiedMany(copied.length))
  }

  /**
   * Adds copies of the copied tanks to the cellar on screen, chosen so they can be moved straight away: one
   * beside its original, several set out as the originals are (Emma 2026-12-28).
   */
  const pasteTanks = () => {
    if (copiedTanks.length === 0) return
    let next = draftState
    let notice: string | undefined
    // Where each copy's original stands, by copy.
    const originals: Record<string, CellarLayoutPosition> = {}
    for (const source of copiedTanks) {
      const id = crypto.randomUUID()
      const { outcome, refused } = tryCommand(copyTank, next, { from: source.id, id, cellarId: selectedCellarId }, session.user.name)
      if (!outcome) {
        setDraftError(refused ?? null)
        return
      }
      next = { ...next, ...outcome.changes }
      notice = outcome.notice
      const { scale, xPercent, yPercent } = mapPosition(draftState.cellarLayout, source.id)
      originals[id] = { xPercent, yPercent, ...(scale === undefined ? {} : { scale }) }
    }
    const ids = Object.keys(originals)
    if (ids.length > 1) {
      // From another cellar, they keep the originals' places; there's nothing of theirs to go beside.
      const sameRoom = copiedTanks.every((vessel) => vessel.cellarId === selectedCellarId)
      const places = sameRoom ? copiesPlaces(originals, sections, selectedCellarId, bounds) : originals
      next = { ...next, cellarLayout: { ...next.cellarLayout, ...places } }
      notice = strings.map.layout.pasted(ids.flatMap((id) => next.vessels.filter((vessel) => vessel.id === id).map(vesselLabel)))
    }
    keepDraft({ vessels: next.vessels, cellarLayout: next.cellarLayout })
    setDraftError(null)
    setSelectedIds(ids)
    if (notice) onNotice(notice)
  }

  /** Arrow keys move the chosen tanks, and + and − resize them. */
  const editFromKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>, vesselId: string) => {
    if (!isEditingLayout) return
    const direction = { ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1] }[event.key]
    const resize = { '+': tankSizes.step, '=': tankSizes.step, '-': -tankSizes.step }[event.key]
    if (!direction && resize === undefined) return
    event.preventDefault()
    const ids = selectedIds.includes(vesselId) ? selectedIds : [vesselId]
    if (!selectedIds.includes(vesselId)) setSelectedIds(ids)
    setSelectedSectionId(null)
    const step = event.shiftKey ? 5 : 1
    changeTanks(
      (positions) =>
        direction ? moveTanks(positions, direction[0] * step, direction[1] * step, bounds) : resizeTanks(positions, resize ?? 0),
      ids,
      `tanks ${ids.join(' ')}`,
    )
  }

  const changeSections = (change: (current: CellarSection[]) => CellarSection[], stepKey?: string) => {
    remember(stepKey)
    setDraftSections((current) => ({
      ...current,
      [selectedCellarId]: change(current[selectedCellarId] ?? savedSections(selectedCellarId)),
    }))
  }
  const changeSection = (id: string, patch: Partial<CellarSection>, stepKey?: string) =>
    changeSections((current) => current.map((section) => (section.id === id ? { ...section, ...patch } : section)), stepKey)
  /** Puts a moved section, and what it carried, where they now stand, as drafts. */
  const placeCarried = (
    { sections: moved, positions }: { sections: CellarSection[]; positions: Record<string, CellarLayoutPosition> },
    stepKey?: string,
  ) => {
    const byId = new Map(moved.map((item) => [item.id, item]))
    changeSections((current) => current.map((item) => byId.get(item.id) ?? item), stepKey)
    if (Object.keys(positions).length > 0) setDraftLayout((current) => ({ ...current, ...positions }))
  }
  const chooseSection = (id: string | null) => {
    setSelectedIds([])
    setSelectedSectionId(id)
  }

  const addSection = () => {
    const id = crypto.randomUUID()
    changeSections((current) => [
      ...current,
      {
        id,
        cellarId: selectedCellarId,
        name: strings.map.sections.newName(current.length + 1),
        xPercent: 35,
        yPercent: 35,
        widthPercent: 30,
        heightPercent: 25,
        layer: Math.max(0, ...current.map((section) => section.layer)) + 1,
      },
    ])
    chooseSection(id)
    setNamingSectionId(id)
  }
  /** Add › Section: opens the layout editor if it isn't open, then adds a section. */
  const startSection = () => {
    clearChoice()
    setIsEditingLayout(true)
    addSection()
  }

  /** Where the pointer is, in percent of the map. */
  const pointerOnMap = (event: { clientX: number; clientY: number }) => {
    const bounds = roomRef.current!.getBoundingClientRect()
    return { x: ((event.clientX - bounds.left) / bounds.width) * 100, y: ((event.clientY - bounds.top) / bounds.height) * 100 }
  }

  /**
   * Moves or resizes a section with the pointer until it's let go. The window
   * follows the pointer, because a section loses pointer capture as it redraws.
   */
  const startSectionDrag = (event: ReactPointerEvent<HTMLElement>, part: 'move' | 'resize', section: CellarSection) => {
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    chooseSection(section.id)
    const start = pointerOnMap(event)
    const change = part === 'move' ? moveSection : resizeSection
    // Moving takes along the sections drawn inside it and the tanks in them, from where they stood.
    const positions = cellarPositions()
    const carried = new Set(part === 'move' ? carrySection(section, sections, positions, 0, 0, bounds).sections.map((item) => item.id) : [section.id])
    const others = sections.filter((other) => !carried.has(other.id))
    const follow = (move: PointerEvent) => {
      const at = pointerOnMap(move)
      let changed = { ...section, ...change(section, at.x - start.x, at.y - start.y) }
      let lines: SnapGuides = {}
      if (snap && !move.altKey && roomRef.current) {
        const snapped = snapSection(changed, others, snapReach(roomRef.current.getBoundingClientRect(), move.pointerType), part)
        changed = { ...changed, ...snapped.change }
        lines = snapped.guides
      }
      if (part === 'resize') {
        changeSection(section.id, changed)
        setGuides(lines)
        return
      }
      const wanted = { x: changed.xPercent - section.xPercent, y: changed.yPercent - section.yPercent }
      const moved = carrySection(section, sections, positions, wanted.x, wanted.y, bounds)
      placeCarried(moved)
      // A guide stays only where its tanks let the section reach it.
      setGuides({ x: moved.shift.x === wanted.x ? lines.x : undefined, y: moved.shift.y === wanted.y ? lines.y : undefined })
    }
    const stop = () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', stop)
      setGuides({})
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', stop)
  }

  /**
   * Draws a box from a press on the floor, or inside a section that isn't
   * chosen, choosing the tanks it touches as it grows; with Shift, as well as
   * those already chosen. A press that doesn't move is a click: on a section it
   * chooses the section, and on the floor the floor's click lets go. Escape
   * puts back what was chosen. For a mouse or pen; a finger scrolls the map.
   */
  const startBox = (event: ReactPointerEvent<HTMLElement>, section?: CellarSection) => {
    const room = roomRef.current
    if (!room) return
    const pressed = event.currentTarget
    const start = pointerOnMap(event)
    const from = { x: event.clientX, y: event.clientY }
    const before = { ids: selectedIds, sectionId: selectedSectionId }
    const kept = event.shiftKey ? selectedIds : []
    let chosen = kept
    let drawing = false
    const follow = (move: PointerEvent) => {
      // A few pixels of wobble still make a click.
      if (!drawing && Math.hypot(move.clientX - from.x, move.clientY - from.y) < 4) return
      drawing = true
      const box = boxBetween(start, pointerOnMap(move))
      setSelectionBox(box)
      chosen = [...new Set([...kept, ...tanksTouched(room, box)])]
      setSelectedSectionId(null)
      setSelectedIds(chosen)
    }
    const noSelecting = (select: Event) => select.preventDefault()
    const stop = () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('keydown', escape, true)
      document.removeEventListener('selectstart', noSelecting)
      setSelectionBox(null)
    }
    const finish = () => {
      stop()
      if (!drawing) {
        if (section) chooseSection(section.id)
        return
      }
      boxed.current = true
      // The arrow keys then move what the box chose, rather than the section pressed.
      const last = room.querySelector<HTMLElement>(`.map-vessel[data-vessel-id="${CSS.escape(chosen.at(-1) ?? '')}"]`)
      if (last) last.focus({ preventScroll: true })
      else if (section) pressed.blur()
    }
    const escape = (key: KeyboardEvent) => {
      if (key.key !== 'Escape') return
      key.preventDefault()
      key.stopPropagation()
      stop()
      boxed.current = true
      setSelectedIds(before.ids)
      setSelectedSectionId(before.sectionId)
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('keydown', escape, true)
    document.addEventListener('selectstart', noSelecting)
  }

  /** The box between where a drag started and where it is, in percent of the room, kept inside it. */
  const boxBetween = (start: { x: number; y: number }, at: { x: number; y: number }) => {
    const within = (value: number) => Math.min(100, Math.max(0, value))
    const [left, top] = [within(Math.min(start.x, at.x)), within(Math.min(start.y, at.y))]
    return { x: left, y: top, width: within(Math.max(start.x, at.x)) - left, height: within(Math.max(start.y, at.y)) - top }
  }
  /** The tanks a box on the map touches, as they're drawn on screen. */
  const tanksTouched = (room: HTMLElement, box: { x: number; y: number; width: number; height: number }) => {
    const bounds = room.getBoundingClientRect()
    const onScreen: DrawnShape = {
      kind: 'box',
      left: bounds.left + (box.x / 100) * bounds.width,
      top: bounds.top + (box.y / 100) * bounds.height,
      right: bounds.left + ((box.x + box.width) / 100) * bounds.width,
      bottom: bounds.top + ((box.y + box.height) / 100) * bounds.height,
    }
    return [...room.querySelectorAll('.map-vessel[data-vessel-id]')]
      .filter((node) => shapesOverlap(drawnShape(node), onScreen, 0))
      .map((node) => node.getAttribute('data-vessel-id') ?? '')
  }

  /**
   * Outside editing (#15): a mouse or pen dragged from the floor, or a section, chooses the tanks the box
   * touches for work orders; with Ctrl or ⌘, as well as those chosen. Escape puts back what was chosen.
   * A press that doesn't move is a click, which the floor and the sections answer.
   */
  const startChoiceBox = (event: ReactPointerEvent<HTMLElement>) => {
    const room = roomRef.current
    if (!room) return
    const start = pointerOnMap(event)
    const from = { x: event.clientX, y: event.clientY }
    const before = chosenIds
    const kept = event.ctrlKey || event.metaKey ? chosenIds : []
    let drawing = false
    const follow = (move: PointerEvent) => {
      if (!drawing && Math.hypot(move.clientX - from.x, move.clientY - from.y) < 4) return
      drawing = true
      const box = boxBetween(start, pointerOnMap(move))
      setSelectionBox(box)
      setChosenIds([...new Set([...kept, ...tanksTouched(room, box)])])
    }
    const noSelecting = (select: Event) => select.preventDefault()
    const stop = () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('keydown', escape, true)
      document.removeEventListener('selectstart', noSelecting)
      setSelectionBox(null)
    }
    const finish = () => {
      stop()
      if (drawing) boxed.current = true
    }
    const escape = (key: KeyboardEvent) => {
      if (key.key !== 'Escape') return
      key.preventDefault()
      key.stopPropagation()
      stop()
      boxed.current = true
      setChosenIds(before)
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('keydown', escape, true)
    document.addEventListener('selectstart', noSelecting)
  }
  /** Enter chooses a section; arrow keys move it, or resize it from its corner handle. */
  const editSectionFromKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>, part: 'move' | 'resize', section: CellarSection) => {
    const direction = { ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1] }[event.key]
    if (!direction && event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    chooseSection(section.id)
    if (!direction) return
    const step = event.shiftKey ? 5 : 1
    const stepKey = `section ${section.id}`
    if (part === 'move') placeCarried(carrySection(section, sections, cellarPositions(), direction[0] * step, direction[1] * step, bounds), stepKey)
    else changeSection(section.id, resizeSection(section, direction[0] * step, direction[1] * step), stepKey)
  }

  const layerSection = (front: boolean) => {
    if (!selectedSection) return
    const layers = sections.map((section) => section.layer)
    changeSection(selectedSection.id, { layer: front ? Math.max(...layers) + 1 : Math.min(...layers) - 1 })
  }

  const cellarPositions = () => Object.fromEntries(cellarVessels.map((vessel) => [vessel.id, positionOf(vessel.id)]))

  // While the layout is edited, the tank dialogs and copying work on the drafts: the winery as Save would leave it.
  const draftState: WineryState = {
    ...session.data.state,
    vessels,
    cellarLayout: { ...layoutPositions, ...draftLayout },
    cellarSections: [...cellarSections.filter((section) => !draftSections[section.cellarId]), ...Object.values(draftSections).flat()],
  }
  /** Keeps what a command changed as drafts: tanks added or deleted, and places. Nothing else is kept. */
  const keepDraft = (changes: Partial<WineryState>) => {
    remember()
    const tanks = changes.vessels
    if (tanks) {
      const saved = new Set(savedVessels.map((vessel) => vessel.id))
      const gone = savedVessels.filter((vessel) => !tanks.some((item) => item.id === vessel.id)).map((vessel) => vessel.id)
      setDraftTanks((current) => ({ added: tanks.filter((vessel) => !saved.has(vessel.id)), removed: [...new Set([...current.removed, ...gone])] }))
    }
    const places = changes.cellarLayout
    if (places) {
      setDraftLayout((current) => {
        const kept = Object.fromEntries(Object.entries(current).filter(([id]) => id in places))
        for (const [id, position] of Object.entries(places)) if (position !== draftState.cellarLayout[id]) kept[id] = position
        return kept
      })
    }
  }
  const draftSession: WinerySession = {
    ...session,
    data: {
      ...session.data,
      state: draftState,
      set: Object.fromEntries(
        Object.keys(session.data.set).map((key) => [
          key,
          (action: SetStateAction<unknown>) => {
            const current = draftState[key as WineryKey]
            keepDraft({ [key]: typeof action === 'function' ? (action as (value: unknown) => unknown)(current) : action })
          },
        ]),
      ) as unknown as WinerySetters,
    },
    notify: onNotice,
  }
  const [draftError, setDraftError] = useState<string | null>(null)
  // Taking the chosen tanks off the map asks first, saying which are deleted and which archived (Emma 2026-12-28).
  const [deleting, setDeleting] = useState<string[] | null>(null)
  const deletingPlan = deleting ? removalPlan(draftState, deleting) : null
  const byName = (left: Vessel, right: Vessel) => vesselLabel(left).localeCompare(vesselLabel(right), undefined, { numeric: true })
  // Those that go first, then those that stay, each in name order.
  const deletingTanks = deletingPlan
    ? [...[...deletingPlan.deleted, ...deletingPlan.archived].sort(byName), ...deletingPlan.staying.map(({ vessel }) => vessel).sort(byName)]
    : []
  const deletingCount = deletingPlan ? deletingPlan.deleted.length + deletingPlan.archived.length : 0
  const askDelete = () => {
    if (selectedIds.length > 0) setDeleting(selectedIds)
  }
  const deleteTanks = () => {
    setDeleting(null)
    if (!deletingPlan || deletingCount === 0) return
    const gone = [...deletingPlan.deleted, ...deletingPlan.archived].map((vessel) => vessel.id)
    const added = new Set(draftTanks.added.map((vessel) => vessel.id))
    remember()
    setDraftTanks((current) => ({
      added: current.added.filter((vessel) => !gone.includes(vessel.id)),
      removed: [...current.removed, ...gone.filter((id) => !added.has(id))],
    }))
    setDraftLayout((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !(added.has(id) && gone.includes(id)))))
    setSelectedIds([])
  }
  // The tank dialogs, opened on the drafts while the layout is edited.
  const [drafting, setDrafting] = useState<{ kind: 'tank' | 'tanks'; vesselId?: string } | null>(null)
  const addTank = () => (isEditingLayout ? setDrafting({ kind: 'tank' }) : onAddVessel(selectedCellarId))
  const addTanks = () => (isEditingLayout ? setDrafting({ kind: 'tanks' }) : onAddVessels(selectedCellarId))
  /** A new tank's details are drafts too; a saved tank's are saved from its own dialog. */
  const editTank = (vesselId: string) =>
    draftTanks.added.some((vessel) => vessel.id === vesselId) ? setDrafting({ kind: 'tank', vesselId }) : onEditVessel(vesselId)
  const drafted = (cellarId: string) => {
    setDrafting(null)
    if (cellarId !== selectedCellarId) onSelectCellar(cellarId)
  }
  const changeRoom = (next: Room) => {
    remember()
    setDraftRooms((current) => ({ ...current, [selectedCellarId]: next }))
  }

  /** Puts the drafts back as they stood at a step, letting go of what was chosen. */
  const restore = (to: Drafts) => {
    step.current = { open: false }
    setDraftLayout(to.layout)
    setDraftSections(to.sections)
    setDraftRooms(to.rooms)
    setDraftTanks(to.tanks)
    setSelectedIds([])
    setSelectedSectionId(null)
    setDraftError(null)
  }
  const undo = () => {
    const previous = history.past.at(-1)
    if (!previous) return
    setHistory({ past: history.past.slice(0, -1), future: [drafts, ...history.future] })
    restore(previous)
  }
  const redo = () => {
    const [next, ...later] = history.future
    if (!next) return
    setHistory({ past: [...history.past, drafts], future: later })
    restore(next)
  }
  // While the layout is edited, Ctrl or ⌘ with Z undoes, with Shift and Z or with Y redoes, and with C and V
  // copies the chosen tanks and pastes them, and Delete takes them off the map; not while typing, or with a
  // dialog open.
  useEffect(() => {
    if (!isEditingLayout) return
    const shortcut = (event: KeyboardEvent) => {
      const typing = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')
      if (event.defaultPrevented || typing || document.querySelector('dialog[open]')) return
      const command = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (!command && (key === 'delete' || key === 'backspace') && selectedIds.length > 0) askDelete()
      else if (!command) return
      else if (key === 'z' && event.shiftKey) redo()
      else if (key === 'z') undo()
      else if (key === 'y') redo()
      else if (key === 'c' && selectedIds.length > 0) copyTanks(selectedIds)
      else if (key === 'v' && copiedTanks.length > 0) pasteTanks()
      else return
      event.preventDefault()
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  })
  // A drag is one step however many moves it makes: it ends once everything the release sets off is done.
  useEffect(() => {
    if (!isEditingLayout) return
    const press = () => {
      pressing.current = true
    }
    const release = () =>
      window.setTimeout(() => {
        pressing.current = false
        step.current.open = false
      })
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    return () => {
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
    }
  }, [isEditingLayout])

  /** Says which tanks and sections a new size would leave outside the room. */
  const roomOutside = (ids: string[]) =>
    strings.map.room.outside(
      ids
        .map((id) => {
          const vessel = cellarVessels.find((item) => item.id === id)
          return vessel ? vesselLabel(vessel) : (sections.find((section) => section.id === id)?.name ?? id)
        })
        .join(', '),
    )

  /** Gives the room a new size, keeping everything where it stands, or says what would end up outside. */
  const resizeRoomTo = (next: RoomSize, from = size) => {
    const resized = resizeRoom(from, next, cellarPositions(), sections)
    if (resized.outside.length > 0) return roomOutside(resized.outside)
    setWallError(null)
    setDraftLayout((current) => ({ ...current, ...resized.positions }))
    changeSections(() => resized.sections)
    changeRoom({ ...room, ...next })
    return null
  }

  // Why the room's far walls stopped short while dragging or with the arrow keys.
  const [wallError, setWallError] = useState<string | null>(null)
  /** A side `units` whole feet or meters longer, within the room limits. */
  const sideBy = (meters: number, units: number) => {
    const { min, max } = roomLimits[unit]
    return toMeters(Math.min(max, Math.max(min, fromMeters(meters, unit) + units)), unit)
  }

  /**
   * The size a room without one is drawn at, in whole feet or meters, for its
   * corner to start from: dragging it then sizes the room without moving the tanks.
   */
  const drawnSize = (): RoomSize | undefined => {
    const box = roomRef.current?.getBoundingClientRect()
    if (!box || box.width <= 0 || box.height <= 0) return undefined
    const { min, max } = roomLimits[unit]
    const side = (pixels: number) =>
      toMeters(Math.min(max, Math.max(min, Math.round(fromMeters(pixels / zoom / pixelsPerMeter, unit)))), unit)
    return { widthM: side(box.width), lengthM: side(box.height) }
  }

  /**
   * Moves the room's far walls with the pointer, in whole feet or meters. Each
   * step starts from where everything stood when the drag began, so nothing
   * drifts; the walls stop before leaving a tank or section outside.
   */
  const startRoomDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const from = size ?? drawnSize()
    if (!from || !roomRef.current) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    const start = { size: from, positions: cellarPositions(), sections, x: event.clientX, y: event.clientY }
    const unitsPerPixel = fromMeters(from.widthM, unit) / roomRef.current.getBoundingClientRect().width
    setDraggingRoom(true)
    const follow = (move: PointerEvent) => {
      const next = {
        widthM: sideBy(start.size.widthM, Math.round((move.clientX - start.x) * unitsPerPixel)),
        lengthM: sideBy(start.size.lengthM, Math.round((move.clientY - start.y) * unitsPerPixel)),
      }
      const resized = resizeRoom(start.size, next, start.positions, start.sections)
      if (resized.outside.length > 0) {
        setWallError(roomOutside(resized.outside))
        return
      }
      setWallError(null)
      setDraftLayout((current) => ({ ...current, ...resized.positions }))
      changeSections(() => resized.sections)
      changeRoom({ ...room, ...next })
    }
    const stop = () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', stop)
      setDraggingRoom(false)
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', stop)
  }

  /** Arrow keys on the room's corner move its far walls one foot or meter, or five with Shift. */
  const resizeRoomFromKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const direction = { ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1] }[event.key]
    const from = direction && (size ?? drawnSize())
    if (!direction || !from) return
    event.preventDefault()
    const step = event.shiftKey ? 5 : 1
    setWallError(
      resizeRoomTo({ widthM: sideBy(from.widthM, direction[0] * step), lengthM: sideBy(from.lengthM, direction[1] * step) }, from),
    )
  }

  /** Each drawn tank's picture, in meters from the point it stands on, as drawn now. */
  const footprints = (): Record<string, Footprint> => {
    const floor = roomRef.current
    if (!floor || !size) return {}
    const box = floor.getBoundingClientRect()
    const perMeter = box.width / size.widthM
    return Object.fromEntries(
      [...floor.querySelectorAll('.map-vessel[data-vessel-id]')].map((node) => {
        const id = node.getAttribute('data-vessel-id') ?? ''
        const at = positionOf(id)
        const x = box.left + (box.width * at.xPercent) / 100
        const y = box.top + (box.height * at.yPercent) / 100
        const shape = drawnShape(node)
        const edges =
          shape.kind === 'circle' ? { left: shape.x - shape.r, right: shape.x + shape.r, top: shape.y - shape.r, bottom: shape.y + shape.r } : shape
        return [
          id,
          { left: (edges.left - x) / perMeter, right: (edges.right - x) / perMeter, top: (edges.top - y) / perMeter, bottom: (edges.bottom - y) / perMeter },
        ]
      }),
    )
  }

  // A turn sets apart the tanks it draws over each other once the turned room is drawn at the zoom that fits
  // it (Emma 2026-12-28): a room drawn small shows tanks as tiles, which stand differently around their points.
  const turning = useRef<{ room: RoomSize; positions: Record<string, CellarLayoutPosition>; footprints: Record<string, Footprint> } | null>(null)
  const turnRoom = () => {
    if (!size) return
    const turned = turnLayout({ ...size, north: room.north }, cellarPositions(), sections)
    turning.current = { room: size, positions: turned.start, footprints: footprints() }
    setDraftLayout((current) => ({ ...current, ...turned.positions }))
    changeSections(() => turned.sections)
    changeRoom(turned.room)
  }
  // After every drawing, as the zoom that fits a turned room only comes with the drawing after its first.
  useLayoutEffect(() => {
    const before = turning.current
    if (!before) return
    const settle = () => {
      const scroll = scrollRef.current
      const fits = scroll ? wholeFit(scroll, size) : undefined
      if (fits !== undefined && fits !== fit) return
      turning.current = null
      if (!size) return
      const apart = setApart(before, { room: { ...size, north: room.north }, positions: cellarPositions(), sections, footprints: footprints() })
      if (Object.keys(apart).length > 0) setDraftLayout((current) => ({ ...current, ...apart }))
    }
    settle()
  })

  /**
   * Zooms in on a section as far as it still shows whole, and brings it to the middle of the map (Emma
   * 2026-12-29), as far as the map scrolls: the whole map in the window where it fits, then the section
   * centred in what shows of it.
   */
  const zoomTo = (section: CellarSection) => {
    const scroll = scrollRef.current
    const shown = roomRef.current?.querySelector(`[data-section="${section.id}"]`)
    if (!scroll || !shown) return
    const space = mapSpace(scroll)
    const box = shown.getBoundingClientRect()
    setZoomFactor(stepWithin(zoomSteps, factor * Math.min(space.width / box.width, space.height / box.height)))
    setZoomedSectionId(section.id)
    requestAnimationFrame(() => {
      // Instant, so the centring below measures where things end up.
      scroll.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'nearest' })
      const view = scroll.getBoundingClientRect()
      const left = Math.max(view.left + scroll.clientLeft, 0)
      const right = Math.min(view.left + scroll.clientLeft + scroll.clientWidth, window.innerWidth)
      const top = Math.max(view.top + scroll.clientTop, 0)
      const bottom = Math.min(view.top + scroll.clientTop + scroll.clientHeight, window.innerHeight)
      const target = shown.getBoundingClientRect()
      // The browser keeps a scroll within the map's extent.
      scroll.scrollTo({
        behavior: 'instant',
        left: scroll.scrollLeft + (target.left + target.right) / 2 - (left + right) / 2,
        top: scroll.scrollTop + (target.top + target.bottom) / 2 - (top + bottom) / 2,
      })
    })
  }

  /** Full screen: the sections and the map fill the window, and the browser's own full screen too, where it has one. */
  const leaveFullScreen = () => {
    setFullScreen(false)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
  }
  const toggleFullScreen = () => {
    if (fullScreen) return leaveFullScreen()
    setFullScreen(true)
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
  }
  useEffect(() => {
    if (!fullScreen) return
    // Leaving the browser's full screen, with Esc or its own controls, leaves the map's too.
    const left = () => {
      if (!document.fullscreenElement) setFullScreen(false)
    }
    // Esc leaves, unless it's closing something else first.
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) leaveFullScreen()
    }
    document.addEventListener('fullscreenchange', left)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', left)
      document.removeEventListener('keydown', escape)
    }
  }, [fullScreen])
  // Opening a tank leaves the map, and the browser's full screen with it.
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    },
    [],
  )

  const finishEditing = () => {
    setDraggingVesselId(null)
    setWallError(null)
    setIsEditingLayout(false)
    setSelectedIds([])
    setSelectedSectionId(null)
    setCopiedIds([])
    setDeleting(null)
    setDraftLayout({})
    setDraftSections({})
    setDraftRooms({})
    setDraftTanks({ added: [], removed: [] })
    setDrafting(null)
    setDraftError(null)
    setHistory({ past: [], future: [] })
    step.current = { open: false }
  }

  const saveLayout = () => {
    // A room or section that can't be saved keeps the editor open with the reason shown.
    for (const [cellarId, next] of Object.entries(draftRooms)) {
      if (!roomSave.run({ cellarId, widthM: next.widthM, lengthM: next.lengthM, north: next.north })) return
    }
    for (const [cellarId, list] of Object.entries(draftSections)) {
      if (!sectionsSave.run({ cellarId, sections: list })) return
    }
    // New tanks go in with their places; deleted ones take theirs with them.
    const placed = Object.fromEntries(draftTanks.added.map((vessel) => [vessel.id, positionOf(vessel.id)]))
    if ((draftTanks.added.length > 0 || draftTanks.removed.length > 0) && !tanksSave.run({ ...draftTanks, positions: placed })) return
    const changes = Object.fromEntries(Object.entries(draftLayout).filter(([id]) => !(id in placed) && !draftTanks.removed.includes(id)))
    if (Object.keys(changes).length > 0) onLayoutChange((current) => ({ ...current, ...changes }))
    if (hasUnsavedLayout) onNotice('Cellar map saved.')
    finishEditing()
  }

  const cancelLayout = () => {
    if (hasUnsavedLayout) onNotice('Layout changes discarded.')
    finishEditing()
  }

  // Only the sample cellar has a drawn layout to go back to.
  const sampleSections = initialCellarSections.filter((section) => section.cellarId === selectedCellarId)
  const sampleCellar = initialCellars.find((cellar) => cellar.id === selectedCellarId)
  const canResetLayout = cellarVessels.some((vessel) => initialCellarLayout[vessel.id]) || sampleSections.length > 0
  const resetLayout = () => {
    remember()
    const next: Record<string, CellarLayoutPosition> = {}
    cellarVessels.forEach((vessel) => {
      if (initialCellarLayout[vessel.id]) next[vessel.id] = initialCellarLayout[vessel.id]
    })
    setDraftLayout((current) => ({ ...current, ...next }))
    if (sampleSections.length > 0) changeSections(() => sampleSections)
    if (sampleCellar) changeRoom({ widthM: sampleCellar.widthM, lengthM: sampleCellar.lengthM, north: sampleCellar.north ?? 'top' })
    chooseSection(null)
  }

  // Why the last change to the layout couldn't be made, shown over the map.
  const layoutError = wallError ?? roomSave.error ?? sectionsSave.error ?? tanksSave.error ?? draftError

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
          }% tank occupancy`}
          value={activeCount}
        />
        <SummaryCard accent="sage" label="Ready tanks" value={readyCount} />
        <SummaryCard accent="amber" label="Need cleaning" value={dirtyCount} />
        <SummaryCard accent="wine" label="Needs review" meta={strings.map.tiles.review} value={reviewCount} />
      </section>

      {reviewVessel && (
        <section className="attention-banner">
          <span className="attention-icon">
            <Icon name="alert" />
          </span>
          <div>
            <strong>
              {attentionVessel
                ? strings.map.banner.warm(attentionVessel.name)
                : strings.map.banner.behind(behindVessel?.name ?? '')}
            </strong>
            <span>
              {[
                [attentionBatch?.variety, attentionBatch?.number].filter(Boolean).join(' '),
                !attentionVessel &&
                  (behindProgress?.actual !== null &&
                  behindProgress?.actual !== undefined &&
                  behindProgress.expected !== null
                    ? strings.map.banner.densities(density.format(behindProgress.actual), density.format(behindProgress.expected))
                    : strings.map.banner.noDensity),
                reviewCount > 1 && strings.map.banner.more(reviewCount - 1),
              ]
                .filter(Boolean)
                .join(' · ')}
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

      {due.length > 0 && (
        <section aria-label={strings.checks.due(due.length)} className={styles.checks}>
          <Icon name="clock" />
          <div>
            <strong>{strings.checks.due(due.length)}</strong>
            <span>{due.map((batch) => vesselLabel(tankOf(batch) ?? { name: batch.number })).join(' · ')}</span>
          </div>
          {onCheckDue && (
            <Button icon="plus" onClick={() => onCheckDue(due.map((batch) => batch.id))} size="small" variant="primary">
              {strings.checks.make}
            </Button>
          )}
        </section>
      )}

      <div className={`cellar-workbench ${fullScreen ? 'is-fullscreen' : ''}`}>
        <aside className="cellar-switcher" aria-label="Cellar sections">
          <button
            className={shownSection === 'all' ? 'active' : undefined}
            onClick={() => {
              setSectionFilter('all')
              zoomBy(1)
            }}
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
              className={shownSection === section.id ? 'active' : undefined}
              key={section.id}
              // Its tanks alone, zoomed in on (Emma 2026-12-28); All shows the whole room again.
              onClick={() => {
                setSectionFilter(section.id)
                zoomTo(section)
              }}
              title={section.name}
              type="button"
            >
              <span className="cellar-thumbnail compact">
                <i />
                <i />
              </span>
              <b>{section.name}</b>
              <small>{tanksIn(section).length}</small>
            </button>
          ))}
        </aside>

        <section
          className={`panel cellar-panel ${showDetails ? 'show-details' : ''}`}
          // Layout changes are a draft until saved, so a new version waits to reload (#7).
          data-editing={isEditingLayout || undefined}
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
                    clearChoice()
                    zoomBy(1)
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
                <span>{strings.tanks.list.count(cellarVessels.length)}</span>
              </div>
            </div>
            <div className="cellar-toolbar">
              {can.manage && (
              <div className="cellar-layout-actions">
                <Menu
                  items={[
                    { label: strings.map.add.tank, onSelect: addTank },
                    { label: strings.map.add.several, onSelect: addTanks },
                    { label: strings.map.add.section, onSelect: startSection },
                    ...(isEditingLayout && copiedTanks.length > 0
                      ? [
                          {
                            label:
                              copiedTanks.length === 1 ? strings.map.add.copy(vesselLabel(copiedTanks[0])) : strings.map.add.copies(copiedTanks.length),
                            onSelect: pasteTanks,
                          },
                        ]
                      : []),
                  ]}
                  label={strings.map.add.label}
                  trigger={(props) => (
                    <button {...props} className="layout-reset-button" type="button">
                      <Icon name="plus" size={14} />
                      {strings.map.add.label}
                      <Icon name="chevron-down" size={12} />
                    </button>
                  )}
                />
                {!isEditingLayout ? (
                  <button
                    className="layout-edit-button"
                    onClick={() => {
                      setIsEditingLayout(true)
                      setSelectedIds([])
                      clearChoice()
                    }}
                    type="button"
                  >
                    <Icon name="pencil" size={15} />
                    Edit layout
                  </button>
                ) : (
                  <>
                    <button
                      aria-label={strings.map.layout.undo}
                      className="layout-reset-button"
                      disabled={history.past.length === 0}
                      onClick={undo}
                      title={strings.map.layout.undoHint}
                      type="button"
                    >
                      <Icon name="undo-arrow" size={15} />
                    </button>
                    <button
                      aria-label={strings.map.layout.redo}
                      className="layout-reset-button"
                      disabled={history.future.length === 0}
                      onClick={redo}
                      title={strings.map.layout.redoHint}
                      type="button"
                    >
                      <Icon name="redo-arrow" size={15} />
                    </button>
                    <button
                      aria-label={strings.map.layout.paste}
                      className="layout-reset-button"
                      disabled={copiedTanks.length === 0}
                      onClick={pasteTanks}
                      title={
                        copiedTanks.length === 0
                          ? strings.map.layout.pasteNothing
                          : copiedTanks.length === 1
                            ? strings.map.layout.pasteHint(vesselLabel(copiedTanks[0]))
                            : strings.map.layout.pasteHintMany(copiedTanks.length)
                      }
                      type="button"
                    >
                      <Icon name="clipboard" size={15} />
                    </button>
                    <button className="layout-reset-button" onClick={cancelLayout} type="button">
                      Cancel
                    </button>
                    {canResetLayout && (
                      <button className="layout-reset-button" onClick={resetLayout} type="button">
                        Reset
                      </button>
                    )}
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
                aria-pressed={showDetails}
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
            {canChoose && !isEditingLayout && choosingSomething && (
              <div aria-label={strings.map.choosing.label} className={styles.chosen} role="region">
                <strong aria-live="polite">{strings.map.choosing.count(chosenShown.length)}</strong>
                <div className={styles.chosenActions}>
                  {onNewWorkOrders && (
                    <Button icon="plus" onClick={() => onNewWorkOrders(chosenShown)} size="small" variant="primary">
                      {strings.tanks.list.newOrders(chosenShown.length)}
                    </Button>
                  )}
                  {onCompare && chosenWines.length > 1 && (
                    <Button icon="activity" onClick={() => onCompare(chosenWines)} size="small">
                      {strings.batches.list.compare}
                    </Button>
                  )}
                  <Button onClick={clearChoice} size="small">
                    {strings.map.choosing.clear}
                  </Button>
                </div>
              </div>
            )}
            <div
              className="cellar-map-scroll"
              onClick={() => {
                if (boxed.current || !pressedFloor.current) return
                // Outside editing, a click on the floor lets go of the tanks chosen for work orders (#15).
                if (!isEditingLayout) return clearChoice()
                setSelectedIds([])
                setSelectedSectionId(null)
              }}
              onContextMenu={(event) => {
                // On a Mac, Ctrl-click is a right-click: on the map it chooses a tank, as on other computers (#15),
                // and a Ctrl-drag draws its box without a menu.
                if (isEditingLayout || !canChoose || !event.ctrlKey) return
                event.preventDefault()
                const vesselId = (event.target as Element).closest('.map-vessel[data-vessel-id]')?.getAttribute('data-vessel-id')
                if (!vesselId) return
                contextChosen.current = { id: vesselId, at: event.timeStamp }
                toggleChosen(vesselId)
              }}
              onPointerDown={(event) => {
                boxed.current = false
                pressedFloor.current = !(event.target as Element).closest('button, input, [data-map-tools], [data-section-name]')
                // A mouse or pen pressed on the floor can draw a box; the scroll bars and a finger scroll.
                const fromFloor = pressedFloor.current && event.target !== event.currentTarget
                if (fromFloor && event.pointerType !== 'touch' && event.button === 0) {
                  if (isEditingLayout) startBox(event)
                  else if (canChoose) startChoiceBox(event)
                }
              }}
              ref={scrollRef}
            >
              <MapRoom
                cellar={room}
                editing={isEditingLayout}
                label="Spatial map of the fermentation cellar"
                overlay={
                  <>
                    {filteredVessels.length === 0 && cellarVessels.length > 0 && (
                      <div className="empty-map-state">
                        <strong>{strings.map.emptyMap.filtered}</strong>
                        <span>{strings.map.emptyMap.filteredHint}</span>
                      </div>
                    )}
                    {cellarVessels.length === 0 && (
                      <div className="empty-map-state">
                        <strong>{strings.map.emptyMap.noTanks}</strong>
                        <span>{can.manage ? strings.map.emptyMap.ownerHint : strings.map.emptyMap.memberHint}</span>
                        {can.manage && (
                          <div className="empty-map-actions">
                            <Button icon="plus" onClick={addTanks} variant="primary">
                              {strings.tanks.bulk.open}
                            </Button>
                            <Button icon="plus" onClick={addTank}>
                              {strings.tanks.addTitle}
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                }
                roomRef={roomRef}
                unit={unit}
                zoom={zoom}
              >
                <MapSections>
                  {sections.map((section) => (
                    <MapSection
                      chooseLabel={strings.map.choosing.section(section.name)}
                      editing={isEditingLayout}
                      key={section.id}
                      mapZoom={zoom}
                      onChoose={canChoose && shownIn(section).length > 0 ? (event) => clickSection(event, section) : undefined}
                      onKeyDown={(event) => editSectionFromKeyboard(event, 'move', section)}
                      onNamePointerDown={(event) => startSectionDrag(event, 'move', section)}
                      onPointerDown={(event) => {
                        // Outside editing, a mouse or pen dragged from a section chooses tanks for work orders (#15).
                        if (!isEditingLayout) {
                          if (event.pointerType !== 'touch' && event.button === 0) startChoiceBox(event)
                          return
                        }
                        // Inside a section not yet chosen, a mouse or pen draws a box; a chosen one, or a finger, moves it.
                        if (section.id === selectedSectionId || event.pointerType === 'touch') startSectionDrag(event, 'move', section)
                        else if (event.button === 0) startBox(event, section)
                      }}
                      // Sections with tanks, as in the side list (Emma 2026-12-29); an empty one has nothing to zoom to.
                      onZoomTo={tanksIn(section).length > 0 ? () => (section.id === zoomedSectionId ? zoomBy(1) : zoomTo(section)) : undefined}
                      section={section}
                      selected={section.id === selectedSectionId}
                      zoomed={section.id === zoomedSectionId}
                    />
                  ))}
                </MapSections>

                {filteredVessels.map((vessel) => (
                  <MapVessel
                    action={isEditingLayout ? 'move' : 'open'}
                    batch={batches.find((batch) => batch.id === vessel.batchId)}
                    behindPlan={Boolean(
                      vessel.batchId && behindPlan.has(vessel.batchId),
                    )}
                    checkDue={Boolean(vessel.batchId && dueIds.has(vessel.batchId))}
                    isSelected={isEditingLayout ? selectedIds.includes(vessel.id) : choosingSomething ? chosenIds.includes(vessel.id) : undefined}
                    key={vessel.id}
                    onClick={(event) => {
                      // Ctrl or ⌘ chooses a tank for work orders (#15), or takes it out, unless a Mac's Ctrl-click just did.
                      if (!isEditingLayout && canChoose && (event.metaKey || event.ctrlKey)) {
                        const viaMenu = contextChosen.current
                        if (!(viaMenu?.id === vessel.id && event.timeStamp - viaMenu.at < 1000)) toggleChosen(vessel.id)
                      }
                      else if (!isEditingLayout) openAt(event, vessel)
                      // Presses choose tanks as they start; this is Enter or Space.
                      else if (event.detail === 0) {
                        if (event.shiftKey) toggleSelected(vessel.id)
                        else chooseTank(vessel.id)
                      }
                    }}
                    onKeyDown={(event) => editFromKeyboard(event, vessel.id)}
                    onPointerDown={(event) => startDrag(event, vessel.id)}
                    onPointerMove={(event) => moveVesselFromPointer(event, vessel.id)}
                    onPointerUp={(event) => endDrag(event, vessel.id)}
                    overlapping={overlapping.has(vessel.id)}
                    position={positionOf(vessel.id)}
                    showDetails={showDetails}
                    storage={storageOf(vessel)}
                    tile={zoom < tileZoom}
                    vessel={vessel}
                  />
                ))}
                {isEditingLayout && (
                  <RoomHandle
                    inside={!size}
                    label={
                      size
                        ? strings.map.room.resize(
                            strings.map.room.size(lengthIn(size.widthM, unit), lengthIn(size.lengthM, unit), strings.units[unit].short),
                          )
                        : strings.map.room.sizeByDragging
                    }
                    mapZoom={zoom}
                    onKeyDown={resizeRoomFromKeyboard}
                    onPointerDown={startRoomDrag}
                  />
                )}
                {isEditingLayout && <SnapLines guides={guides} />}
                {selectionBox && (
                  <div
                    className={styles.selectionBox}
                    data-selection-box
                    style={{ height: `${selectionBox.height}%`, left: `${selectionBox.x}%`, top: `${selectionBox.y}%`, width: `${selectionBox.width}%` }}
                  />
                )}
                {isEditingLayout && selectedSection && (
                  <SectionHandle
                    mapZoom={zoom}
                    onKeyDown={(event) => editSectionFromKeyboard(event, 'resize', selectedSection)}
                    onPointerDown={(event) => startSectionDrag(event, 'resize', selectedSection)}
                    section={selectedSection}
                  />
                )}
                {isEditingLayout && selectedSection && (
                  <SectionTools
                    mapZoom={zoom}
                    naming={selectedSection.id === namingSectionId}
                    onDelete={() => {
                      changeSections((current) => current.filter((section) => section.id !== selectedSection.id))
                      chooseSection(null)
                    }}
                    onLayer={layerSection}
                    onNamed={() => setNamingSectionId(null)}
                    onRename={(name) => changeSection(selectedSection.id, { name }, `name ${selectedSection.id}`)}
                    section={selectedSection}
                  />
                )}
                {toolsFor && toolSpot && (
                  <TankTools
                    mapZoom={zoom}
                    onCopy={() => copyTanks(selectedIds)}
                    onDelete={askDelete}
                    onEdit={editTank}
                    onLineUp={(direction) => changeTanks((positions) => lineUp(positions, selectedIds[0], direction))}
                    onMatchSize={() => changeTanks((positions) => matchSize(positions, selectedIds[0]))}
                    onResize={(larger) => changeTanks((positions) => resizeTanks(positions, larger ? tankSizes.step : -tankSizes.step))}
                    onSpaceEvenly={() => changeTanks((positions) => spaceEvenly(positions))}
                    selected={selectedIds.flatMap((id) => vessels.filter((vessel) => vessel.id === id))}
                    spot={toolSpot}
                  />
                )}
              </MapRoom>
            </div>
            <MapZoom
              factor={factor}
              fullScreen={fullScreen}
              onFullScreen={toggleFullScreen}
              onZoom={zoomBy}
              steps={zoomSteps}
              tools={
                isEditingLayout && (
                  <EditControls
                    onRotate={turnRoom}
                    onSnap={setSnap}
                    rotateUnavailable={size ? undefined : strings.map.room.rotateNeedsSize}
                    snap={snap}
                    unit={unit}
                  />
                )
              }
            />
            {isEditingLayout && (layoutError || overlapNote) && (
              <div className={styles.notices}>
                {layoutError && <FormError>{layoutError}</FormError>}
                {overlapNote && <Note>{overlapNote}</Note>}
              </div>
            )}
          </div>

          {emptyBarrels.length > 0 && (
            <CareLegend needsCleaning={emptyBarrels.some((vessel) => getVesselState(vessel, batches) === 'needs-cleaning')} />
          )}

        </section>
      </div>
      {drafting && (
        <WineryContext.Provider value={draftSession}>
          {drafting.kind === 'tanks' ? (
            <AddTanksDialog cellarId={selectedCellarId} onAdded={drafted} onClose={() => setDrafting(null)} />
          ) : (
            <TankDialog
              cellarId={selectedCellarId}
              onClose={() => setDrafting(null)}
              onSaved={drafted}
              vessel={vessels.find((vessel) => vessel.id === drafting.vesselId)}
            />
          )}
        </WineryContext.Provider>
      )}
      {deletingPlan && deletingTanks.length > 0 && (
        <Dialog
          // Emma 2026-12-28: just Delete, the tanks' names big enough not to miss, and in the notice any that can't be deleted yet.
          detail={
            deletingTanks.length > 1 ? (
              <ul className={styles.chips}>
                {deletingTanks.map((vessel) => (
                  <li data-staying={deletingPlan.staying.some((kept) => kept.vessel.id === vessel.id) || undefined} key={vessel.id}>
                    {vesselLabel(vessel)}
                  </li>
                ))}
              </ul>
            ) : undefined
          }
          onClose={() => setDeleting(null)}
          title={strings.map.layout.removing.title(deletingTanks.length, vesselLabel(deletingTanks[0]))}
        >
          {deletingPlan.staying.length > 0 && (
            <Note>
              {deletingPlan.staying
                .map(({ holding, orders, vessel }) =>
                  holding === undefined
                    ? strings.map.layout.removing.ordered(vesselLabel(vessel), orders)
                    : strings.map.layout.removing.holding(vesselLabel(vessel), holding),
                )
                .join('\n')}
            </Note>
          )}
          <DialogFooter>
            <Button onClick={() => setDeleting(null)}>{strings.common.cancel}</Button>
            {deletingCount > 0 && (
              <Button icon="trash" onClick={deleteTanks} variant="danger">
                {strings.map.layout.removing.confirm(deletingCount, deletingCount === deletingTanks.length)}
              </Button>
            )}
          </DialogFooter>
        </Dialog>
      )}
      {askingSection && (
        <Dialog eyebrow={strings.map.choosing.sectionEyebrow} onClose={() => setAskingSectionId(null)} title={askingSection.name}>
          <Note>
            {askingTanks
              .map((vessel) => {
                const batch = batches.find((item) => item.id === vessel.batchId)
                return batch ? `${vesselLabel(vessel)} · ${batch.number}` : vesselLabel(vessel)
              })
              .join('\n')}
          </Note>
          <DialogFooter>
            <Button onClick={() => setAskingSectionId(null)}>{strings.common.cancel}</Button>
            {onCompare && askingWines.length > 1 && (
              <Button
                icon="activity"
                onClick={() => {
                  setAskingSectionId(null)
                  onCompare(askingWines)
                }}
              >
                {strings.batches.list.compare}
              </Button>
            )}
            {onNewWorkOrders && (
              <Button
                icon="plus"
                onClick={() => {
                  setAskingSectionId(null)
                  onNewWorkOrders(askingTanks.map((vessel) => vessel.id))
                }}
                variant="primary"
              >
                {strings.tanks.list.newOrders(askingTanks.length)}
              </Button>
            )}
          </DialogFooter>
        </Dialog>
      )}
      {choosingAmong && (
        <ModalFrame eyebrow={strings.map.overlap.eyebrow} onClose={() => setChoosingAmong(null)} title={strings.map.overlap.title}>
          <ChoiceList
            choices={choosingAmong.flatMap((id) => {
              const vessel = vessels.find((item) => item.id === id)
              if (!vessel) return []
              const batch = batches.find((item) => item.id === vessel.batchId)
              const group = vessel.tankType === 'barrel-group'
              const capacity = formatVolume(vessel.capacityL)
              return [
                {
                  id,
                  title: vesselLabel(vessel),
                  description: batch
                    ? `${cardBatchLabel(vessel, batch)} · ${strings.map.batchCaption(batch.variety, capacity, group)}`
                    : strings.map.emptyCaption(capacity, group),
                  mark: <Icon name="vessels" size={16} />,
                },
              ]
            })}
            label={strings.map.overlap.label}
            onChoose={(id) => {
              setChoosingAmong(null)
              const vessel = vessels.find((item) => item.id === id)
              if (vessel) onOpenVessel(vessel)
            }}
          />
        </ModalFrame>
      )}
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
  /** A line under the count, where the label alone doesn't say enough. */
  meta?: string
  value: number
}) {
  return (
    <article className={`summary-card ${accent}`}>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      {meta && <p>{meta}</p>}
    </article>
  )
}
