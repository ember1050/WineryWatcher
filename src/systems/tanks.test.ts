import { describe, expect, it } from 'vitest'
import { cardBatchLabel } from '../domain/domain'
import { sampleWineryState } from '../storage/wineryData'
import { nextTankName, tankRun } from '../domain/domain'
import { sectionAt } from '../domain/layout'
import { addTanks, copyTank, deleteTank, saveTank, type TankInput, type TanksInput } from './tanks'
import type { CommandContext } from './winery'

const state = sampleWineryState()
const context: CommandContext = { actor: 'Owner', at: '2026-05-01T10:00:00.000Z' }
const tank: TankInput = {
  cellarId: state.cellars[0].id,
  prefix: '  T-',
  name: ' z9 ',
  description: '',
  capacityL: '1200',
  tankType: 'standard',
  cleanliness: 'clean',
  lastSanitizedAt: '2026-04-01T08:00:00.000Z',
  cardLabel: 'designation',
  links: [],
}

describe('tank commands', () => {
  const run: TanksInput = { cellarId: state.cellars[0].id, first: 'T01', count: '8', capacityL: '5000', tankType: 'standard' }
  const sectionOf = (layout: typeof state.cellarLayout | undefined, vesselId: string) =>
    sectionAt(state.cellarSections, run.cellarId, layout?.[vesselId] ?? state.cellarLayout[vesselId])?.id

  it('names a run of tanks from the first, keeping its zero padding', () => {
    expect(tankRun('t01', 3)).toEqual(['T01', 'T02', 'T03'])
    expect(tankRun('B9', 2)).toEqual(['B9', 'B10'])
    expect(tankRun('Barrel', 2)).toBeNull()
  })

  it('adds a run of clean, empty tanks in rows', () => {
    const empty = { ...state, vessels: [], cellarLayout: {} }
    const { changes, notice } = addTanks(empty, run, context)
    expect(changes.vessels?.map((vessel) => vessel.name)).toEqual(['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08'])
    expect(changes.vessels?.every((vessel) => vessel.cleanliness === 'clean' && vessel.capacityL === 5000 && !vessel.batchId)).toBe(true)
    const rows = new Set(changes.vessels?.map((vessel) => changes.cellarLayout?.[vessel.id].yPercent))
    expect(rows.size).toBe(2)
    expect(notice).toBe('8 tanks added: T01 to T08.')
  })

  it('says how to tidy a cellar that already has tanks', () => {
    expect(addTanks(state, { ...run, first: 'Z01', count: '2' }, context).notice).toBe(
      '2 tanks added: Z01 to Z02. Choose Edit layout, then Arrange in rows, to tidy the map.',
    )
  })

  it('lays a run out inside the chosen section, and only mentions tidying where tanks stand', () => {
    const bay = addTanks(state, { ...run, first: 'Q01', count: '5', sectionId: 'section-small-lots' }, context)
    const added = bay.changes.vessels?.filter((vessel) => vessel.name.startsWith('Q')) ?? []
    expect(added.map((vessel) => sectionOf(bay.changes.cellarLayout, vessel.id))).toEqual(Array(5).fill('section-small-lots'))
    expect(bay.notice).toContain('Arrange in rows')
    const aisle = addTanks(state, { ...run, first: 'Q01', count: '2', sectionId: 'section-aisle' }, context)
    expect(aisle.notice).toBe('2 tanks added: Q01 to Q02.')
  })

  it('places a new tank inside its chosen section', () => {
    const { changes } = saveTank(state, { ...tank, sectionId: 'section-south' }, context)
    expect(sectionOf(changes.cellarLayout, changes.vessels!.at(-1)!.id)).toBe('section-south')
  })

  it('refuses runs that clash, lack a number, or are too long', () => {
    expect(() => addTanks(state, { ...run, first: 'A03', count: '3' }, context)).toThrow('These tanks already exist: A03, A04.')
    expect(() => addTanks(state, { ...run, first: 'Barrel' }, context)).toThrow("End the first tank's name with a number, such as T01.")
    expect(() => addTanks(state, { ...run, count: '0' }, context)).toThrow('Add between 1 and 100 tanks at a time.')
    expect(() => addTanks(state, { ...run, first: 'Q1', capacityL: '' }, context)).toThrow('Tank capacity must be greater than zero.')
  })

  it('copies a tank beside the original with the next free number and no wine', () => {
    const source = state.vessels.find((vessel) => vessel.name === 'A01')!
    const { changes, notice } = copyTank(state, { from: source.id, id: 'copy', cellarId: source.cellarId }, context)
    const copy = changes.vessels?.find((vessel) => vessel.id === 'copy')
    expect(copy).toMatchObject({ name: 'A05', capacityL: source.capacityL, tankType: source.tankType })
    expect(sectionOf(changes.cellarLayout, 'copy')).toBe(sectionOf(undefined, source.id))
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
    expect(() => saveTank(state, { ...tank, name: occupied.name.toLowerCase() }, context)).toThrow('already has that name')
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
