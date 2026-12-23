import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

/** State kept on this device under `key`. The first value can be worked out once, by a function. */
export function usePersistentState<T>(
  key: string,
  initialValue: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    const initial = () => (typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue)
    try {
      const stored = window.localStorage.getItem(key)
      return stored ? (JSON.parse(stored) as T) : initial()
    } catch {
      return initial()
    }
  })

  useEffect(() => {
    window.localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])

  return [value, setValue]
}
