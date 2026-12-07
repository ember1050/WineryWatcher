import { describe, expect, it } from 'vitest'
import { parsePlace, screenHash, wineryBase, type Screen } from './places'

describe('places', () => {
  it('reads the welcome screen, the demo, and shared wineries from the address', () => {
    expect(parsePlace('')).toEqual({ kind: 'welcome' })
    expect(parsePlace('#/')).toEqual({ kind: 'welcome' })
    expect(parsePlace('#/demo')).toEqual({ kind: 'demo', screen: { view: 'cellar' } })
    expect(parsePlace('#/demo/batches/b-1')).toEqual({ kind: 'demo', screen: { view: 'batches', item: 'b-1' } })
    expect(parsePlace('#/wineries')).toEqual({ kind: 'wineries', screen: { view: 'cellar' } })
    expect(parsePlace('#/wineries/abc/settings/team')).toEqual({
      kind: 'wineries',
      wineryId: 'abc',
      screen: { view: 'settings', item: 'team' },
    })
  })

  it('writes addresses that read back as the same screen', () => {
    const screens: Screen[] = [
      { view: 'cellar' },
      { view: 'cellar', item: 'cellar north' },
      { view: 'vessels', item: 'stock' },
      { view: 'batches', item: 'b/1' },
      { view: 'settings', item: 'team' },
    ]
    for (const screen of screens) {
      expect(parsePlace(screenHash(wineryBase('w 1'), screen))).toEqual({ kind: 'wineries', wineryId: 'w 1', screen })
    }
    expect(screenHash('#/demo', { view: 'cellar' })).toBe('#/demo')
  })

  it('opens the cellar map for an unknown screen and recognizes invite links', () => {
    expect(parsePlace('#/demo/nowhere/x')).toEqual({ kind: 'demo', screen: { view: 'cellar' } })
    expect(parsePlace(`#join=${'A'.repeat(48)}`)).toEqual({ kind: 'join', token: 'a'.repeat(48) })
  })
})
