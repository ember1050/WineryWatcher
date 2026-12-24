import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'

/**
 * Moving a list's rows: drag one by its handle, or focus the handle and use
 * the up and down arrow keys. Each row carries its id as `data-id`, and
 * `onMove` gets the ids in their new order. `announcement` is what to read
 * out after a move by keys.
 */
export function useRowMoves<T extends { id: string }>({
  count,
  moved,
  onMove,
}: {
  count: number
  /** Read out after the arrow keys move a row, such as "pH is 2 of 4." */
  moved: (item: T, position: number, count: number) => string
  onMove: (ids: string[]) => void
}) {
  const list = useRef<HTMLElement | null>(null)
  const listRef = useCallback((node: HTMLElement | null) => {
    list.current = node
  }, [])
  // A drag outlives the render it started in, so it calls the latest onMove.
  const onMoveRef = useRef(onMove)
  useEffect(() => {
    onMoveRef.current = onMove
  })
  const [dragging, setDragging] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  /** The rows' ids in the order they're shown. */
  const shownIds = () => [...(list.current?.children ?? [])].map((row) => (row as HTMLElement).dataset.id ?? '')

  const place = (id: string, index: number) => {
    const others = shownIds().filter((rowId) => rowId !== id)
    if (index < 0 || index > others.length || shownIds().indexOf(id) === index) return false
    others.splice(index, 0, id)
    onMoveRef.current(others)
    return true
  }

  // Window listeners follow the pointer even as rows move under it, which ends a pointer capture.
  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0) return
    event.preventDefault()
    setDragging(id)
    // The row goes before the first other row whose middle is below the pointer.
    const follow = (move: PointerEvent) => {
      const rows = [...(list.current?.children ?? [])].filter((row) => (row as HTMLElement).dataset.id !== id)
      const below = rows.findIndex((row) => {
        const box = row.getBoundingClientRect()
        return move.clientY < box.top + box.height / 2
      })
      place(id, below < 0 ? rows.length : below)
    }
    const stop = () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      setDragging(null)
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  const moveWithKeys = (event: KeyboardEvent<HTMLButtonElement>, item: T) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!by) return
    event.preventDefault()
    const index = shownIds().indexOf(item.id) + by
    if (place(item.id, index)) setAnnouncement(moved(item, index + 1, count))
  }

  return { announcement, dragging, listRef, moveWithKeys, startDrag }
}
