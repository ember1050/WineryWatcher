import { describe, expect, it } from 'vitest'
import { initialVessels } from '../storage/sampleData'
import { arrangeInRows, fitZoom, lineUp, matchSize, moveSection, moveTanks, resizeSection, resizeTanks, spaceEvenly } from './layout'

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

  it('zooms in as far as a section still fits across the screen', () => {
    expect([fitZoom(29), fitZoom(61), fitZoom(90)]).toEqual([2, 1.5, 1])
  })

  it('arranges tanks in rows, one or more per map section', () => {
    const vessels = initialVessels.filter((vessel) => vessel.cellarId === 'cellar-north')
    const positions = arrangeInRows(vessels, {})
    const rows = new Set(Object.values(positions).map((position) => position.yPercent))
    expect(rows.size).toBe(new Set(vessels.map((vessel) => vessel.section)).size)
    expect(Object.keys(positions)).toHaveLength(vessels.length)
  })
})
