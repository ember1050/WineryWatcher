import { lazy, Suspense, useEffect, useState } from 'react'
import { setActorName } from './domain/domain'
import { FullScreenMessage } from './ui/ui'
import { strings } from './strings'
import { JOIN_TOKEN_KEY } from './storage/cloud/api'
import { useLocalWinery } from './storage/useLocalWinery'
import './App.css'
import { Workspace } from './app/Workspace'
import { WelcomeScreen } from './features/welcome/WelcomeScreen'

const MODE_KEY = 'winerywatcher.mode'
/** Each history entry remembers which part of the app it showed. */
const HISTORY_KEY = 'winerywatcherMode'
const DEMO_ACTOR = 'Emma Pinnell'
const cloudConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
)
const CloudApp = lazy(() => import('./features/shared-winery/CloudApp'))

type AppMode = 'demo' | 'cloud'

/**
 * An invite link (#join=<token>) opens the shared-winery sign-in. Otherwise the
 * last choice in this browser opens, and a first visit asks (null).
 */
function startingMode(): AppMode | null {
  const match = window.location.hash.match(/^#join=([0-9a-f]{48})$/i)
  if (match) {
    sessionStorage.setItem(JOIN_TOKEN_KEY, match[1].toLowerCase())
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    if (cloudConfigured) {
      localStorage.setItem(MODE_KEY, 'cloud')
      return 'cloud'
    }
  }
  if (!cloudConfigured) return 'demo'
  const stored = localStorage.getItem(MODE_KEY)
  return stored === 'demo' || stored === 'cloud' ? stored : null
}

function initialMode(): AppMode | null {
  const mode = startingMode()
  window.history.replaceState({ ...window.history.state, [HISTORY_KEY]: mode }, '')
  return mode
}

function DemoApp({ onSignIn }: { onSignIn?: () => void }) {
  const data = useLocalWinery()
  useEffect(() => {
    setActorName(DEMO_ACTOR)
  }, [])
  return (
    <Workspace
      data={data}
      mode="demo"
      onSignIn={onSignIn}
      storagePrefix="winerywatcher.v3"
      wineryName="Juniper Ridge"
      winerySubtitle="Willamette Valley"
    />
  )
}

export default function App() {
  const [mode, setMode] = useState<AppMode | null>(initialMode)
  // Moving between the welcome screen, the demo, and shared wineries adds a
  // history step, so the browser's Back and Forward buttons move between them.
  const choose = (next: AppMode) => {
    localStorage.setItem(MODE_KEY, next)
    window.history.pushState({ ...window.history.state, [HISTORY_KEY]: next }, '')
    setMode(next)
  }
  useEffect(() => {
    const restore = (event: PopStateEvent) => {
      const state = event.state as Record<string, unknown> | null
      if (!state || !(HISTORY_KEY in state)) return
      const next = state[HISTORY_KEY] as AppMode | null
      if (next) localStorage.setItem(MODE_KEY, next)
      else localStorage.removeItem(MODE_KEY)
      setMode(next)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  if (mode === null) return <WelcomeScreen onChoose={choose} />
  if (mode === 'cloud') {
    return (
      <Suspense fallback={<FullScreenMessage title={strings.sharedWinery.opening} />}>
        <CloudApp onExitToDemo={() => choose('demo')} />
      </Suspense>
    )
  }
  return <DemoApp onSignIn={cloudConfigured ? () => choose('cloud') : undefined} />
}
