import { describe, expect, it } from 'vitest'
import { cardBatchLabel } from '../domain/domain'
import { sampleWineryState } from '../storage/wineryData'
import { nextTankName } from '../domain/domain'
import { copyTank, deleteTank, saveTank, type TankInput } from './tanks'
import type { CommandContext } from './winery'

const state = sampleWineryState()
const context: CommandContext = { actor: 'Owner', at: '2026-05-01T10:00:00.000Z' }
const tank: TankInput = {
  cellarId: state.cellars[0].id,
  prefix: '  T-',
  name: ' z9 ',
  description: '',
  section: '',
  capacityL: '1200',
  tankType: 'standard',
  cleanliness: 'clean',
  lastSanitizedAt: '2026-04-01T08:00:00.000Z',
  cardLabel: 'designation',
}

describe('tank commands', () => {
  it('copies a tank beside the original with the next free number and no wine', () => {
    const source = state.vessels.find((vessel) => vessel.name === 'A01')!
    const { changes, notice } = copyTank(state, { from: source.id, id: 'copy', cellarId: source.cellarId }, context)
    const copy = changes.vessels?.find((vessel) => vessel.id === 'copy')
    expect(copy).toMatchObject({ name: 'A05', capacityL: source.capacityL, tankType: source.tankType, section: source.section })
    expect(copy?.batchId).toBeUndefined()
    expect(changes.cellarLayout?.copy.xPercent).toBe(state.cellarLayout[source.id].xPercent + 8)
    expect(notice).toBe('A05 added as a copy of A01.')
  })

  it('numbers copies after the last one taken', () => {
    expect(nextTankName('A04', [{ name: 'A05' }])).toBe('A06')
    expect(nextTankName('B9', [])).toBe('B10')
    expect(nextTankName('T0', [])).toBe('T1')
    expect(nextTankName('BARREL', [{ name: 'BARREL 2' }])).toBe('BARREL 3')
  })

  it('adds a tank with its prefix, and a place on the map', () => {
    const { changes, notice } = saveTank(state, tank, context)
    const added = changes.vessels?.at(-1)
    expect(added).toMatchObject({ prefix: 'T-', name: 'Z9', capacityL: 1200, cardLabel: 'designation' })
    expect(changes.cellarLayout?.[added!.id]).toBeDefined()
    expect(notice).toBe('T-Z9 added to the cellar map.')
  })

  it('refuses a used number and a capacity below the wine in the tank', () => {
    const occupied = state.vessels.find((vessel) => vessel.batchId)!
    const wine = state.batches.find((batch) => batch.id === occupied.batchId)!
    expect(() => saveTank(state, { ...tank, name: occupied.name.toLowerCase() }, context)).toThrow('unique')
    const edit = { ...tank, id: occupied.id, name: occupied.name, capacityL: String(wine.currentVolumeL - 1) }
    expect(() => saveTank(state, edit, context)).toThrow('Capacity cannot be lower')
    const saved = saveTank(state, { ...edit, capacityL: String(occupied.capacityL) }, context).changes.vessels
    expect(saved?.find((vessel) => vessel.id === occupied.id)?.batchId).toBe(occupied.batchId)
  })

  it('deletes only empty tanks, with their map place', () => {
    const occupied = state.vessels.find((vessel) => vessel.batchId)!
    const empty = state.vessels.find((vessel) => !vessel.batchId)!
    expect(() => deleteTank(state, occupied.id, context)).toThrow('Occupied')
    const { changes } = deleteTank(state, empty.id, context)
    expect(changes.vessels?.some((vessel) => vessel.id === empty.id)).toBe(false)
    expect(changes.cellarLayout?.[empty.id]).toBeUndefined()
  })

  it('shows the designation on a card set to it, unless the batch has none', () => {
    const vessel = state.vessels.find((item) => item.batchId)!
    const batch = state.batches.find((item) => item.id === vessel.batchId)!
    expect(cardBatchLabel({ ...vessel, cardLabel: 'designation' }, { ...batch, designation: 'Old vines' })).toBe('Old vines')
    expect(cardBatchLabel({ ...vessel, cardLabel: 'designation' }, { ...batch, designation: ' ' })).toBe(batch.number)
    expect(cardBatchLabel(vessel, { ...batch, designation: 'Old vines' })).toBe(batch.number)
  })
})
