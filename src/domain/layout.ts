import { mapPosition } from './domain'
import type { Cellar, CellarLayoutPosition, CellarSection, LengthUnit, MapSide, Vessel } from './types'

type Positions = Record<string, CellarLayoutPosition>
type Bounds = { left: number; right: number; top: number; bottom: number }

/** Tanks keep clear of the map's edges, in percent of its width and height. */
export const mapBounds: Bounds = { left: 5, right: 95, top: 9, bottom: 91 }
/** In a room of known size, tanks may stand anywhere inside its walls. */
export const roomBounds: Bounds = { left: 0, right: 100, top: 0, bottom: 100 }
export const tankSizes = { smallest: 0.6, largest: 1.8, step: 0.1 }
/** Zoom steps, as multiples of the zoom at which the whole room shows (100%). */
export const zoomSteps = [1, 1.5, 2, 3, 4, 6, 8]
/** A map zooms in until tanks are twice their drawn size, and always to 200%. */
export const maxZoom = 2
/** Below this zoom a tank card's words are too small to read, so tanks show as tiles. */
export const tileZoom = 0.75

export interface MapBox {
  width: number
  height: number
}

/** The zoom at which a map of `natural` size shows whole in `space`, at most `maxZoom`. */
export const fitZoom = (space: MapBox, natural: MapBox) =>
  Math.min(maxZoom, space.width / natural.width, space.height / natural.height)

/** The zoom steps for a map whose whole room shows at `fit`. */
export const zoomStepsFor = (fit: number) => zoomSteps.filter((step) => step <= 2 || step * fit <= maxZoom)

/** The largest step no more than `factor`, and at least 100%: how far to zoom so something still fits. */
export const stepWithin = (steps: number[], factor: number) =>
  Math.max(1, ...steps.filter((step) => step <= factor + 0.001))

/** The next step in (1) or out (-1) from `factor`, which needn't be a step itself. */
export const nextStep = (steps: number[], factor: number, direction: 1 | -1) =>
  direction === 1 ? steps.find((step) => step > factor + 0.001) : steps.findLast((step) => step < factor - 0.001)

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const round = (value: number) => Math.round(value * 100) / 100
const map = (positions: Positions, change: (position: CellarLayoutPosition) => CellarLayoutPosition) =>
  Object.fromEntries(Object.entries(positions).map(([id, position]) => [id, change(position)]))

/** Moves tanks together, keeping their arrangement; the group stops when any of them meets an edge. */
export function moveTanks(positions: Positions, dx: number, dy: number, bounds = mapBounds): Positions {
  const all = Object.values(positions)
  const x = clamp(dx, bounds.left - Math.min(...all.map((item) => item.xPercent)), bounds.right - Math.max(...all.map((item) => item.xPercent)))
  const y = clamp(dy, bounds.top - Math.min(...all.map((item) => item.yPercent)), bounds.bottom - Math.max(...all.map((item) => item.yPercent)))
  return map(positions, (position) => ({ ...position, xPercent: round(position.xPercent + x), yPercent: round(position.yPercent + y) }))
}

/** Makes tanks larger or smaller, between the smallest and largest sizes. */
export const resizeTanks = (positions: Positions, step: number): Positions =>
  map(positions, (position) => ({
    ...position,
    scale: round(clamp((position.scale ?? 1) + step, tankSizes.smallest, tankSizes.largest)),
  }))

/** Lines tanks up with the first one: across in a row, or down in a column. */
export function lineUp(positions: Positions, first: string, direction: 'row' | 'column'): Positions {
  const anchor = positions[first]
  return map(positions, (position) =>
    direction === 'row' ? { ...position, yPercent: anchor.yPercent } : { ...position, xPercent: anchor.xPercent },
  )
}

/** Gives tanks the first one's size. */
export const matchSize = (positions: Positions, first: string): Positions =>
  map(positions, (position) => ({ ...position, scale: positions[first].scale ?? 1 }))

/** Spaces tanks evenly between the outermost ones, across or down; by default along their longer spread. */
export function spaceEvenly(positions: Positions, direction?: 'row' | 'column'): Positions {
  const all = Object.values(positions)
  const spread = (axis: 'xPercent' | 'yPercent') =>
    Math.max(...all.map((item) => item[axis])) - Math.min(...all.map((item) => item[axis]))
  const axis = (direction ?? (spread('xPercent') >= spread('yPercent') ? 'row' : 'column')) === 'row' ? 'xPercent' : 'yPercent'
  const order = Object.entries(positions).sort(([, left], [, right]) => left[axis] - right[axis])
  if (order.length < 3) return positions
  const start = order[0][1][axis]
  const gap = (order[order.length - 1][1][axis] - start) / (order.length - 1)
  return Object.fromEntries(order.map(([id, position], index) => [id, { ...position, [axis]: round(start + gap * index) }]))
}

