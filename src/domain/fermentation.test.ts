import { describe, expect, it } from 'vitest'
import { initialBatches, initialInventoryLots, initialTreatmentProducts, initialVessels } from '../storage/sampleData'
import {
  DAY_MS,
  advanceFermentationPlan,
  applyFermentationPlan,
  closePlansForInactiveBatches,
  estimatedSugar,
  expectedCurve,
  planProgress,
  validatePlanTemplate,
} from './fermentation'
import { densityScale, type DensityWords } from './density'
import type { FermentationPlanTemplate, Observation } from './types'

const T0 = '2026-10-01T08:00:00.000Z'
const at = (days: number) => new Date(Date.parse(T0) + days * DAY_MS).toISOString()
// Fixture readings move with today's date, so the plan tests use none.
const batch = {
  ...initialBatches.find((item) => item.id === 'batch-riesling')!,
  observations: [],
}
const vessel = initialVessels.find((item) => item.id === batch.vesselId)

const template: FermentationPlanTemplate = {
  id: 'template-test',
  name: 'Test plan',
  description: '',
  endDensity: 0.996,
  toleranceSg: 0.005,
  active: true,
  stages: [
    {
      id: 'start',
      name: 'Start',
      startsAtDensity: null,
      expectedDays: 2,
      targetTemperatureC: 20,
      additions: [{ productId: 'product-go-ferm', dosage: 30 }],
      instructions: 'Inoculate',
    },
    {
      id: 'peak',
      name: 'Peak',
      startsAtDensity: 1.08,
      expectedDays: 4,
      targetTemperatureC: 24,
      additions: [{ productId: 'product-fermaid-o', dosage: 25 }],
      instructions: '',
    },
    {
      id: 'finish',
      name: 'Finish',
      startsAtDensity: 1.02,
      expectedDays: 4,
      targetTemperatureC: 22,
      additions: [],
      instructions: 'Taste daily',
    },
  ],
}

function startPlan(startDensity = 1.1, densityWords?: DensityWords) {
  return applyFermentationPlan({
    template,
    batch,
    vessel,
    plans: [],
    products: initialTreatmentProducts,
    lots: initialInventoryLots,
    workOrders: [],
    startedAt: T0,
    startDensity,
    assignee: 'Luca Moretti',
    actor: 'Emma Pinnell',
    densityWords,
  })
}

const reading = (value: number, days: number): Observation => ({
  id: `reading-${days}`,
  metricId: 'density',
  value,
  observedAt: at(days),
  actor: 'Maya Chen',
})

describe('expectedCurve', () => {
  it('follows each stage for its planned days', () => {
    const plan = { ...template, startedAt: T0, startDensity: 1.1 }
    expect(expectedCurve(plan)).toEqual([
      { at: Date.parse(T0), density: 1.1 },
      { at: Date.parse(at(2)), density: 1.08 },
      { at: Date.parse(at(6)), density: 1.02 },
      { at: Date.parse(at(10)), density: 0.996 },
    ])
  })

  it('gives a plan started part-way through a stage the remaining share', () => {
    const plan = { ...template, startedAt: T0, startDensity: 1.05 }
    expect(expectedCurve(plan).map((point) => point.at)).toEqual([
      Date.parse(T0),
      Date.parse(at(2)),
      Date.parse(at(6)),
    ])
  })
})

