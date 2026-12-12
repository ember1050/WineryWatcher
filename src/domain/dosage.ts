import type { DosageUnit, InventoryUnit, PlannedAddition, TreatmentProduct } from './types'
import { formatNumber } from './format'

/** A product as far as dosing goes. A lot's unit can stand in for the stock unit. */
export type DosedProduct = Pick<TreatmentProduct, 'inventoryUnit' | 'ingredient' | 'strength'>

/** Grams, or mL for volume units, per litre of wine for a dose of one. */
const perLitre: Record<DosageUnit, number> = { 'g/hL': 0.01, 'g/L': 1, 'mg/L': 0.001, 'mL/hL': 0.01, 'mL/L': 1 }

export const isWeightDose = (unit: DosageUnit) => unit !== 'mL/hL' && unit !== 'mL/L'

/** True when the dose measures an ingredient in the product, at a strength, rather than the product itself. */
export const measuresIngredient = (product: DosedProduct) =>
  Boolean(product.ingredient?.trim()) && (product.strength ?? 0) > 0

/**
 * The units a dose can be given in. An ingredient, and a product stocked by
 * weight, go by weight. A liquid dosed as itself goes by volume, since
 * weighing it out would take its density.
 */
export const dosageUnitsOf = (inventoryUnit: InventoryUnit, byIngredient: boolean): DosageUnit[] =>
  byIngredient || inventoryUnit !== 'L' ? ['g/hL', 'g/L', 'mg/L'] : ['mL/hL', 'mL/L']

/** The units a product can be dosed in. */
export const dosageUnitsFor = (product: DosedProduct) => dosageUnitsOf(product.inventoryUnit, measuresIngredient(product))

/** The same dose in another unit of its kind: 20 g/hL is 0.2 g/L, or 200 mg/L. */
export function convertDosage(dosage: number, from: DosageUnit, to: DosageUnit) {
  if (isWeightDose(from) !== isWeightDose(to)) throw new Error(`A dose in ${from} can't be given in ${to}.`)
  return (dosage * perLitre[from]) / perLitre[to]
}

/** What a dose adds to a volume of wine: grams for weight units, mL for volume units. */
export const doseTotal = (volumeL: number, dosage: number, unit: DosageUnit) => dosage * perLitre[unit] * volumeL

function checkUnit(unit: DosageUnit, product: DosedProduct) {
  if (!dosageUnitsFor(product).includes(unit)) {
    throw new Error(`A product stocked in ${product.inventoryUnit} can't be dosed in ${unit}.`)
  }
}

/**
 * How much of the product a dose takes, in its stock unit. An ingredient's
 * grams divide by the strength: grams per 100 mL gives mL of a liquid, and
 * percent by weight gives grams of a powder.
 */
export function quantityFromDosage(volumeL: number, dosage: number, unit: DosageUnit, product: DosedProduct) {
  checkUnit(unit, product)
  const total = doseTotal(volumeL, dosage, unit)
  const amount = isWeightDose(unit) && measuresIngredient(product) ? total / ((product.strength as number) / 100) : total
  return product.inventoryUnit === 'g' ? amount : amount / 1000
}

/** The dose an amount of the product gives a volume of wine, in the unit asked for. */
export function dosageFromQuantity(volumeL: number, quantity: number, unit: DosageUnit, product: DosedProduct) {
  if (volumeL <= 0) return 0
  checkUnit(unit, product)
  const amount = product.inventoryUnit === 'g' ? quantity : quantity * 1000
  const total = isWeightDose(unit) && measuresIngredient(product) ? amount * ((product.strength as number) / 100) : amount
  return total / volumeL / perLitre[unit]
}

/** A dose as it reads: 25 g/hL, or 30 mg/L SO2 for an ingredient. */
export const doseText = (dosage: number, unit: DosageUnit, ingredient?: string | null) =>
  `${formatNumber(dosage)} ${unit}${ingredient?.trim() ? ` ${ingredient.trim()}` : ''}`

/** A product's standard dose as it reads. */
export const standardDoseText = (product: DosedProduct & Pick<TreatmentProduct, 'standardDosage' | 'dosageUnit'>) =>
  doseText(product.standardDosage, product.dosageUnit, measuresIngredient(product) ? product.ingredient : null)

/** A planned addition's unit: its own, or for older ones, the product's. */
export const additionUnit = (addition: PlannedAddition, product?: Pick<TreatmentProduct, 'dosageUnit'>) =>
  addition.dosageUnit ?? product?.dosageUnit ?? 'g/hL'

/** An amount of product as it reads best: 667 mL rather than 0.667 L. */
export function amountText(quantity: number, unit: InventoryUnit) {
  if (unit === 'L' && quantity < 1) return `${formatNumber(quantity * 1000, 1)} mL`
  if (unit === 'kg' && quantity < 1) return `${formatNumber(quantity * 1000, 1)} g`
  return `${formatNumber(quantity)} ${unit}`
}

/** Grams as they read best: 150 g, or 10 kg. */
export const gramsText = (grams: number) =>
  grams >= 1000 ? `${formatNumber(grams / 1000, 2)} kg` : `${formatNumber(grams, 1)} g`

const perStockUnit: Record<InventoryUnit, number> = { g: 1, kg: 1000, L: 1000 }

/**
 * A planned dose once its product's settings change. It stays as it is while
 * its unit still suits the product. Otherwise it's restated in the product's
 * unit so it adds the same amount of product, which takes the strength when
 * the dose moves between the product and an ingredient in it. A liquid's
 * volume can't become a powder's weight, so that dose stays as it was.
 */
export function restateDose(
  dose: { dosage: number; dosageUnit: DosageUnit },
  before: DosedProduct,
  after: DosedProduct & Pick<TreatmentProduct, 'dosageUnit'>,
) {
  if (dosageUnitsFor(after).includes(dose.dosageUnit)) return dose
  if ((before.inventoryUnit === 'L') !== (after.inventoryUnit === 'L')) return dose
  try {
    const amount = quantityFromDosage(1000, dose.dosage, dose.dosageUnit, before)
    const inAfterUnit = (amount * perStockUnit[before.inventoryUnit]) / perStockUnit[after.inventoryUnit]
    const dosage = dosageFromQuantity(1000, inAfterUnit, after.dosageUnit, after)
    return { dosage: Number(dosage.toFixed(6)), dosageUnit: after.dosageUnit }
  } catch {
    return dose
  }
}