type SectionBox = Pick<CellarSection, 'xPercent' | 'yPercent' | 'widthPercent' | 'heightPercent'>

/** Moves a section, keeping all of it on the map. */
export const moveSection = (section: SectionBox, dx: number, dy: number) => ({
  xPercent: round(clamp(section.xPercent + dx, 0, 100 - section.widthPercent)),
  yPercent: round(clamp(section.yPercent + dy, 0, 100 - section.heightPercent)),
})

/** Resizes a section from its bottom right corner: at least 5% each way, and within the map. */
export const resizeSection = (section: SectionBox, dx: number, dy: number) => ({
  widthPercent: round(clamp(section.widthPercent + dx, 5, 100 - section.xPercent)),
  heightPercent: round(clamp(section.heightPercent + dy, 5, 100 - section.yPercent)),
})

/** Where a dragged tank or section lined up, in percent of the room: a line down at x, a line across at y. */
export interface SnapGuides {
  x?: number
  y?: number
}

/** How far a snap may pull, in percent of the room's width (x) and length (y). */
export type SnapReach = { x: number; y: number }

/** The smallest move, within reach, that lands one of `values` on one of `targets`, and where. */
function nearestSnap(values: number[], targets: number[], reach: number, allowed: (shift: number) => boolean = () => true) {
  let best: { shift: number; at: number } | undefined
  for (const value of values) {
    for (const at of targets) {
      const shift = at - value
      if (Math.abs(shift) <= reach && allowed(shift) && (!best || Math.abs(shift) < Math.abs(best.shift))) best = { shift, at }
    }
  }
  return best
}

/** Snaps a dragged tank's centre into line with other tanks: to the nearest column and row within reach. */
export function snapTank(point: { x: number; y: number }, others: CellarLayoutPosition[], reach: SnapReach) {
  const x = nearestSnap([point.x], others.map((other) => other.xPercent), reach.x)
  const y = nearestSnap([point.y], others.map((other) => other.yPercent), reach.y)
  const guides: SnapGuides = { x: x?.at, y: y?.at }
  return { x: point.x + (x?.shift ?? 0), y: point.y + (y?.shift ?? 0), guides }
}

/** A tank as drawn on screen, in pixels: a barrel's round top, or any other tank's box. */
export type DrawnShape =
  | { kind: 'circle'; x: number; y: number; r: number }
  | { kind: 'box'; left: number; top: number; right: number; bottom: number }

/** Whether a point falls on a drawn tank. */
export function shapeContains(shape: DrawnShape, x: number, y: number) {
  if (shape.kind === 'circle') return Math.hypot(x - shape.x, y - shape.y) <= shape.r
  return x >= shape.left && x <= shape.right && y >= shape.top && y <= shape.bottom
}

/** How far into a box a circle reaches past its rim: positive when they overlap. */
const circleIntoBox = (circle: Extract<DrawnShape, { kind: 'circle' }>, box: Extract<DrawnShape, { kind: 'box' }>) =>
  circle.r - Math.hypot(circle.x - Math.min(Math.max(circle.x, box.left), box.right), circle.y - Math.min(Math.max(circle.y, box.top), box.bottom))

/**
 * Whether two drawn tanks overlap by more than `margin` pixels, so that one
 * hides part of the other and a click there could mean either. Tanks that only
 * touch don't count.
 */
export function shapesOverlap(a: DrawnShape, b: DrawnShape, margin = 1) {
  if (a.kind === 'circle' && b.kind === 'circle') return a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y) > margin
  if (a.kind === 'circle' && b.kind === 'box') return circleIntoBox(a, b) > margin
  if (a.kind === 'box' && b.kind === 'circle') return circleIntoBox(b, a) > margin
  if (a.kind !== 'box' || b.kind !== 'box') return false
  return Math.min(a.right, b.right) - Math.max(a.left, b.left) > margin && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > margin
}

/**
 * Snaps a section to other sections' edges and to the room's walls, staying
 * inside the room. Moving lines up either of its edges; resizing, the right
 * and bottom edges it drags, keeping it at least 5% each way.
 */
