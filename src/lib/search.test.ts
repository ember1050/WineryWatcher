import { describe, expect, it } from 'vitest'
import { fold, matchesWords, sameAs, search, searchWords, withinOneEdit } from './search'

describe('soft search', () => {
  it('reads ä, ö, ü, ß, and accents as plain letters, in any case', () => {
    expect(fold('Müller Straße ÖKO Rosé')).toBe('muller strasse oko rose')
    expect(matchesWords('Weingut Müller', searchWords('muller'))).toBe(true)
    expect(matchesWords('Weingut Muller', searchWords('Müller'))).toBe(true)
    expect(matchesWords('Hauptstraße 4', searchWords('strasse'))).toBe(true)
  })

  it('finds every word, in any order, anywhere in the text', () => {
    expect(matchesWords('Pinot Noir 2026-PN-006', searchWords('noir pinot'))).toBe(true)
    expect(matchesWords('Pinot Noir 2026-PN-006', searchWords('pn-006 pin'))).toBe(true)
    expect(matchesWords('Pinot Noir', searchWords('pinot blanc'))).toBe(false)
  })

  it('forgives one letter wrong, missing, added, or swapped, only when asked for close matches', () => {
    expect(withinOneEdit('pinto', 'pinot')).toBe(true)
    expect(withinOneEdit('chardonay', 'chardonnay')).toBe(true)
    expect(withinOneEdit('rieslingg', 'riesling')).toBe(true)
    expect(withinOneEdit('rieslinx', 'riesling')).toBe(true)
    expect(withinOneEdit('reisling', 'riesling')).toBe(true)
    expect(withinOneEdit('rasling', 'riesling')).toBe(false)
    expect(matchesWords('Pinot Noir', searchWords('pinto'))).toBe(false)
    expect(matchesWords('Pinot Noir', searchWords('pinto'), true)).toBe(true)
    // The start of a word, a letter off, as when someone is still typing it.
    expect(matchesWords('Chardonnay', searchWords('chrad'), true)).toBe(true)
  })

  it('never forgives codes, numbers, or short words, where one letter is another record', () => {
    expect(matchesWords('A02', searchWords('A01'), true)).toBe(false)
    expect(matchesWords('2026-PN-007', searchWords('2026-PN-006'), true)).toBe(false)
    expect(matchesWords('Red', searchWords('rad'), true)).toBe(false)
  })

  it('finds the option a new name seems to repeat, in any case, order, or punctuation, or a letter off', () => {
    const named = (...names: string[]) => names.map((name) => ({ name }))
    const options = named('Neutral', 'Rosé', 'Stainless steel', 'French oak', 'Oak', 'Tank 1', 'Red')
    const meant = (name: string) => sameAs(name, options)?.name
    expect(['neutral', 'Rose', 'stainless-steel', 'oak french', 'Nuetral', 'Oaks'].map(meant)).toEqual([
      'Neutral',
      'Rosé',
      'Stainless steel',
      'French oak',
      'Neutral',
      'Oak',
    ])
    expect(['Rad', 'Tank 2', 'American oak', '  '].map(meant)).toEqual([undefined, undefined, undefined, undefined])
    expect(sameAs('Oak', named('Oaks', 'Oak'))?.name).toBe('Oak')
  })

  it('shows close matches only when nothing matches exactly, and says so', () => {
    const wines = ['Pinot Noir', 'Pinot Blanc', 'Riesling']
    expect(search(wines, (wine) => wine, 'pinot')).toEqual({ found: ['Pinot Noir', 'Pinot Blanc'], close: false })
    expect(search(wines, (wine) => wine, 'reisling')).toEqual({ found: ['Riesling'], close: true })
    expect(search(wines, (wine) => wine, 'A01')).toEqual({ found: [], close: false })
    expect(search(wines, (wine) => wine, '  ')).toEqual({ found: wines, close: false })
  })
})
