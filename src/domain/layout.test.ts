import { describe, expect, it } from 'vitest'
import { initialCellarSections, initialVessels } from '../storage/sampleData'
import {
  arrangeInRows,
  carrySection,
  copiesPlaces,
  fitZoom,
  lengthIn,
  lineUp,
  mapBounds,
  matchSize,
  maxZoom,
  moveSection,
  moveTanks,
  nextStep,
  resizeRoom,
  resizeSection,
  resizeTanks,
  roomBounds,
  rotateRoom,
  sectionAt,
  sectionBounds,
  setApart,
  shapeContains,
  shapesOverlap,
  sideInRange,
  snapSection,
  snapTank,
  spaceEvenly,
  stepWithin,
  toMeters,
  turnLayout,
  zoomStepsFor,
} from './layout'
import type { Footprint } from './layout'
import type { CellarLayoutPosition, CellarSection, MapSide } from './types'

describe('layout tools', () => {
  it('moves tanks together and stops the group at the edge', () => {
    const moved = moveTanks({ a: { xPercent: 10, yPercent: 50 }, b: { xPercent: 20, yPercent: 60 } }, -20, 5)
    expect(moved).toEqual({ a: { xPercent: 5, yPercent: 55 }, b: { xPercent: 15, yPercent: 65 } })
  })

  it('resizes tanks within the smallest and largest sizes', () => {
    const resized = resizeTanks({ a: { xPercent: 50, yPercent: 50, scale: 1.75 }, b: { xPercent: 50, yPercent: 50 } }, 0.1)
    expect([resized.a.scale, resized.b.scale]).toEqual([1.8, 1.1])
    expect(resizeTanks({ a: { xPercent: 50, yPercent: 50, scale: 0.65 } }, -0.1).a.scale).toBe(0.6)
  })

  it('lines tanks up and matches sizes to the first one chosen', () => {
    const positions = { a: { xPercent: 20, yPercent: 30, scale: 1.4 }, b: { xPercent: 60, yPercent: 70 } }
    expect(lineUp(positions, 'a', 'row').b).toEqual({ xPercent: 60, yPercent: 30 })
    expect(lineUp(positions, 'a', 'column').b).toEqual({ xPercent: 20, yPercent: 70 })
    expect(matchSize(positions, 'a').b.scale).toBe(1.4)
  })

  it('spaces tanks evenly between the outermost ones', () => {
    const spaced = spaceEvenly({ a: { xPercent: 10, yPercent: 50 }, b: { xPercent: 13, yPercent: 50 }, c: { xPercent: 50, yPercent: 50 } }, 'row')
    expect([spaced.a.xPercent, spaced.b.xPercent, spaced.c.xPercent]).toEqual([10, 30, 50])
    const down = spaceEvenly({ a: { xPercent: 50, yPercent: 10 }, b: { xPercent: 51, yPercent: 15 }, c: { xPercent: 50, yPercent: 70 } })
    expect(down.b.yPercent).toBe(40)
  })

  it('keeps sections on the map as they move and resize', () => {
    const section = { xPercent: 60, yPercent: 10, widthPercent: 30, heightPercent: 20 }
    expect(moveSection(section, 20, -15)).toEqual({ xPercent: 70, yPercent: 0 })
    expect(resizeSection(section, 30, -40)).toEqual({ widthPercent: 40, heightPercent: 5 })
  })

  it('fits a map whole by its tighter side, without blowing a small room up past twice its size', () => {
    // A 50 × 50 m room (2,000 pixels and its margins) in a wide, short space is held by its height.
    expect(fitZoom({ width: 1160, height: 740 }, { width: 2114, height: 2114 })).toBeCloseTo(0.35, 2)
    expect(fitZoom({ width: 1160, height: 740 }, { width: 1154, height: 594 })).toBeCloseTo(1.005, 3)
    expect(fitZoom({ width: 1160, height: 740 }, { width: 314, height: 314 })).toBe(maxZoom)
  })

  it('zooms in from the whole room until tanks are twice their size, and always to 200%', () => {
    expect(zoomStepsFor(0.35)).toEqual([1, 1.5, 2, 3, 4])
    expect(zoomStepsFor(1)).toEqual([1, 1.5, 2])
    expect(zoomStepsFor(2)).toEqual([1, 1.5, 2])
  })

  it('zooms to the largest step that still fits, from wherever the zoom is', () => {
    const steps = zoomStepsFor(0.35)
    expect([stepWithin(steps, 3.6), stepWithin(steps, 1.2), stepWithin(steps, 0.8)]).toEqual([3, 1, 1])
    expect([nextStep(steps, 1.2, 1), nextStep(steps, 1.2, -1), nextStep(steps, 1, -1), nextStep(steps, 4, 1)]).toEqual([1.5, 1, undefined, undefined])
  })

  it('arranges tanks in rows of six across the map, and fewer in a narrow section', () => {
    const vessels = initialVessels.filter((vessel) => vessel.cellarId === 'cellar-north')
    const positions = arrangeInRows(vessels, {})
    expect(new Set(Object.values(positions).map((position) => position.yPercent)).size).toBe(2)
    expect(Object.keys(positions)).toHaveLength(vessels.length)
    const bay = initialCellarSections.find((section) => section.id === 'section-small-lots')!
    const inBay = arrangeInRows(vessels.slice(0, 4), {}, sectionBounds(bay))
    expect(new Set(Object.values(inBay).map((position) => position.xPercent)).size).toBe(2)
  })

  it('sits barrels closer, up to twenty to a row', () => {
    const barrels = Array.from({ length: 27 }, (_, index) => ({ ...initialVessels[0], id: `b${index}`, name: `B1 ${index + 1}`, tankType: 'barrel' as const }))
    const rows = arrangeInRows(barrels, {}, { left: 20, right: 80, top: 30, bottom: 60 })
    const counts = Object.values(rows).reduce<Record<number, number>>((tally, { yPercent }) => ({ ...tally, [yPercent]: (tally[yPercent] ?? 0) + 1 }), {})
    expect(Object.values(counts)).toEqual([17, 10])
  })

  it("finds the drawn section a tank stands in, the topmost where they overlap, and only in the tank's cellar", () => {
    const low = { id: 'low', cellarId: 'c', name: 'Low', xPercent: 0, yPercent: 0, widthPercent: 50, heightPercent: 50, layer: 1 }
    const high = { ...low, id: 'high', xPercent: 20, yPercent: 20, layer: 2 }
    expect(sectionAt([high, low], 'c', { xPercent: 30, yPercent: 30 })?.id).toBe('high')
    expect(sectionAt([high, low], 'c', { xPercent: 10, yPercent: 10 })?.id).toBe('low')
    expect(sectionAt([high, low], 'other', { xPercent: 10, yPercent: 10 })).toBeUndefined()
    expect(sectionAt([high, low], 'c', { xPercent: 80, yPercent: 80 })).toBeUndefined()
  })

  it('moves a section with the sections drawn inside it and the tanks standing in them', () => {
    const hall = { id: 'hall', cellarId: 'c', name: 'Hall', xPercent: 10, yPercent: 10, widthPercent: 40, heightPercent: 40, layer: 1 }
    const nook = { ...hall, id: 'nook', xPercent: 30, yPercent: 30, widthPercent: 10, heightPercent: 10, layer: 2 }
    // Partly over the hall and drawn on top, so the tank there stands in it, not in the hall.
    const across = { ...hall, id: 'across', xPercent: 45, yPercent: 20, widthPercent: 20, heightPercent: 10, layer: 3 }
    const elsewhere = { ...nook, id: 'elsewhere', cellarId: 'other' }
    const positions = {
      inHall: { xPercent: 20, yPercent: 20 },
      inNook: { xPercent: 35, yPercent: 35, scale: 1.2 },
      inAcross: { xPercent: 47, yPercent: 25 },
      outside: { xPercent: 70, yPercent: 70 },
    }
    const moved = carrySection(hall, [hall, nook, across, elsewhere], positions, 5, -3, roomBounds)
    expect(moved.sections.map((section) => [section.id, section.xPercent, section.yPercent])).toEqual([['hall', 15, 7], ['nook', 35, 27]])
    expect(moved.positions).toEqual({ inHall: { xPercent: 25, yPercent: 17 }, inNook: { xPercent: 40, yPercent: 32, scale: 1.2 } })
  })

  it('stops a section and what it carries where the section meets a wall or a tank the bounds', () => {
    const hall = { id: 'hall', cellarId: 'c', name: 'Hall', xPercent: 10, yPercent: 20, widthPercent: 40, heightPercent: 40, layer: 1 }
    const tank = { a: { xPercent: 12, yPercent: 50 } }
    expect(carrySection(hall, [hall], tank, -30, 0, roomBounds).shift).toEqual({ x: -10, y: 0 })
    expect(carrySection(hall, [hall], tank, -30, 0, mapBounds).shift).toEqual({ x: -7, y: 0 })
    expect(carrySection(hall, [hall], tank, 0, 90, roomBounds).positions.a).toEqual({ xPercent: 12, yPercent: 90 })
    const byWall = { ...hall, xPercent: 0 }
    const pastMargin = { a: { xPercent: 2, yPercent: 50 } }
    expect([carrySection(byWall, [byWall], pastMargin, 0, 0, mapBounds).shift.x, carrySection(byWall, [byWall], pastMargin, 4, 0, mapBounds).shift.x]).toEqual([0, 4])
  })

  it('sets copies of several tanks out as the originals are, beside them and in their sections where they fit', () => {
    const bay = { id: 'bay', cellarId: 'c', name: 'Bay', xPercent: 10, yPercent: 10, widthPercent: 40, heightPercent: 40, layer: 1 }
    const pair = { a: { xPercent: 20, yPercent: 20 }, b: { xPercent: 30, yPercent: 25, scale: 1.2 } }
    expect(copiesPlaces(pair, [bay], 'c', roomBounds)).toEqual({ a: { xPercent: 28, yPercent: 20 }, b: { xPercent: 38, yPercent: 25, scale: 1.2 } })
    // Moved right, b would leave the bay, so they go left instead.
    const nearEdge = { a: { xPercent: 35, yPercent: 20 }, b: { xPercent: 45, yPercent: 25 } }
    expect(copiesPlaces(nearEdge, [bay], 'c', roomBounds)).toEqual({ a: { xPercent: 27, yPercent: 20 }, b: { xPercent: 37, yPercent: 25 } })
    // Where no way keeps them in their sections, the first way they all fit in the room.
    expect(copiesPlaces({ a: { xPercent: 12, yPercent: 12 }, b: { xPercent: 48, yPercent: 48 } }, [bay], 'c', roomBounds)).toEqual({ a: { xPercent: 20, yPercent: 12 }, b: { xPercent: 56, yPercent: 48 } })
  })

  it('lets tanks reach the walls of a room of known size', () => {
    expect(moveTanks({ a: { xPercent: 3, yPercent: 98 } }, -10, 10, roomBounds).a).toEqual({ xPercent: 0, yPercent: 100 })
  })
})