export function snapSection(box: SectionBox, others: SectionBox[], reach: SnapReach, part: 'move' | 'resize') {
  const xs = [0, 100, ...others.flatMap((other) => [other.xPercent, other.xPercent + other.widthPercent])]
  const ys = [0, 100, ...others.flatMap((other) => [other.yPercent, other.yPercent + other.heightPercent])]
  const right = box.xPercent + box.widthPercent
  const bottom = box.yPercent + box.heightPercent
  const fits = (start: number, length: number) => start >= -0.001 && start + length <= 100.001 && length >= 4.999
  if (part === 'move') {
    const x = nearestSnap([box.xPercent, right], xs, reach.x, (shift) => fits(box.xPercent + shift, box.widthPercent))
    const y = nearestSnap([box.yPercent, bottom], ys, reach.y, (shift) => fits(box.yPercent + shift, box.heightPercent))
    return {
      change: { xPercent: round(box.xPercent + (x?.shift ?? 0)), yPercent: round(box.yPercent + (y?.shift ?? 0)) },
      guides: { x: x?.at, y: y?.at } as SnapGuides,
    }
  }
  const x = nearestSnap([right], xs, reach.x, (shift) => fits(box.xPercent, box.widthPercent + shift))
  const y = nearestSnap([bottom], ys, reach.y, (shift) => fits(box.yPercent, box.heightPercent + shift))
  return {
    change: { widthPercent: round(box.widthPercent + (x?.shift ?? 0)), heightPercent: round(box.heightPercent + (y?.shift ?? 0)) },
    guides: { x: x?.at, y: y?.at } as SnapGuides,
  }
}

/** A section's edges, as bounds to place tanks within. */
export const sectionBounds = (section: SectionBox): Bounds => ({
  left: section.xPercent,
  right: section.xPercent + section.widthPercent,
  top: section.yPercent,
  bottom: section.yPercent + section.heightPercent,
})

const contains = (bounds: Bounds, { xPercent, yPercent }: CellarLayoutPosition) =>
  xPercent >= bounds.left && xPercent <= bounds.right && yPercent >= bounds.top && yPercent <= bounds.bottom

/** The drawn section a tank at this position stands in: the topmost one around it in that cellar. */
export function sectionAt<S extends CellarSection>(sections: S[], cellarId: string, position: CellarLayoutPosition) {
  let found: S | undefined
  for (const section of sections) {
    if (section.cellarId !== cellarId || !contains(sectionBounds(section), position)) continue
    if (!found || section.layer > found.layer) found = section
  }
  return found
}

/**
 * Moves a section with what stands in it (Emma 2026-12-28): the sections drawn wholly inside it, and the
 * tanks in it or in them, all by the same distance. They stop together where the section meets a wall or one
 * of its tanks meets the bounds tanks stay within.
 */
export function carrySection<S extends CellarSection>(section: S, sections: S[], positions: Positions, dx: number, dy: number, bounds: Bounds) {
  const outer = sectionBounds(section)
  const nested = sections.filter((other) => {
    const inner = sectionBounds(other)
    return (
      other.id !== section.id &&
      other.cellarId === section.cellarId &&
      inner.left >= outer.left &&
      inner.right <= outer.right &&
      inner.top >= outer.top &&
      inner.bottom <= outer.bottom
    )
  })
  const carried = new Set([section, ...nested].map((item) => item.id))
  const tanks = Object.entries(positions).filter(([, position]) => carried.has(sectionAt(sections, section.cellarId, position)?.id ?? ''))
  // A tank already past the bounds never pushes the rest the other way.
  const limit = (wanted: number, low: number, high: number) => clamp(wanted, Math.min(0, low), Math.max(0, high))
  const xs = tanks.map(([, position]) => position.xPercent)
  const ys = tanks.map(([, position]) => position.yPercent)
  const x = limit(dx, Math.max(-outer.left, bounds.left - Math.min(...xs)), Math.min(100 - outer.right, bounds.right - Math.max(...xs)))
  const y = limit(dy, Math.max(-outer.top, bounds.top - Math.min(...ys)), Math.min(100 - outer.bottom, bounds.bottom - Math.max(...ys)))
  return {
    sections: [section, ...nested].map((item) => ({ ...item, xPercent: round(item.xPercent + x), yPercent: round(item.yPercent + y) })),
    positions: Object.fromEntries(
      tanks.map(([id, position]) => [id, { ...position, xPercent: round(position.xPercent + x), yPercent: round(position.yPercent + y) }]),
    ) as Positions,
    shift: { x, y },
  }
}

