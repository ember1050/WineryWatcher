import type { AnalysisDefinition } from './types'

/**
 * The units a winery can read density in. Readings, plans, and their targets are kept as
 * specific gravity (SG) whatever the unit; the unit only changes what's entered and shown (#6).
 */
export type DensityUnit = 'sg' | 'oechsle' | 'brix' | 'kmw'

export const densityUnits: DensityUnit[] = ['sg', 'oechsle', 'brix', 'kmw']

/** Each unit as it's written beside a value, and as the Density analysis keeps it. */
export const densityLabels: Record<DensityUnit, string> = { sg: 'SG', oechsle: '°Oe', brix: '°Bx', kmw: '°KMW' }

/** How many decimals each unit is usually read to. */
export const densityDecimals: Record<DensityUnit, number> = { sg: 3, oechsle: 0, brix: 1, kmw: 1 }

/**
 * The unit a Density analysis's label names. Labels typed before the unit was a choice, such
 * as "Oe" or "Brix", are recognised; anything else is SG.
 */
export function densityUnitOf(label: string | null | undefined): DensityUnit {
  const plain = (label ?? '').toLowerCase().replace(/[°º.\s]/g, '')
  if (['oe', 'oechsle', 'öchsle', 'ochsle'].includes(plain)) return 'oechsle'
  if (['bx', 'brix'].includes(plain)) return 'brix'
  if (['kmw', 'babo', 'klosterneuburgermostwaage'].includes(plain)) return 'kmw'
  return 'sg'
}

/** The specific gravity of a must with this much sugar, in °Brix (the usual conversion). */
export const gravityFromBrix = (brix: number) => 1 + brix / (258.6 - (brix / 258.2) * 227.1)

/** °Brix from specific gravity: gravityFromBrix solved for the sugar. */
const brixFromGravity = (sg: number) => (258.6 * (sg - 1)) / (1 + (227.1 * (sg - 1)) / 258.2)

/** °Oechsle from °KMW by the Klosterneuburg formula, °Oe = (0.022 x + 4.54) x. */
const oechsleFromKmw = (kmw: number) => (0.022 * kmw + 4.54) * kmw

/** °KMW from °Oechsle: the Klosterneuburg formula solved for x. */
const kmwFromOechsle = (oechsle: number) => (Math.sqrt(Math.max(0, 4.54 ** 2 + 4 * 0.022 * oechsle)) - 4.54) / (2 * 0.022)

/** A specific gravity in `unit`. */
export function fromSg(sg: number, unit: DensityUnit) {
  if (unit === 'oechsle') return (sg - 1) * 1000
  if (unit === 'brix') return brixFromGravity(sg)
  if (unit === 'kmw') return kmwFromOechsle((sg - 1) * 1000)
  return sg
}

/** A value in `unit` as specific gravity. */
export function toSg(value: number, unit: DensityUnit) {
  if (unit === 'oechsle') return 1 + value / 1000
  if (unit === 'brix') return gravityFromBrix(value)
  if (unit === 'kmw') return 1 + oechsleFromKmw(value) / 1000
  return value
}

/** A number to so many decimals, without a "-0" for a dry wine a hair under 1.000. */
export function fixed(value: number, decimals: number) {
  const rounded = Number(value.toFixed(decimals))
  return (rounded === 0 ? 0 : rounded).toFixed(decimals)
}

/** A density kept as SG, as it reads in `unit`: "1.085 SG", "85 °Oe". */
export const formatDensity = (sg: number, unit: DensityUnit) => `${fixed(fromSg(sg, unit), densityDecimals[unit])} ${densityLabels[unit]}`

/**
 * How far `unit` moves for one unit of SG midway through a fermentation, at 1.050: for
 * differences such as a plan's tolerance. Exact for SG and °Oe; close for °Bx and °KMW.
 */
export const densitySlope = (unit: DensityUnit) =>
  unit === 'sg' ? 1 : unit === 'oechsle' ? 1000 : (fromSg(1.0505, unit) - fromSg(1.0495, unit)) / 0.001

/** How densities read in the messages a plan writes into a batch's history: a value, and a difference such as a tolerance. */
export interface DensityWords {
  value: (sg: number) => string
  difference: (sg: number) => string
}

/** Densities as SG, for messages written without a winery's unit at hand. */
export const sgWords: DensityWords = { value: (sg) => `${sg.toFixed(3)} SG`, difference: (sg) => `${sg.toFixed(3)} SG` }

/** The unit a must's starting sugar is entered and shown in: °Bx where density reads as SG, else the density unit. */
export const sugarUnit = (unit: DensityUnit): DensityUnit => (unit === 'sg' ? 'brix' : unit)

/** A starting sugar, kept in °Brix, as the winery reads must: "22.5 °Bx", "94 °Oe". */
export const startingSugarText = (brix: number, unit: DensityUnit) =>
  sugarUnit(unit) === 'brix' ? `${brix} °Bx` : formatDensity(gravityFromBrix(brix), sugarUnit(unit))

