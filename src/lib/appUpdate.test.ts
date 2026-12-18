import { describe, expect, it } from 'vitest'
import { entryScript } from './appUpdate'

describe('entryScript', () => {
  it("finds the page's module script, whatever its attributes and the preloads before it", () => {
    const built = `<link rel="modulepreload" crossorigin href="./assets/index-Chunk123.js">
      <script type="module" crossorigin src="./assets/index-CPCxgHSs.js"></script>`
    expect(entryScript(built)).toBe('index-CPCxgHSs.js')
    expect(entryScript(`<script src="/assets/index-B2.js" type="module"></script>`)).toBe('index-B2.js')
    expect(entryScript(`<script src="/legacy.js"></script><p>No module</p>`)).toBeNull()
  })
})