/**
 * Where copies of several tanks go (Emma 2026-12-28), by copy: set out as the originals are, all moved
 * the same way beside them. The first way where all fit, each in its original's section, is taken; failing
 * that, the first where all fit at all.
 */
export function copiesPlaces<S extends CellarSection>(originals: Positions, sections: S[], cellarId: string, bounds: Bounds): Positions {
  const ways = [[8, 0], [-8, 0], [0, 8], [0, -8], [8, 8], [-8, -8], [8, -8], [-8, 8]]
  const moved = ways.map(([dx, dy]) => map(originals, (position) => ({ ...position, xPercent: round(position.xPercent + dx), yPercent: round(position.yPercent + dy) })))
  const fits = (places: Positions) => Object.values(places).every((place) => contains(bounds, place))
  const sectionOf = (position: CellarLayoutPosition) => sectionAt(sections, cellarId, position)?.id
  const keepsSections = (places: Positions) => Object.entries(places).every(([id, place]) => sectionOf(place) === sectionOf(originals[id]))
  return moved.find((places) => fits(places) && keepsSections(places)) ?? moved.find(fits) ?? originals
}

/** A cellar's drawn sections in drawing order, and the one a new tank goes in: the chosen one, or else the first. */
export function sectionChoice(sections: CellarSection[], cellarId: string, chosen: string) {
  const options = sections.filter((section) => section.cellarId === cellarId).sort((left, right) => left.layer - right.layer)
  const sectionId = options.some((section) => section.id === chosen) ? chosen : options[0]?.id
  return { options, sectionId }
}

/** Each tank's section, by tank id: the drawn section it stands in on the cellar map. */
export function tankSections({
  cellarLayout,
  cellarSections,
  vessels,
}: {
  cellarLayout: Positions
  cellarSections: CellarSection[]
  vessels: Vessel[]
}) {
  const found = new Map<string, CellarSection>()
  for (const vessel of vessels) {
    const section = sectionAt(cellarSections, vessel.cellarId, mapPosition(cellarLayout, vessel.id))
    if (section) found.set(vessel.id, section)
  }
  return found
}

/**
 * Lays tanks out in rows within bounds, by default the map's: in name order,
 * up to six to a row, fewer where the space is narrow; barrels, being small,
 * sit closer and up to twenty to a row. Each stands in the middle of an equal
 * share of the space, and a single row spreads across it.
 */
export function arrangeInRows(vessels: Vessel[], positions: Positions, bounds: Bounds = mapBounds): Positions {
  const across = bounds.right - bounds.left
  const down = bounds.bottom - bounds.top
  const barrels = vessels.length > 0 && vessels.every((vessel) => vessel.tankType === 'barrel')
  const perRow = Math.max(1, barrels ? Math.min(20, Math.floor(across / 3.5)) : Math.min(6, Math.floor(across / 10)))
  const tanks = [...vessels].sort((first, second) => first.name.localeCompare(second.name, undefined, { numeric: true }))
  const rows: Vessel[][] = []
  for (let index = 0; index < tanks.length; index += perRow) rows.push(tanks.slice(index, index + perRow))
  const columns = rows.length === 1 ? tanks.length : perRow
  return Object.fromEntries(
    rows.flatMap((row, rowIndex) =>
      row.map((vessel, column) => [
        vessel.id,
        {
          ...positions[vessel.id],
          xPercent: round(bounds.left + (across * (column + 0.5)) / columns),
          yPercent: round(bounds.top + (down * (rowIndex + 0.5)) / rows.length),
        },
      ]),
    ),
  )
}

/** Map pixels per meter at 100% zoom, so a tank card spans about three meters. */
export const pixelsPerMeter = 40
export const metersPerFoot = 0.3048
/** The shortest and longest side a room can have, in each unit. */
export const roomLimits: Record<LengthUnit, { min: number; max: number }> = {
  m: { min: 5, max: 300 },
  ft: { min: 16, max: 1000 },
}

export const toMeters = (value: number, unit: LengthUnit) =>
  Math.round((unit === 'ft' ? value * metersPerFoot : value) * 1000) / 1000

export const fromMeters = (meters: number, unit: LengthUnit) => (unit === 'ft' ? meters / metersPerFoot : meters)

/** A length in meters, shown in the unit to a tenth. */
export const lengthIn = (meters: number, unit: LengthUnit) => Math.round(fromMeters(meters, unit) * 10) / 10

