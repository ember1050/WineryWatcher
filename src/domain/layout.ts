import type { Cellar, CellarLayoutPosition, CellarSection, LengthUnit, MapSide, Vessel } from './types'

type Positions = Record<string, CellarLayoutPosition>
type Bounds = { left: number; right: number; top: number; bottom: number }

/** Tanks keep clear of the map's edges, in percent of its width and height. */
export const mapBounds: Bounds = { left: 5, right: 95, top: 9, bottom: 91 }
/** In a room of known size, tanks may stand anywhere inside its walls. */
export const roomBounds: Bounds = { left: 0, right: 100, top: 0, bottom: 100 }
export const tankSizes = { smallest: 0.6, largest: 1.8, step: 0.1 }
export const zoomSteps = [0.5, 0.75, 1, 1.25, 1.5, 2]

/** The largest zoom step that still fits a section's width on screen, and at least 100%. */
export const fitZoom = (widthPercent: number) =>
  Math.max(1, ...zoomSteps.filter((step) => step * widthPercent <= 100))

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

/** Lays a cellar's tanks out in rows, six to a row, with each map section starting a new row. */
export function arrangeInRows(vessels: Vessel[], positions: Positions): Positions {
  const perRow = 6
  const rows: Vessel[][] = []
  for (const section of new Set(vessels.map((vessel) => vessel.section))) {
    const tanks = vessels
      .filter((vessel) => vessel.section === section)
      .sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
    for (let index = 0; index < tanks.length; index += perRow) rows.push(tanks.slice(index, index + perRow))
  }
  return Object.fromEntries(
    rows.flatMap((row, rowIndex) =>
      row.map((vessel, column) => [
        vessel.id,
        {
          ...positions[vessel.id],
          xPercent: row.length === 1 ? 50 : 10 + (80 * column) / (perRow - 1),
          yPercent: rows.length === 1 ? 50 : 14 + (72 * rowIndex) / (rows.length - 1),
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