/** A starting sugar typed in the winery's sugar unit, as °Brix to a hundredth. */
export const sugarToBrix = (value: number, unit: DensityUnit) =>
  sugarUnit(unit) === 'brix' ? value : Math.round(fromSg(toSg(value, sugarUnit(unit)), 'brix') * 100) / 100

/** The winery's density unit, from its Density analysis. */
export const wineryDensityUnit = (definitions: Pick<AnalysisDefinition, 'id' | 'unit'>[]) =>
  densityUnitOf(definitions.find((definition) => definition.id === 'density')?.unit)

/**
 * A kept reading as it reads for its analysis: a density in the analysis's unit, anything else as
 * kept. Rounded past any decimals shown, so 85 °Oe kept as 1.085 reads 85, not 84.99999999999.
 */
export const shownReading = (definition: Pick<AnalysisDefinition, 'id' | 'unit'>, kept: number) =>
  definition.id === 'density' ? Math.round(fromSg(kept, densityUnitOf(definition.unit)) * 1e9) / 1e9 : kept

/** An entered reading as it's kept: a density as SG, anything else as entered. */
export const keptReading = (definition: Pick<AnalysisDefinition, 'id' | 'unit'>, entered: number) =>
  definition.id === 'density' ? toSg(entered, densityUnitOf(definition.unit)) : entered

/** The unit written beside an analysis's values: a density's in its usual form, such as °Oe for "Oe". */
export const readingUnit = (definition: Pick<AnalysisDefinition, 'id' | 'unit'>) =>
  definition.id === 'density' ? densityLabels[densityUnitOf(definition.unit)] : definition.unit

/**
 * What a page or form needs to show densities kept as SG in `unit`, and to read typed ones back.
 * A form keeps the scale it opened with, so a unit changed meanwhile elsewhere can't change what
 * its typed numbers mean.
 */
export function densityScale(unit: DensityUnit) {
  const decimals = densityDecimals[unit]
  const slope = densitySlope(unit)
  const differenceDecimals = unit === 'sg' ? 3 : 1
  return {
    unit,
    label: densityLabels[unit],
    decimals,
    /** One of the last digit shown, for number fields. */
    step: unit === 'sg' ? '0.001' : unit === 'oechsle' ? '1' : '0.1',
    /** A kept SG as a number in the unit, for fields and tables: "85". */
    text: (sg: number) => fixed(fromSg(sg, unit), decimals),
    /** A kept SG with its unit: "85 °Oe". */
    format: (sg: number) => `${fixed(fromSg(sg, unit), decimals)} ${densityLabels[unit]}`,
    /** A number typed in the unit, as SG. */
    toSg: (value: string | number) => toSg(Number(value), unit),
    /**
     * A field's text as SG, or NaN when it's empty. While it still reads as `kept`, `kept` itself,
     * so a form saved untouched changes nothing: °Bx and °KMW don't survive 1 decimal exactly.
     */
    read: (text: string, kept?: number | null) =>
      text.trim() === ''
        ? Number.NaN
        : kept != null && text === fixed(fromSg(kept, unit), decimals)
          ? kept
          : toSg(Number(text), unit),
    /** Differences in °Bx and °KMW, such as a plan's tolerance, are close rather than exact. */
    approximate: unit === 'brix' || unit === 'kmw',
    /** A difference in SG, such as a plan's tolerance, in the unit: "6.0" for 0.006 SG in °Oe. */
    differenceText: (sgDifference: number) => fixed(sgDifference * slope, differenceDecimals),
    /** How far a reading is from its plan, in the unit: "13.0". Exact, as it compares the two converted. */
    gap: (actual: number, expected: number) => fixed(fromSg(actual, unit) - fromSg(expected, unit), differenceDecimals),
    /** A difference typed in the unit, as SG, to a millionth. */
    differenceToSg: (value: string | number) => Math.round((Number(value) / slope) * 1e6) / 1e6,
    /** A difference field's text as SG, as `read` does for a density. */
    readDifference: (text: string, kept?: number | null) =>
      text.trim() === ''
        ? Number.NaN
        : kept != null && text === fixed(kept * slope, differenceDecimals)
          ? kept
          : Math.round((Number(text) / slope) * 1e6) / 1e6,
    /** One of the last digit of a difference, for number fields. */
    differenceStep: unit === 'sg' ? '0.001' : '0.1',
    /** For messages: "85 °Oe", and a difference such as "≈ 1.4 °Bx". */
    words: {
      value: (sg: number) => `${fixed(fromSg(sg, unit), decimals)} ${densityLabels[unit]}`,
      difference: (sg: number) => `${unit === 'brix' || unit === 'kmw' ? '≈ ' : ''}${fixed(sg * slope, differenceDecimals)} ${densityLabels[unit]}`,
    } satisfies DensityWords,
  }
}

export type DensityScale = ReturnType<typeof densityScale>