/** True when a side given in the unit is within the limits; a hundredth either way allows for rounding. */
export const sideInRange = (value: number, unit: LengthUnit) =>
  Number.isFinite(value) && value >= roomLimits[unit].min - 0.01 && value <= roomLimits[unit].max + 0.01

export interface RoomSize {
  widthM: number
  lengthM: number
}

/** A cellar's room size, once both sides are set. */
export const roomSize = (cellar?: Pick<Cellar, 'widthM' | 'lengthM'>): RoomSize | undefined =>
  cellar?.widthM && cellar.lengthM ? { widthM: cellar.widthM, lengthM: cellar.lengthM } : undefined

type Section = SectionBox & { id: string }

/**
 * Gives a room a new size from its far corner, so tanks and sections stay
 * where they stand. A room without a size keeps its drawing, which the size
 * then measures. `outside` lists what the new walls would leave outside.
 */
export function resizeRoom<S extends Section>(from: RoomSize | undefined, to: RoomSize, positions: Positions, sections: S[]) {
  const across = from ? from.widthM / to.widthM : 1
  const down = from ? from.lengthM / to.lengthM : 1
  const moved = map(positions, (position) => ({
    ...position,
    xPercent: round(position.xPercent * across),
    yPercent: round(position.yPercent * down),
  }))
  // A hundredth of a percent over allows for rounding.
  const outside = [
    ...Object.keys(moved).filter((id) => moved[id].xPercent > 100 || moved[id].yPercent > 100),
    ...sections
      .filter(
        (section) =>
          (section.xPercent + section.widthPercent) * across > 100.01 ||
          (section.yPercent + section.heightPercent) * down > 100.01,
      )
      .map((section) => section.id),
  ]
  const placed = sections.map((section) => {
    const xPercent = round(section.xPercent * across)
    const yPercent = round(section.yPercent * down)
    return {
      ...section,
      xPercent,
      yPercent,
      widthPercent: Math.min(round(section.widthPercent * across), round(100 - xPercent)),
      heightPercent: Math.min(round(section.heightPercent * down), round(100 - yPercent)),
    }
  })
  return { positions: moved, sections: placed, outside }
}

const clockwise: Record<MapSide, MapSide> = { top: 'right', right: 'bottom', bottom: 'left', left: 'top' }

/** A tank's picture on the map, in meters from the point it stands on, as drawn at the time. */
export interface Footprint {
  left: number
  top: number
  right: number
  bottom: number
}

/** How far apart a turn sets pictures it drew over each other, in meters: about 4 pixels at 100%. */
const turnGap = 0.1
/** Pictures sharing less than this, in meters, only touch. */
const touching = 0.02

type Spot = { x: number; y: number }

/** How far two pictures share each way, in meters: both more than touching when one is drawn over the other. */
const sharedBy = (a: Spot, first: Footprint, b: Spot, second: Footprint): Spot => ({
  x: Math.min(a.x + first.right, b.x + second.right) - Math.max(a.x + first.left, b.x + second.left),
  y: Math.min(a.y + first.bottom, b.y + second.bottom) - Math.max(a.y + first.top, b.y + second.top),
})
const drawnOver = (shared: Spot) => shared.x > touching && shared.y > touching
const inMeters = (room: RoomSize, position: CellarLayoutPosition): Spot => ({
  x: (position.xPercent / 100) * room.widthM,
  y: (position.yPercent / 100) * room.lengthM,
})

const near = (a: Pick<CellarLayoutPosition, 'xPercent' | 'yPercent'>, b: Pick<CellarLayoutPosition, 'xPercent' | 'yPercent'>) =>
  Math.abs(a.xPercent - b.xPercent) < 0.005 && Math.abs(a.yPercent - b.yPercent) < 0.005

/** A room's tanks as drawn: where they stand, and their pictures. */
type Drawn = { room: RoomSize; positions: Positions; footprints: Record<string, Footprint> }

/**
 * Sets apart tanks a quarter turn drew over each other (Emma 2026-12-28). Pictures stay upright as the room
 * turns, and most are taller than wide, so a row turned into a column can overlap; a turned room may also be
 * drawn small, as tiles, which stand differently around their points, so each side is measured as drawn.
 * Each pair drawn over each other after the turn but not before is pushed apart the shorter way, half each,
 * until clear; each tank stays inside the section it stands in, or the room, and tanks not drawn stay. Returns
 * the tanks moved, each remembering where the turn put it, so the next turn can start from there.
 */