describe('snapping', () => {
  const reach = { x: 1, y: 1 }
  const others: CellarLayoutPosition[] = [
    { xPercent: 20, yPercent: 30 },
    { xPercent: 40, yPercent: 31.5 },
  ]

  it('lines a dragged tank up with the nearest column and row within reach', () => {
    expect(snapTank({ x: 20.6, y: 31.2 }, others, reach)).toEqual({ x: 20, y: 31.5, guides: { x: 20, y: 31.5 } })
  })

  it('leaves a tank where it is when nothing is within reach', () => {
    expect(snapTank({ x: 30, y: 50 }, others, reach)).toEqual({ x: 30, y: 50, guides: { x: undefined, y: undefined } })
  })

  const box = { xPercent: 40.5, yPercent: 10, widthPercent: 20, heightPercent: 20 }
  const neighbour = { xPercent: 10, yPercent: 30.8, widthPercent: 30, heightPercent: 20 }

  it('moves a section so either edge meets a nearby section’s edge', () => {
    expect(snapSection(box, [neighbour], reach, 'move')).toEqual({ change: { xPercent: 40, yPercent: 10.8 }, guides: { x: 40, y: 30.8 } })
  })

  it('lines a section up with the room’s walls, but never past them', () => {
    expect(snapSection({ ...box, xPercent: 79.4 }, [], reach, 'move').change.xPercent).toBe(80)
    // Its left edge would meet the other's right edge, but its right edge would leave the room.
    const tight = snapSection({ ...box, xPercent: 79.6 }, [{ ...neighbour, xPercent: 50, widthPercent: 30.2 }], reach, 'move')
    expect(tight.change.xPercent).toBe(80)
  })

  it('resizes a section to a nearby edge, keeping it at least 5% each way', () => {
    expect(snapSection(box, [{ ...neighbour, xPercent: 61 }], reach, 'resize')).toEqual({
      change: { widthPercent: 20.5, heightPercent: 20.8 },
      guides: { x: 61, y: 30.8 },
    })
    const small = { xPercent: 10, yPercent: 10, widthPercent: 5.3, heightPercent: 5 }
    expect(snapSection(small, [{ ...neighbour, xPercent: 14.8 }], reach, 'resize').change.widthPercent).toBe(5.3)
  })
})