describe('applyFermentationPlan', () => {
  it('creates the first stage work orders with dosage maths', () => {
    const { plan, batch: updated, createdOrders } = startPlan()
    expect(createdOrders.map((order) => order.type)).toEqual([
      'General',
      'Treatment',
    ])
    expect(createdOrders[0]).toMatchObject({
      name: 'Start: hold 20 °C',
      comment: 'Inoculate',
      assignee: 'Luca Moretti',
      planId: plan.id,
    })
    expect(createdOrders[1].comment).toContain('8,450 L × 30 g/hL =')
    expect(plan.stages[0].workOrderIds).toEqual(
      createdOrders.map((order) => order.id),
    )
    expect(updated.targetTemperatureC).toBe(20)
    expect(updated.events[0].title).toBe('Fermentation plan started')
  })

  it('plans each addition as a treatment from the first usable lot', () => {
    const { createdOrders } = startPlan()
    const addition = createdOrders.find((order) => order.type === 'Treatment')
    const lot = initialInventoryLots.find((item) => item.productId === 'product-go-ferm')!
    expect(addition?.operation).toEqual({
      kind: 'treatment',
      input: {
        batchId: batch.id,
        productId: 'product-go-ferm',
        lotId: lot.id,
        dosage: 30,
        dosageUnit: 'g/hL',
        quantity: expect.closeTo(2.535, 6), // 8,450 L at 30 g/hL, in kg
        appliedAt: T0,
        comment: 'Start',
      },
    })
  })

  it('works through the strength for a dose of an ingredient', () => {
    const products = initialTreatmentProducts.map((product) =>
      product.id === 'product-kmeta' ? { ...product, ingredient: 'SO2', strength: 57.6 } : product,
    )
    const stages = [{ ...template.stages[0], additions: [{ productId: 'product-kmeta', dosage: 30, dosageUnit: 'mg/L' as const }] }]
    const { createdOrders } = applyFermentationPlan({
      template: { ...template, stages: [...stages, ...template.stages.slice(1)] },
      batch,
      vessel,
      plans: [],
      products,
      lots: initialInventoryLots,
      workOrders: [],
      startedAt: T0,
      startDensity: 1.1,
      assignee: 'Luca Moretti',
      actor: 'Emma Pinnell',
    })
    const addition = createdOrders.find((order) => order.type === 'Treatment')
    // 8,450 L at 30 mg/L is 253.5 g of SO2; metabisulfite is 57.6% SO2, so 440.1 g of it.
    expect(addition?.name).toBe('Add Potassium metabisulfite · 30 mg/L SO2')
    expect(addition?.comment).toBe('Start. 8,450 L × 30 mg/L SO2 = 253.5 g of SO2, from 440.1 g at 57.6%.')
    expect(addition?.operation).toMatchObject({ input: { dosageUnit: 'mg/L', quantity: expect.closeTo(0.4401, 4) } })
  })

  it('marks earlier stages as passed when the batch is already past them', () => {
    const { plan, createdOrders } = startPlan(1.05)
    expect(plan.stages.map((stage) => Boolean(stage.reachedAt))).toEqual([
      true,
      true,
      false,
    ])
    expect(plan.stages[0].passedAtStart).toBe(true)
    expect(createdOrders.map((order) => order.name)).toEqual([
      'Peak: hold 24 °C',
      'Add Fermaid O · 25 g/hL',
    ])
  })

  it('rejects a second active plan and a start below the end density', () => {
    const { plan } = startPlan()
    expect(() =>
      applyFermentationPlan({
        template,
        batch,
        plans: [plan],
        products: initialTreatmentProducts,
        lots: initialInventoryLots,
        workOrders: [],
        startedAt: T0,
        startDensity: 1.1,
        assignee: 'Luca Moretti',
        actor: 'Emma Pinnell',
      }),
    ).toThrow('already has an active fermentation plan')
    expect(() => startPlan(0.99)).toThrow('must be above')
  })
})

describe('advanceFermentationPlan', () => {
  it('reaches a stage, creates its orders, and flags a lagging reading', () => {
    const started = startPlan()
    const result = advanceFermentationPlan({
      plan: started.plan,
      batch: started.batch,
      vessel,
      reading: { value: 1.075, observedAt: at(3) },
      products: initialTreatmentProducts,
      lots: initialInventoryLots,
      workOrders: started.createdOrders,
      actor: 'Emma Pinnell',
    })
    expect(result.plan.stages[1].reachedAt).toBe(at(3))
    expect(result.createdOrders.map((order) => order.type)).toEqual([
      'General',
      'Treatment',
    ])
    expect(result.batch.targetTemperatureC).toBe(24)
    expect(result.batch.events.slice(0, 2).map((event) => event.title)).toEqual([
      'Fermentation behind plan',
      'Plan stage reached: Peak',
    ])
  })

  it('completes the plan at the end density', () => {
    const started = startPlan()
    const result = advanceFermentationPlan({
      plan: started.plan,
      batch: started.batch,
      reading: { value: 0.995, observedAt: at(9) },
      products: initialTreatmentProducts,
      lots: initialInventoryLots,
      workOrders: started.createdOrders,
      actor: 'Emma Pinnell',
    })
    expect(result.plan).toMatchObject({ status: 'completed', completedAt: at(9) })
    expect(result.plan.stages.every((stage) => stage.reachedAt)).toBe(true)
    expect(result.createdOrders).toHaveLength(3)
    expect(result.batch.events[0].title).toBe('Fermentation plan complete')
  })

  it('ignores readings taken before the plan started', () => {
    const started = startPlan()
    const result = advanceFermentationPlan({
      plan: started.plan,
      batch: started.batch,
      reading: { value: 1.0, observedAt: at(-1) },
      products: initialTreatmentProducts,
      lots: initialInventoryLots,
      workOrders: [],
      actor: 'Emma Pinnell',
    })
    expect(result.plan).toBe(started.plan)
    expect(result.createdOrders).toEqual([])
  })

  it('alerts when the fermentation falls behind, not on every lagging reading', () => {
    const started = startPlan()
    let plan = started.plan
    const observations: Observation[] = []
    const record = (value: number, days: number) => {
      observations.push(reading(value, days))
      const result = advanceFermentationPlan({
        plan,
        batch: { ...started.batch, observations: [...observations] },
        reading: { value, observedAt: at(days) },
        products: initialTreatmentProducts,
        lots: initialInventoryLots,
        workOrders: [],
        actor: 'Emma Pinnell',
      })
      plan = result.plan
      return result.batch.events
        .filter((event) => event.occurredAt === at(days))
        .map((event) => event.title)
    }
    expect(record(1.075, 3)).toContain('Fermentation behind plan')
    expect(record(1.07, 4)).toEqual([])
    expect(record(1.036, 5)).toEqual([])
    expect(record(1.03, 6)).toEqual(['Fermentation behind plan'])
  })

  it("writes its history in the winery's density unit", () => {
    const words = densityScale('oechsle').words
    const started = startPlan(1.1, words)
    expect(started.batch.events[0].detail).toMatch(/^Test plan from 100 °Oe · stage Start/)
    const result = advanceFermentationPlan({
      plan: started.plan,
      batch: started.batch,
      vessel,
      reading: { value: 1.075, observedAt: at(3) },
      products: initialTreatmentProducts,
      lots: initialInventoryLots,
      workOrders: started.createdOrders,
      actor: 'Emma Pinnell',
      densityWords: words,
    })
    expect(result.batch.events.slice(0, 2).map((event) => event.detail)).toEqual([
      '75 °Oe on fermentation day 4; the plan expects 65 °Oe.',
      expect.stringMatching(/^75 °Oe reached the 80 °Oe threshold/),
    ])
    expect(validatePlanTemplate({ ...template, endDensity: 1.1 }, undefined, words)).toBe(
      'End density must be between -20 °Oe and 50 °Oe.',
    )
  })
})

