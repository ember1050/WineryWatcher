import { describe, expect, it } from 'vitest'
import { blendBatches, cardBatchLabel, rackBatch, startBatch } from '../domain/domain'
import type { RackBatchInput, Vessel, WorkOrder } from '../domain/types'
import { sampleWineryState } from '../storage/wineryData'
import { nextTankName, tankRun } from '../domain/domain'
import { sectionAt } from '../domain/layout'
import { tankRemoval } from '../domain/removal'
import { addTanks, copyTank, deleteTank, archiveTank, removalPlan, saveTank, saveTankDrafts, type TankInput, type TanksInput } from './tanks'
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
      '2 tanks added: Z01 to Z02. Choose Edit layout to move them into place.',
    )
  })

  it('lays a run out inside the chosen section, and only mentions tidying where tanks stand', () => {
    const bay = addTanks(state, { ...run, first: 'Q01', count: '5', sectionId: 'section-small-lots' }, context)
    const added = bay.changes.vessels?.filter((vessel) => vessel.name.startsWith('Q')) ?? []
    expect(added.map((vessel) => sectionOf(bay.changes.cellarLayout, vessel.id))).toEqual(Array(5).fill('section-small-lots'))
    expect(bay.notice).toContain('Choose Edit layout')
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

  it('deletes a tank no wine has been in, with its map place and cleanings', () => {
    const fresh = state.vessels.find((vessel) => vessel.name === 'A04')!
    const cleanings = state.sanitationRecords.filter((record) => record.vesselId === fresh.id).length
    expect(cleanings).toBeGreaterThan(0)
    const { changes, notice } = deleteTank(state, fresh.id, context)
    expect(changes.vessels).toHaveLength(state.vessels.length - 1)
    expect(changes.vessels?.some((vessel) => vessel.id === fresh.id)).toBe(false)
    expect(changes.cellarLayout?.[fresh.id]).toBeUndefined()
    expect(changes.sanitationRecords).toHaveLength(state.sanitationRecords.length - cleanings)
    expect(changes.sanitationRecords?.some((record) => record.vesselId === fresh.id)).toBe(false)
    expect(notice).toBe('A04 deleted.')
  })

  describe('removing tanks', () => {
    const full = state.vessels.find((vessel) => vessel.name === 'C01')!
    const free = state.vessels.find((vessel) => vessel.name === 'A04')!
    const wine = state.batches.find((batch) => batch.id === full.batchId)!
    // Racking C01's wine into A04 leaves C01 empty, with wine in its history.
    const racked = rackBatch(state.vessels, state.batches, {
      batchId: wine.id,
      destinationVesselId: free.id,
      lossVolumeL: 0,
      comment: '',
      occurredAt: context.at,
      confirmClean: true,
    })
    const emptied = { ...state, vessels: racked.vessels, batches: racked.batches }
    const order: WorkOrder = { ...state.workOrders[0], id: 'wo-test', code: 'WO-9001', status: 'open', vesselId: free.id, operation: undefined }
    const archived = { ...emptied, vessels: archiveTank(emptied, full.id, context).changes.vessels! }
    const asInput = (vessel: Vessel): TankInput => ({
      ...tank,
      id: vessel.id,
      cellarId: vessel.cellarId,
      prefix: vessel.prefix ?? '',
      name: vessel.name,
      capacityL: String(vessel.capacityL),
    })

    it('refuses while the tank holds wine or has work still to do', () => {
      expect(() => deleteTank(state, full.id, context)).toThrow(`Empty it first: it holds ${wine.number}.`)
      expect(() => archiveTank(state, full.id, context)).toThrow(`Empty it first: it holds ${wine.number}.`)
      const ordered = { ...state, workOrders: [order, ...state.workOrders] }
      expect(() => deleteTank(ordered, free.id, context)).toThrow('Finish or cancel WO-9001 first.')
      expect(() => archiveTank(ordered, free.id, context)).toThrow('Finish or cancel WO-9001 first.')
      const rackInto: WorkOrder = {
        ...order,
        vesselId: undefined,
        operation: { kind: 'rack', input: { batchId: wine.id, destinationVesselId: free.id, lossVolumeL: 0, comment: '', occurredAt: context.at, confirmClean: false } },
      }
      expect(() => deleteTank({ ...state, workOrders: [rackInto] }, free.id, context)).toThrow('Finish or cancel WO-9001 first.')
      // A rack into several tanks names each of them.
      const rackIntoTwo: WorkOrder = {
        ...order,
        vesselId: undefined,
        operation: {
          kind: 'rack',
          input: {
            batchId: wine.id,
            destinationVesselId: 'v-b04',
            destinations: [
              { vesselId: 'v-b04', volumeL: 100, confirmClean: false },
              { vesselId: free.id, volumeL: 100, confirmClean: false },
            ],
            lossVolumeL: 0,
            comment: '',
            occurredAt: context.at,
            confirmClean: false,
          },
        },
      }
      expect(() => deleteTank({ ...state, workOrders: [rackIntoTwo] }, free.id, context)).toThrow('Finish or cancel WO-9001 first.')
      for (const status of ['done', 'cancelled'] as const) {
        expect(() => deleteTank({ ...state, workOrders: [{ ...order, status }] }, free.id, context)).not.toThrow()
      }
    })

    it('archives a tank wine has been in, keeping it and its place for history, but never deletes it', () => {
      expect(() => deleteTank(emptied, full.id, context)).toThrow('Wine has been in C01, so it can be archived but not deleted.')
      const { changes, notice } = archiveTank(emptied, full.id, context)
      expect(changes.vessels).toHaveLength(emptied.vessels.length)
      expect(changes.vessels?.find((vessel) => vessel.id === full.id)?.archivedAt).toBe(context.at)
      expect(changes.cellarLayout).toBeUndefined()
      expect(changes.sanitationRecords).toBeUndefined()
      expect(notice).toBe('C01 archived. Restore it from the Tanks page.')
    })

    it('archives a tank no wine has been in too, such as one put away for the season', () => {
      const seasonal = state.vessels.find((vessel) => vessel.name === 'C04')!
      expect(archiveTank(state, seasonal.id, context).changes.vessels?.find((vessel) => vessel.id === seasonal.id)?.archivedAt).toBe(context.at)
    })

    it("lets an archived tank's name be used again", () => {
      const added = saveTank(archived, { ...tank, name: 'c01' }, context).changes.vessels!
      expect(added.filter((vessel) => vessel.name === 'C01')).toHaveLength(2)
      expect(addTanks(archived, { cellarId: full.cellarId, first: 'C01', count: '1', capacityL: '100', tankType: 'standard' }, context).changes.vessels).toHaveLength(archived.vessels.length + 1)
      expect(() => saveTank(emptied, { ...tank, name: 'c01' }, context)).toThrow('Another tank already has that name.')
    })

    it('restores an archived tank, under another name if its own was taken', () => {
      const restored = saveTank(archived, { ...asInput(full), restore: true }, context)
      expect(restored.changes.vessels?.find((vessel) => vessel.id === full.id)?.archivedAt).toBeUndefined()
      expect(restored.notice).toBe('C01 restored to the cellar map.')
      const reused = { ...archived, vessels: saveTank(archived, { ...tank, name: 'C01' }, context).changes.vessels! }
      expect(() => saveTank(reused, { ...asInput(full), restore: true }, context)).toThrow('Another tank already has that name.')
      const renamed = saveTank(reused, { ...asInput(full), name: 'A09', restore: true }, context).changes.vessels
      expect(renamed?.find((vessel) => vessel.id === full.id)).toMatchObject({ name: 'A09', archivedAt: undefined })
    })

    it('puts no wine in an archived tank', () => {
      const into = (input: Partial<RackBatchInput>) =>
        rackBatch(archived.vessels, archived.batches, {
          batchId: wine.id,
          destinationVesselId: full.id,
          lossVolumeL: 0,
          comment: '',
          occurredAt: context.at,
          confirmClean: true,
          ...input,
        })
      expect(() => into({})).toThrow('C01 is archived. Restore it on the Tanks page to use it again.')
      expect(() =>
        startBatch(
          archived.vessels,
          archived.batches,
          {
            vesselId: full.id,
            category: 'White',
            variety: 'Riesling',
            batchNumber: '2026-RI-099',
            startingVolumeL: 100,
            qualityGrade: 'Estate',
            startingSugarBrix: null,
            startedAt: context.at,
            confirmClean: true,
          },
          archived.analysisDefinitions,
        ),
      ).toThrow('C01 is archived.')
      expect(() =>
        blendBatches(archived.vessels, archived.batches, archived.lineage, {
          targetVesselId: full.id,
          contributions: [{ batchId: wine.id, volumeL: 100 }],
          newBatchNumber: '2026-BL-099',
          comment: '',
          occurredAt: context.at,
        }),
      ).toThrow('C01 is archived.')
    })

    it('says which tanks taken off the map are deleted, which archived, and which stay', () => {
      const unused = emptied.vessels.find((vessel) => vessel.id !== full.id && !vessel.batchId && tankRemoval(vessel, emptied).deletable)!
      const plan = removalPlan(emptied, [unused.id, full.id, free.id, 'gone'])
      expect(plan.deleted.map((vessel) => vessel.id)).toEqual([unused.id])
      expect(plan.archived.map((vessel) => vessel.id)).toEqual([full.id])
      expect(plan.staying.map(({ holding, orders, vessel }) => [vessel.id, holding, orders])).toEqual([[free.id, wine.number, []]])
    })

    it('saves tanks added and taken off the map while the layout was edited, all or none', () => {
      const unused = emptied.vessels.find((vessel) => vessel.id !== full.id && !vessel.batchId && tankRemoval(vessel, emptied).deletable)!
      const added: Vessel = { ...unused, id: 'v-new', name: 'T99', prefix: undefined }
      const drafts = { added: [added], positions: { 'v-new': { xPercent: 30, yPercent: 40 } }, removed: [unused.id, full.id, 'gone'] }
      const { changes } = saveTankDrafts(emptied, drafts, context)
      expect(changes.vessels?.some((vessel) => vessel.id === unused.id)).toBe(false)
      expect(changes.cellarLayout?.[unused.id]).toBeUndefined()
      expect(changes.vessels?.find((vessel) => vessel.id === full.id)?.archivedAt).toBe(context.at)
      expect(changes.vessels?.at(-1)).toEqual(added)
      expect(changes.cellarLayout?.['v-new']).toEqual({ xPercent: 30, yPercent: 40 })
      const taken = { ...emptied, vessels: [...emptied.vessels, { ...unused, id: 'v-other', name: 'T99' }] }
      expect(() => saveTankDrafts(taken, drafts, context)).toThrow('These tanks already exist: T99.')
      expect(() => saveTankDrafts(emptied, { ...drafts, removed: [free.id] }, context)).toThrow(`Empty it first: it holds ${wine.number}.`)
    })
  })

  it('shows the designation on a card set to it, unless the batch has none', () => {
    const vessel = state.vessels.find((item) => item.batchId)!
    const batch = state.batches.find((item) => item.id === vessel.batchId)!
    expect(cardBatchLabel({ ...vessel, cardLabel: 'designation' }, { ...batch, designation: 'Old vines' })).toBe('Old vines')
    expect(cardBatchLabel({ ...vessel, cardLabel: 'designation' }, { ...batch, designation: ' ' })).toBe(batch.number)
    expect(cardBatchLabel(vessel, { ...batch, designation: 'Old vines' })).toBe(batch.number)
  })
})
