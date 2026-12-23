import { lazy, Suspense, useEffect, useState } from 'react'
import { setActorName } from './domain/domain'
import { FullScreenMessage } from './ui/ui'
import { strings } from './strings'
import { JOIN_TOKEN_KEY } from './storage/cloud/api'
import { useLocalWinery } from './storage/useLocalWinery'
import { go, useHash } from './lib/hashRoute'
import { markChangesSeen } from './lib/changes'
import './App.css'
import { demoBase, parsePlace, screensFor, wineriesBase, type Screen } from './app/places'
import { Workspace } from './app/Workspace'
import { WelcomeScreen } from './features/welcome/WelcomeScreen'

/** Where this browser was last: the demo or the shared wineries. */
const MODE_KEY = 'winerywatcher.mode'
const DEMO_ACTOR = 'Emma Pinnell'
const cloudConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
)
const CloudApp = lazy(() => import('./features/shared-winery/CloudApp'))

/**
 * Settles the address the app opened at. An invite link (#join=<token>) opens
 * the shared-winery sign-in. With no address, the app goes where this browser
 * was last, and a first visit stays on the welcome screen.
 */
function settleAddress() {
  const place = parsePlace(window.location.hash)
  if (place.kind === 'join') {
    sessionStorage.setItem(JOIN_TOKEN_KEY, place.token)
    go(cloudConfigured ? wineriesBase : demoBase, { replace: true })
  } else if (!cloudConfigured && place.kind !== 'demo') {
    go(demoBase, { replace: true })
  } else if (place.kind === 'welcome') {
    const last = localStorage.getItem(MODE_KEY)
    if (last === 'demo') go(demoBase, { replace: true })
    if (last === 'cloud') go(wineriesBase, { replace: true, resume: true })
  }
}

/**
 * A browser that has kept nothing here but which part of the app it chose is
 * new, so it starts with nothing to hear about; one that has been here before,
 * with a winery or a sign-in kept, hears what changed since it last looked.
 */
function settleChanges() {
  if (Object.keys(localStorage).every((key) => key === MODE_KEY)) markChangesSeen()
}

const demoScreens = screensFor(demoBase)

function DemoApp({ onSignIn, screen }: { onSignIn?: () => void; screen: Screen }) {
  const { refreshed, ...data } = useLocalWinery()
  useEffect(() => {
    setActorName(DEMO_ACTOR)
  }, [])
  return (
    <Workspace
      data={data}
      mode="demo"
      onSignIn={onSignIn}
      screen={screen}
      screens={demoScreens}
      startNotice={refreshed ? strings.demoBanner.refreshed : undefined}
      storagePrefix="winerywatcher.v3"
      wineryName="Juniper Ridge"
      winerySubtitle="Willamette Valley"
    />
  )
}

/** Moving to the shared wineries from elsewhere opens the last winery used, if any. */
const openWineries = () => go(wineriesBase, { resume: true })

export default function App() {
  // Before the first render, so the screen matches the settled address.
  useState(settleChanges)
  useState(settleAddress)
  const place = parsePlace(useHash())

  // Every place is an address, so Back and Forward move between the welcome
  // screen, the demo, the shared wineries, and their screens.
  useEffect(() => {
    if (place.kind === 'join') settleAddress()
    else if (place.kind === 'welcome') localStorage.removeItem(MODE_KEY)
    else localStorage.setItem(MODE_KEY, place.kind === 'demo' ? 'demo' : 'cloud')
  }, [place.kind])

  if (place.kind === 'welcome') {
    return <WelcomeScreen onChoose={(mode) => (mode === 'demo' ? go(demoBase) : openWineries())} />
  }
  if (place.kind === 'wineries') {
    return (
      <Suspense fallback={<FullScreenMessage title={strings.sharedWinery.opening} />}>
        <CloudApp onExitToDemo={() => go(demoBase)} screen={place.screen} wineryId={place.wineryId} />
      </Suspense>
    )
  }
  if (place.kind === 'demo') {
    return <DemoApp onSignIn={cloudConfigured ? openWineries : undefined} screen={place.screen} />
  }
  return <FullScreenMessage title={strings.sharedWinery.opening} />
}
