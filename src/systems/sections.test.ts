import { describe, expect, it } from 'vitest'
import { sampleWineryState } from '../storage/wineryData'
import { saveSections } from './sections'
import type { CommandContext } from './winery'

const state = sampleWineryState()
const context: CommandContext = { actor: 'Owner', at: '2026-05-01T10:00:00.000Z' }
const section = { id: 's1', cellarId: 'other', name: ' Barrel room ', xPercent: 10, yPercent: 10, widthPercent: 30, heightPercent: 20, layer: 1 }

describe('saveSections', () => {
  it("replaces only that cellar's sections, with trimmed names", () => {
    const { changes } = saveSections(state, { cellarId: 'cellar-south', sections: [section] }, context)
    expect(changes.cellarSections?.filter((item) => item.cellarId === 'cellar-north')).toEqual(state.cellarSections)
    expect(changes.cellarSections?.find((item) => item.id === 's1')).toMatchObject({ cellarId: 'cellar-south', name: 'Barrel room' })
  })

  it('refuses a section without a name', () => {
    expect(() => saveSections(state, { cellarId: 'cellar-north', sections: [{ ...section, name: ' ' }] }, context)).toThrow('name')
  })
})
