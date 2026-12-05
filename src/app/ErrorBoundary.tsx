import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportAppError } from './errorReporting'
import { FullScreenMessage } from '../ui/ui'

const DEMO_PREFIX = 'winerywatcher.v3.'

function resetDemo() {
  Object.keys(localStorage)
    .filter((key) => key.startsWith(DEMO_PREFIX))
    .forEach((key) => localStorage.removeItem(key))
  window.location.reload()
}

/** Replaces a blank page after a rendering failure with a way back. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportAppError(error, {
      source: 'render',
      componentStack: info.componentStack?.slice(0, 4000),
    })
  }

  render() {
    if (!this.state.failed) return this.props.children
    const demo = localStorage.getItem('winerywatcher.mode') !== 'cloud'
    return (
      <FullScreenMessage role="alert" title="Something went wrong">
        <p>
          {demo
            ? 'If reloading doesn’t help, reset the demo to its sample records.'
            : 'Records that were already saved are safe. Reload to keep working.'}
        </p>
        <div className="full-screen-actions">
          <button className="primary-button" onClick={() => window.location.reload()} type="button">
            Reload
          </button>
          {demo && (
            <button className="secondary-button" onClick={resetDemo} type="button">
              Reset the demo
            </button>
          )}
        </div>
      </FullScreenMessage>
    )
  }
}