describe('tanks drawn over each other', () => {
  const barrel = (x: number, y: number, r = 15) => ({ kind: 'circle' as const, x, y, r })
  const box = (left: number, top: number, right: number, bottom: number) => ({ kind: 'box' as const, left, top, right, bottom })

  it('counts barrels as overlapping only when their round tops do, not when they touch', () => {
    expect(shapesOverlap(barrel(0, 0), barrel(30, 0))).toBe(false)
    expect(shapesOverlap(barrel(0, 0), barrel(25, 0))).toBe(true)
    // A small barrel drawn inside a big one, as a tester's 225 L barrel sat inside a 500 L one.
    expect(shapesOverlap(barrel(0, 0, 27), barrel(-2, 3, 15))).toBe(true)
  })

  it('goes by the round top, not its box, beside a tank', () => {
    const tank = box(0, 0, 40, 40)
    // The barrel's box reaches 2 px into the tank's corner, but its round top doesn't.
    expect(shapesOverlap(barrel(48, 48, 10), tank)).toBe(false)
    expect(shapesOverlap(tank, barrel(45, 20, 10))).toBe(true)
    expect(shapeContains(barrel(48, 48, 10), 39, 39)).toBe(false)
    expect(shapeContains(barrel(48, 48, 10), 44, 44)).toBe(true)
  })

  it('counts boxes that share more than an edge', () => {
    expect(shapesOverlap(box(0, 0, 40, 40), box(40, 0, 80, 40))).toBe(false)
    expect(shapesOverlap(box(0, 0, 40, 40), box(30, 30, 70, 70))).toBe(true)
  })
})

