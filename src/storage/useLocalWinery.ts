import { useEffect, useMemo, useRef, useState, type SetStateAction } from 'react'
import {
  collections,
  sampleWineryState,
  type WineryData,
  type WinerySetters,
  type WineryState,
} from './wineryData'

const key = (name: string) => `winerywatcher.v3.${name}`

/** Reads each collection saved in this browser; anything missing comes from the sample winery. */
function loadState(): WineryState {
  const state = sampleWineryState()
  for (const spec of collections) {
    try {
      const stored = window.localStorage.getItem(key(spec.storage))
      if (stored) (state as unknown as Record<string, unknown>)[spec.key] = JSON.parse(stored)
    } catch {
      // A damaged entry keeps the sample data.
    }
  }
  return state
}

/** The demo winery, saved only in this browser. */
export function useLocalWinery(): WineryData {
  const [state, setState] = useState(loadState)
  const saved = useRef<WineryState | null>(null)

  // Writes only the collections that changed since the last save.
  useEffect(() => {
    for (const spec of collections) {
      if (saved.current?.[spec.key] !== state[spec.key]) {
        window.localStorage.setItem(key(spec.storage), JSON.stringify(state[spec.key]))
      }
    }
    saved.current = state
  }, [state])

  const set = useMemo(() => {
    const setters: Record<string, (action: SetStateAction<unknown>) => void> = {}
    for (const spec of collections) {
      setters[spec.key] = (action) =>
        setState((previous) => {
          const current = previous[spec.key]
          const next =
            typeof action === 'function' ? (action as (value: unknown) => unknown)(current) : action
          return next === current ? previous : { ...previous, [spec.key]: next }
        })
    }
    return setters as unknown as WinerySetters
  }, [])

  return { state, set, replaceAll: setState }
}
