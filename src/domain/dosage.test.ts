import { describe, expect, it } from 'vitest'
import {
  amountText,
  convertDosage,
  dosageFromQuantity,
  dosageUnitsFor,
  doseText,
  gramsText,
  quantityFromDosage,
  restateDose,
} from './dosage'

const nutrient = { inventoryUnit: 'kg' as const }
const tannin = { inventoryUnit: 'L' as const }
const sulfurSolution = { inventoryUnit: 'L' as const, ingredient: 'SO2', strength: 15 }
const metabisulfite = { inventoryUnit: 'kg' as const, ingredient: 'SO2', strength: 57.6 }

describe('dosing', () => {
  it('turns a dose into product, by weight or by volume', () => {
    expect(quantityFromDosage(8_450, 25, 'g/hL', nutrient)).toBeCloseTo(2.1125, 6)
    expect(quantityFromDosage(8_450, 0.25, 'g/L', nutrient)).toBeCloseTo(2.1125, 6)
    expect(quantityFromDosage(5_000, 20, 'mL/hL', tannin)).toBeCloseTo(1, 6)
    expect(quantityFromDosage(5_000, 0.2, 'mL/L', tannin)).toBeCloseTo(1, 6)
  })

  it('works out how much of a 15% sulfur solution gives a dose of SO2', () => {
    // 30 mg/L into 5,000 L is 150 g of SO2; at 15 g per 100 mL, 1,000 mL.
    expect(quantityFromDosage(5_000, 30, 'mg/L', sulfurSolution)).toBeCloseTo(1, 6)
    // 2 g/hL is 100 g of SO2: 667 mL. And 2 g/L is 10 kg: 66.7 L.
    expect(quantityFromDosage(5_000, 2, 'g/hL', sulfurSolution)).toBeCloseTo(0.6667, 4)
    expect(quantityFromDosage(5_000, 2, 'g/L', sulfurSolution)).toBeCloseTo(66.667, 3)
    // Metabisulfite powder is 57.6% SO2 by weight: 150 g of SO2 is 260 g of powder.
    expect(quantityFromDosage(5_000, 30, 'mg/L', metabisulfite)).toBeCloseTo(0.2604, 4)
  })

  it('works back from an amount of product to its dose', () => {
    expect(dosageFromQuantity(5_000, 0.8, 'mg/L', sulfurSolution)).toBeCloseTo(24, 6)
    expect(dosageFromQuantity(8_450, 2.1125, 'g/hL', nutrient)).toBeCloseTo(25, 6)
    expect(dosageFromQuantity(5_000, 1, 'mL/hL', tannin)).toBeCloseTo(20, 6)
  })

  it('offers the units that suit the product, and converts within them', () => {
    expect(dosageUnitsFor(nutrient)).toEqual(['g/hL', 'g/L', 'mg/L'])
    expect(dosageUnitsFor(tannin)).toEqual(['mL/hL', 'mL/L'])
    expect(dosageUnitsFor(sulfurSolution)).toEqual(['g/hL', 'g/L', 'mg/L'])
    expect([convertDosage(20, 'g/hL', 'g/L'), convertDosage(20, 'g/hL', 'mg/L'), convertDosage(0.2, 'mL/L', 'mL/hL')]).toEqual([0.2, 200, 20])
    expect(() => convertDosage(20, 'g/hL', 'mL/hL')).toThrow()
    expect(() => quantityFromDosage(5_000, 20, 'g/hL', tannin)).toThrow("A product stocked in L can't be dosed in g/hL.")
  })

  it('says a dose with its ingredient', () => {
    expect([doseText(30, 'mg/L', 'SO2'), doseText(25, 'g/hL'), doseText(0.25, 'g/L', ' ')]).toEqual(['30 mg/L SO2', '25 g/hL', '0.25 g/L'])
  })

  it('reads small amounts in mL or g, and large weights in kg', () => {
    expect([amountText(0.6667, 'L'), amountText(2.5, 'kg'), amountText(0.26, 'kg'), gramsText(150), gramsText(10_000)]).toEqual([
      '666.7 mL',
      '2.5 kg',
      '260 g',
      '150 g',
      '10 kg',
    ])
  })

  it("keeps a planned dose when its product changes, restating one the product can't take", () => {
    const asItself = { inventoryUnit: 'L' as const, dosageUnit: 'mL/hL' as const }
    const bySulfur = { ...sulfurSolution, dosageUnit: 'mg/L' as const }
    expect(restateDose({ dosage: 2, dosageUnit: 'g/hL' }, sulfurSolution, bySulfur)).toEqual({ dosage: 2, dosageUnit: 'g/hL' })
    // 20 mL/hL of a 15% solution holds 3 g/hL of SO2, which is 30 mg/L; and back again.
    expect(restateDose({ dosage: 20, dosageUnit: 'mL/hL' }, asItself, bySulfur)).toEqual({ dosage: 30, dosageUnit: 'mg/L' })
    expect(restateDose({ dosage: 30, dosageUnit: 'mg/L' }, sulfurSolution, asItself)).toEqual({ dosage: 20, dosageUnit: 'mL/hL' })
    // A liquid's volume can't become a powder's weight, so the dose stays as it was.
    const powder = { inventoryUnit: 'kg' as const, dosageUnit: 'g/hL' as const }
    expect(restateDose({ dosage: 20, dosageUnit: 'mL/hL' }, asItself, powder)).toEqual({ dosage: 20, dosageUnit: 'mL/hL' })
  })
})
