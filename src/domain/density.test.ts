import { describe, expect, it } from 'vitest'
import { densityScale, densitySlope, densityUnitOf, densityUnits, formatDensity, fromSg, keptReading, readingUnit, shownReading, toSg } from './density'

describe('density units', () => {
  it('converts °Oechsle exactly, including a dry wine below 0', () => {
    expect(fromSg(1.085, 'oechsle')).toBeCloseTo(85, 9)
    expect(toSg(85, 'oechsle')).toBeCloseTo(1.085, 12)
    expect(fromSg(0.996, 'oechsle')).toBeCloseTo(-4, 9)
  })

  it('matches published °KMW and °Brix values', () => {
    // 52 °Oe is about 10.9 °KMW (10.88); 20 °KMW is (0.022 × 20 + 4.54) × 20 = 99.6 °Oe.
    expect(fromSg(1.052, 'kmw')).toBeCloseTo(10.9, 1)
    expect(toSg(20, 'kmw')).toBeCloseTo(1.0996, 4)
    // 22 °Bx is about 1.092 SG.
    expect(toSg(22, 'brix')).toBeCloseTo(1.092, 3)
    expect(fromSg(1.092, 'brix')).toBeCloseTo(22, 1)
  })

  it('comes back to the same SG from every unit, from dry wine to sweet must', () => {
    for (const unit of densityUnits) {
      for (const sg of [0.99, 1, 1.05, 1.12]) expect(toSg(fromSg(sg, unit), unit)).toBeCloseTo(sg, 10)
    }
    expect([densitySlope('sg'), densitySlope('oechsle')]).toEqual([expect.closeTo(1, 9), expect.closeTo(1000, 6)])
  })

  it('reads the unit from labels typed before it was a choice', () => {
    const labels = ['Oe', '°Oe', 'Oechsle', '°Öchsle', 'Bx', '°Brix', 'KMW', 'Babo', 'SG', 'g/mL', '']
    expect(labels.map(densityUnitOf)).toEqual(['oechsle', 'oechsle', 'oechsle', 'oechsle', 'brix', 'brix', 'kmw', 'kmw', 'sg', 'sg', 'sg'])
  })

  it('shows and keeps only densities converted, and never "-0"', () => {
    const density = { id: 'density' as const, unit: '°Oe' }
    expect(shownReading(density, 1.085)).toBeCloseTo(85, 9)
    expect(keptReading(density, 85)).toBeCloseTo(1.085, 12)
    expect([shownReading({ id: 'ph', unit: 'pH' }, 3.4), keptReading({ id: 'ph', unit: 'pH' }, 3.4)]).toEqual([3.4, 3.4])
    expect([formatDensity(1.085, 'oechsle'), formatDensity(1.085, 'sg'), formatDensity(0.9996, 'oechsle')]).toEqual(['85 °Oe', '1.085 SG', '0 °Oe'])
    expect([readingUnit({ id: 'density', unit: 'Oe' }), readingUnit({ id: 'ph', unit: 'pH' })]).toEqual(['°Oe', 'pH'])
  })

  it('gives forms a scale for values and for differences such as a plan tolerance', () => {
    const oechsle = densityScale('oechsle')
    expect([oechsle.text(1.085), oechsle.format(0.995), oechsle.toSg('85'), oechsle.step]).toEqual(['85', '-5 °Oe', 1.085, '1'])
    expect([oechsle.differenceText(0.006), oechsle.differenceToSg('6'), oechsle.approximate]).toEqual(['6.0', 0.006, false])
    const brix = densityScale('brix')
    expect(brix.approximate).toBe(true)
    // Shown to a tenth of a °Bx, about 0.0004 SG, so it comes back within that.
    expect(brix.differenceToSg(brix.differenceText(0.006))).toBeCloseTo(0.006, 3)
  })

  it('saves a field left as it was exactly, though °Bx and °KMW round it', () => {
    for (const unit of densityUnits) {
      const scale = densityScale(unit)
      for (const sg of [0.995, 1.065, 1.085]) expect(scale.read(scale.text(sg), sg)).toBe(sg)
      expect(scale.readDifference(scale.differenceText(0.006), 0.006)).toBe(0.006)
      expect([scale.read('', 1.085), scale.readDifference(' ', 0.006)]).toEqual([Number.NaN, Number.NaN])
    }
    const brix = densityScale('brix')
    expect(brix.read('21.0', 1.085)).toBe(toSg(21, 'brix'))
    expect([densityScale('oechsle').words.value(1.085), brix.words.difference(0.006)]).toEqual(['85 °Oe', '≈ 1.4 °Bx'])
  })
})