export function setApart<S extends CellarSection>(before: Drawn, after: Drawn & { room: { north: MapSide }; sections: S[] }): Positions {
  const ids = Object.keys(after.positions)
    .filter((id) => after.footprints[id] && before.positions[id])
    .sort()
  const prints = ids.map((id) => after.footprints[id])
  const printsBefore = ids.map((id) => before.footprints[id] ?? after.footprints[id])
  const was = ids.map((id) => inMeters(before.room, before.positions[id]))
  const at = ids.map((id) => inMeters(after.room, after.positions[id]))
  const { widthM, lengthM } = after.room
  const areas: Array<Record<'x' | 'y', [number, number]>> = ids.map((id) => {
    const home = after.sections
      .filter((section) => contains(sectionBounds(section), after.positions[id]))
      .reduce<S | undefined>((top, section) => (!top || section.layer > top.layer ? section : top), undefined)
    const box = home ? sectionBounds(home) : roomBounds
    return { x: [(box.left / 100) * widthM, (box.right / 100) * widthM], y: [(box.top / 100) * lengthM, (box.bottom / 100) * lengthM] }
  })
  // Tanks drawn over each other before the turn were left that way, so they stay so.
  const pairs: Array<[number, number]> = []
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      if (!drawnOver(sharedBy(was[i], printsBefore[i], was[j], printsBefore[j]))) pairs.push([i, j])
    }
  }
  /** Moves a tank along one axis within its area, and says how far it went. */
  const shift = (index: number, axis: 'x' | 'y', by: number) => {
    const from = at[index][axis]
    const [low, high] = areas[index][axis]
    at[index][axis] = clamp(from + by, low, high)
    return at[index][axis] - from
  }
  for (let pass = 0; pass < 100; pass += 1) {
    let moved = false
    for (const [i, j] of pairs) {
      const shared = sharedBy(at[i], prints[i], at[j], prints[j])
      if (!drawnOver(shared)) continue
      const axis = shared.x <= shared.y ? 'x' : 'y'
      const need = shared[axis] + turnGap
      // The one nearer the axis's start goes back and the other on; where one meets an edge, the other goes the rest.
      const [back, on] = at[i][axis] <= at[j][axis] ? [i, j] : [j, i]
      const went = shift(back, axis, -need / 2)
      const rest = need + went
      const gone = shift(on, axis, rest)
      const extra = gone < rest ? shift(back, axis, gone - rest) : 0
      if (went !== 0 || gone !== 0 || extra !== 0) moved = true
    }
    if (!moved) break
  }
  return Object.fromEntries(
    ids.flatMap((id, index) => {
      const exact = after.positions[id]
      const to = { xPercent: round((at[index].x / widthM) * 100), yPercent: round((at[index].y / lengthM) * 100) }
      if (near(to, exact)) return []
      const spread = { north: after.room.north, from: { xPercent: exact.xPercent, yPercent: exact.yPercent }, to }
      return [[id, { ...exact, ...to, spread }]]
    }),
  )
}

/**
 * Turns a room a quarter turn clockwise with its tanks and sections. A tank the last turn set apart, and not
 * moved since, starts from where that turn put it, so turning back leaves no extra space between tanks
 * (Emma 2026-12-28). `start` is where each tank stood for the turn, for setApart.
 */
export function turnLayout<S extends Section>(room: RoomSize & { north?: MapSide }, positions: Positions, sections: S[]) {
  const north = room.north ?? 'top'
  const start = map(positions, ({ spread, ...position }) =>
    spread && spread.north === north && near(spread.to, position) ? { ...position, ...spread.from } : position,
  )
  return { ...rotateRoom(room, start, sections), start }
}

/** Turns a room a quarter turn clockwise, taking its tanks, sections, and north side with it. */
export function rotateRoom<S extends Section>(room: RoomSize & { north?: MapSide }, positions: Positions, sections: S[]) {
  return {
    room: { widthM: room.lengthM, lengthM: room.widthM, north: clockwise[room.north ?? 'top'] },
    positions: map(positions, (position) => ({ ...position, xPercent: round(100 - position.yPercent), yPercent: position.xPercent })),
    sections: sections.map((section) => ({
      ...section,
      xPercent: round(100 - section.yPercent - section.heightPercent),
      yPercent: section.xPercent,
      widthPercent: section.heightPercent,
      heightPercent: section.widthPercent,
    })),
  }
}