describe('closePlansForInactiveBatches', () => {
  it('stops the plan of a batch that is no longer active', () => {
    const { plan, batch: planned } = startPlan()
    const untouched = closePlansForInactiveBatches([plan], [planned], at(5), 'Emma Pinnell')
    expect(untouched.changed).toBe(false)

    const finished = { ...planned, status: 'finished' as const, vesselId: null }
    const result = closePlansForInactiveBatches([plan], [finished], at(5), 'Emma Pinnell')
    expect(result.plans[0]).toMatchObject({ status: 'cancelled', completedAt: at(5) })
    expect(result.batches[0].events[0].title).toBe('Fermentation plan stopped')
  })

  it('stops the plan of a wine that went into several tanks', () => {
    const { plan, batch: planned } = startPlan()
    const inParts = { ...planned, inParts: true as const, vesselId: null }
    const result = closePlansForInactiveBatches([plan], [inParts], at(5), 'Emma Pinnell')
    expect(result.plans[0]).toMatchObject({ status: 'cancelled' })
    expect(result.batches[0].events[0].detail).toContain('stopped when the wine went into several tanks')
  })
})

describe('planProgress', () => {
  it('compares the latest density with the expected curve', () => {
    const { plan } = startPlan()
    const state = (value: number) =>
      planProgress(plan, [reading(value, 3)], Date.parse(at(4))).state
    expect(state(1.075)).toBe('behind')
    expect(state(1.068)).toBe('on-plan')
    expect(state(1.058)).toBe('ahead')
    expect(planProgress(plan, [], Date.parse(at(4))).state).toBe('waiting')
  })
})

describe('validatePlanTemplate', () => {
  it('requires stage densities to decrease', () => {
    expect(validatePlanTemplate(template)).toBeNull()
    expect(
      validatePlanTemplate({
        ...template,
        stages: [
          template.stages[0],
          { ...template.stages[1], startsAtDensity: 1.02 },
          { ...template.stages[2], startsAtDensity: 1.05 },
        ],
      }),
    ).toBe('Stage densities must decrease from one stage to the next.')
  })

  it("checks each addition's unit suits its product, given the products", () => {
    const inMillilitres = {
      ...template,
      stages: [
        { ...template.stages[0], additions: [{ productId: 'product-go-ferm', dosage: 30, dosageUnit: 'mL/hL' as const }] },
        ...template.stages.slice(1),
      ],
    }
    expect(validatePlanTemplate(inMillilitres)).toBeNull()
    expect(validatePlanTemplate(inMillilitres, initialTreatmentProducts)).toBe(
      'Choose a dosage unit that suits Go-Ferm Protect for Start.',
    )
    expect(validatePlanTemplate(template, initialTreatmentProducts)).toBeNull()
  })
})

describe('estimatedSugar', () => {
  // VinPilot's chart shows about 224 g/L at 1.089, 9 at 0.999, and 2 at 0.994 for a must starting near 1.095.
  it('follows the density from the starting sugar down to dry', () => {
    const start = 1.095
    const estimates = [1.095, 1.089, 0.999, 0.994].map((density) => estimatedSugar(density, start, 22.7))
    expect(estimates[0]).toBeGreaterThan(220)
    expect(estimates[0]).toBeLessThan(250)
    expect(estimates[1]! / estimates[0]!).toBeCloseTo(0.94, 2)
    expect(estimates.slice(2)).toEqual([14, 2])
    expect(estimatedSugar(0.991, start, 22.7)).toBe(0)
  })

  it('makes no estimate without a starting sugar or a starting density above dry', () => {
    expect(estimatedSugar(1.05, 1.095, 0)).toBeNull()
    expect(estimatedSugar(1.05, 1.095, null)).toBeNull()
    expect(estimatedSugar(0.99, 0.99, 22)).toBeNull()
  })
})
