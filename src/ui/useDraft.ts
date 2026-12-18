import { useState, type ChangeEvent } from 'react'

/**
 * Form values kept as text until submitted. `bind(key)` wires an input, select, or text area to one
 * of them; `setDraft` changes several at once, such as converting values when a unit changes.
 */
export function useDraft<T extends Record<string, string>>(initial: T) {
  const [draft, setDraft] = useState(initial)
  const bind = (key: keyof T) => ({
    value: draft[key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setDraft((current) => ({ ...current, [key]: event.target.value })),
  })
  return [draft, bind, setDraft] as const
}