describe('room shape', () => {
  const section = { id: 's', xPercent: 10, yPercent: 20, widthPercent: 50, heightPercent: 40 }

  it('grows a room from its far corner, leaving tanks and sections where they stand', () => {
    const grown = resizeRoom({ widthM: 20, lengthM: 10 }, { widthM: 40, lengthM: 20 }, { a: { xPercent: 50, yPercent: 50, scale: 1.2 } }, [section])
    expect(grown.positions.a).toEqual({ xPercent: 25, yPercent: 25, scale: 1.2 })
    expect(grown.sections[0]).toEqual({ id: 's', xPercent: 5, yPercent: 10, widthPercent: 25, heightPercent: 20 })
    expect(grown.outside).toEqual([])
  })

  it('names the tanks and sections a smaller room would leave outside', () => {
    const shrunk = resizeRoom(
      { widthM: 40, lengthM: 20 },
      { widthM: 20, lengthM: 10 },
      { inside: { xPercent: 30, yPercent: 40 }, out: { xPercent: 60, yPercent: 40 } },
      [section, { ...section, id: 'fits', yPercent: 10, widthPercent: 30, heightPercent: 30 }],
    )
    expect(shrunk.outside).toEqual(['out', 's'])
    expect(shrunk.positions.inside).toEqual({ xPercent: 60, yPercent: 80 })
  })

  it('measures a room drawn before it had a size without moving anything', () => {
    const measured = resizeRoom(undefined, { widthM: 26, lengthM: 12 }, { a: { xPercent: 14, yPercent: 21 } }, [section])
    expect(measured.positions.a).toEqual({ xPercent: 14, yPercent: 21 })
    expect(measured.sections).toEqual([section])
  })

  it('turns a room clockwise with its tanks, sections, and north, and back after four turns', () => {
    const room: { widthM: number; lengthM: number; north: MapSide } = { widthM: 30, lengthM: 12, north: 'top' }
    const turned = rotateRoom(room, { a: { xPercent: 10, yPercent: 20 } }, [section])
    expect(turned.room).toEqual({ widthM: 12, lengthM: 30, north: 'right' })
    expect(turned.positions.a).toEqual({ xPercent: 80, yPercent: 10 })
    expect(turned.sections[0]).toEqual({ id: 's', xPercent: 40, yPercent: 10, widthPercent: 40, heightPercent: 50 })
    const start = { room, positions: { a: { xPercent: 10, yPercent: 20 } } as Record<string, CellarLayoutPosition>, sections: [section] }
    const fourTurns = [1, 2, 3, 4].reduce((state) => rotateRoom(state.room, state.positions, state.sections), start)
    expect(fourTurns).toEqual(start)
  })

  // A standard tank's picture, 1.45 m wide and 2.15 m tall, around the point it stands on; it stays upright as the room turns.
  const picture = { left: -0.725, right: 0.725, top: -1.075, bottom: 1.075 }
  const pictures = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, picture]))
  const hall = { widthM: 30, lengthM: 10, north: 'top' as MapSide }
  // Three tanks 1.9 m apart across: clear of each other, but closer than a picture is tall.
  const row: Record<string, CellarLayoutPosition> = { a: { xPercent: 40, yPercent: 50 }, b: { xPercent: 46.33, yPercent: 50 }, c: { xPercent: 52.67, yPercent: 50 } }
  type Turned = { room: { widthM: number; lengthM: number; north: MapSide }; positions: Record<string, CellarLayoutPosition>; sections: CellarSection[] }
  /** A turn as the map makes it, with pictures drawn the same before and after. */
  const turnWith = (room: Turned['room'], positions: Turned['positions'], sections: CellarSection[], footprints: Record<string, Footprint>): Turned => {
    const turned = turnLayout(room, positions, sections)
    const apart = setApart({ room, positions: turned.start, footprints }, { ...turned, footprints })
    return { ...turned, positions: { ...turned.positions, ...apart } }
  }
  const down = (turned: Turned, id: string) => (turned.positions[id].yPercent / 100) * turned.room.lengthM

  it('sets apart tanks a turn draws over each other, the shorter way, by little more than clears them', () => {
    const turned = turnWith(hall, row, [], pictures(['a', 'b', 'c']))
    const [a, b, c] = ['a', 'b', 'c'].map((id) => down(turned, id))
    expect([b - a, c - b].every((gap) => gap > 2.15 && gap < 2.26)).toBe(true)
    expect(Object.values(turned.positions).map((position) => position.xPercent)).toEqual([50, 50, 50])
    const exact = rotateRoom(hall, row, []).positions
    expect(['a', 'b', 'c'].every((id) => Math.abs(down(turned, id) - (exact[id].yPercent / 100) * 30) < 0.5)).toBe(true)
    expect(turned.positions.a.spread).toEqual({ north: 'right', from: { xPercent: 50, yPercent: 40 }, to: { xPercent: 50, yPercent: turned.positions.a.yPercent } })
  })

  it('turning on puts tanks set apart back where they stood, with no extra space, and four turns as they were', () => {
    const footprints = pictures(['a', 'b', 'c'])
    const once = turnWith(hall, row, [], footprints)
    const twice = turnWith(once.room, once.positions, once.sections, footprints)
    expect(twice.positions).toEqual({ a: { xPercent: 60, yPercent: 50 }, b: { xPercent: 53.67, yPercent: 50 }, c: { xPercent: 47.33, yPercent: 50 } })
    const fourTimes = [3, 4].reduce((state) => turnWith(state.room, state.positions, state.sections, footprints), twice)
    expect(fourTimes.positions).toEqual(row)
    expect(fourTimes.room).toEqual(hall)
  })

  it('turns a tank moved since the last turn, or set apart another way round, from where it stands', () => {
    const footprints = pictures(['a', 'b', 'c'])
    const once = turnWith(hall, row, [], footprints)
    const across = (y: number) => Math.round((100 - y) * 100) / 100
    const moved = { ...once.positions, a: { ...once.positions.a, xPercent: 20 } }
    expect(turnWith(once.room, moved, [], footprints).positions.a).toEqual({ xPercent: across(once.positions.a.yPercent), yPercent: 20 })
    const otherWay = { ...once.positions, a: { ...once.positions.a, spread: { north: 'left' as MapSide, from: { xPercent: 50, yPercent: 40 }, to: { xPercent: 50, yPercent: once.positions.a.yPercent } } } }
    expect(turnWith(once.room, otherWay, [], footprints).positions.a).toEqual({ xPercent: across(once.positions.a.yPercent), yPercent: 50 })
  })

  it('leaves tanks drawn over each other before a turn as they were', () => {
    const stacked = { a: { xPercent: 40, yPercent: 50 }, b: { xPercent: 41, yPercent: 50 } }
    expect(turnWith(hall, stacked, [], pictures(['a', 'b'])).positions).toEqual(rotateRoom(hall, stacked, []).positions)
  })

  it('measures pictures as drawn before and after a turn, as tiles stand differently around their points', () => {
    // 2.5 m apart: clear of each other turned, until a's picture is drawn lower around its point.
    const pair = { a: { xPercent: 40, yPercent: 50 }, b: { xPercent: 48.33, yPercent: 50 } }
    const turned = turnLayout(hall, pair, [])
    const before = { room: hall, positions: turned.start, footprints: pictures(['a', 'b']) }
    expect(setApart(before, { ...turned, footprints: pictures(['a', 'b']) })).toEqual({})
    const lower = { ...pictures(['a', 'b']), a: { ...picture, top: -0.575, bottom: 1.575 } }
    expect(Object.keys(setApart(before, { ...turned, footprints: lower }))).toEqual(['a', 'b'])
  })

  it('keeps a tank set apart in its section, the other going the rest of the way', () => {
    const bay = { id: 'bay', cellarId: 'c', name: 'Bay', xPercent: 10, yPercent: 30, widthPercent: 20, heightPercent: 40, layer: 1 }
    const pair = { a: { xPercent: 10, yPercent: 50 }, b: { xPercent: 16.33, yPercent: 50 } }
    const turned = turnWith(hall, pair, [bay], pictures(['a', 'b']))
    expect([turned.positions.a, turned.positions.b.yPercent]).toEqual([{ xPercent: 50, yPercent: 10 }, 17.5])
  })

  it('converts feet and checks each side against the limits in the unit used', () => {
    expect(toMeters(100, 'ft')).toBe(30.48)
    expect(lengthIn(30.48, 'ft')).toBe(100)
    expect(lengthIn(toMeters(16, 'ft'), 'ft')).toBe(16)
    expect([sideInRange(16, 'ft'), sideInRange(1000, 'ft'), sideInRange(15.9, 'ft')]).toEqual([true, true, false])
    expect([sideInRange(5, 'm'), sideInRange(300, 'm'), sideInRange(4.9, 'm'), sideInRange(Number.NaN, 'm')]).toEqual([true, true, false, false])
  })
})
