import { describe, expect, it } from 'vitest'
import { launchDestination } from './launchLinks'

const app = 'https://app.winerywatcher.workers.dev/'
const here = { origin: 'https://app.winerywatcher.workers.dev', hash: '#/wineries/w1/batches' }

describe('links into the running app', () => {
  it("take its window to the link's page", () => {
    expect(launchDestination(`${app}#join=abc`, here, app)).toBe('#join=abc')
  })

  it('leave the window as it is for the app itself, a page it shows, or the link it opened at', () => {
    expect(launchDestination(app, here, `${app}#/demo`)).toBeNull()
    expect(launchDestination(`${app}#/wineries/w1/batches`, here, app)).toBeNull()
    expect(launchDestination(`${app}#join=abc`, here, `${app}#join=abc`)).toBeNull()
  })
})
