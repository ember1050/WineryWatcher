import type { CellarLayoutPosition, CellarSection, Vessel } from './types'

type Positions = Record<string, CellarLayoutPosition>

/** Tanks keep clear of the map's edges, in percent of its width and height. */
export const mapBounds = { left: 5, right: 95, top: 9, bottom: 91 }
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
export function moveTanks(positions: Positions, dx: number, dy: number): Positions {
  const all = Object.values(positions)
  const x = clamp(dx, mapBounds.left - Math.min(...all.map((item) => item.xPercent)), mapBounds.right - Math.max(...all.map((item) => item.xPercent)))
  const y = clamp(dy, mapBounds.top - Math.min(...all.map((item) => item.yPercent)), mapBounds.bottom - Math.max(...all.map((item) => item.yPercent)))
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
