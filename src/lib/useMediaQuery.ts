import { useCallback, useSyncExternalStore } from 'react'

/** The phone layout in App.css, where the sidebar gives way to the bar at the bottom. */
export const phoneLayout = '(max-width: 640px)'

/** Whether a CSS media query matches; the component re-renders when that changes. */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}
