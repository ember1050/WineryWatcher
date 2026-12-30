import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, EditButton } from './Button'
import styles from './EditableList.module.css'
import { focusFirstField } from './focus'
import { List, ListItem } from './List'
import { useRowMoves } from './rowMoves'
import { MoveAnnouncement, RowHandle } from './SortableList'

/** How an owner puts a list in order: what each handle is called, what's read out, and where the new order goes. */
export interface ListMoves<T> {
  handle: (item: T) => string
  moved: (item: T, position: number, count: number) => string
  onMove: (ids: string[]) => void
}

/**
 * A list whose items are edited in place, with a form underneath to add
 * another. `form` gets no item when it's the add form, and calls `done` once
 * saved; the add form then starts over empty. Read-only, it shows only the
 * items in use, with no buttons or form. With `move`, rows can be dragged into order.
 * With `editBelow`, an item is edited in the form underneath instead, for forms too big for a row.
 * With `addButton`, the add form waits behind a button of that name, and `form` gets a `cancel` to close it.
 */
export function EditableList<T extends { id: string; name: string; active?: boolean }>({
  actions,
  addable,
  addButton,
  editBelow = false,
  editable = true,
  form,
  items,
  label,
  meta,
  move,
  scroll,
}: {
  /** Buttons after the pencil, such as the eye that takes an item out of use. */
  actions?: (item: T) => ReactNode
  /** Shows the add form; by default, when the list is editable. */
  addable?: boolean
  /** Opens the add form from a button with this name, rather than always showing it (Emma 2026-12-29). */
  addButton?: string
  /** Edits an item in the form underneath, where new ones are added, marking its row, rather than in the row. */
  editBelow?: boolean
  /** False shows the list read-only. */
  editable?: boolean
  form: (item: T | undefined, done: () => void, cancel?: () => void) => ReactNode
  items: T[]
  label: string
  meta?: (item: T) => ReactNode
  move?: ListMoves<T>
  /** False lets a short list grow rather than scroll, so a button's note above it isn't cut off. */
  scroll?: boolean
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [added, setAdded] = useState(0)
  const [adding, setAdding] = useState(false)
  const shown = editable ? items : items.filter((item) => item.active !== false)
  const movable = editable && move !== undefined && shown.length > 1
  const editing = editBelow ? shown.find((item) => item.id === editingId) : undefined
  const formRef = useRef<HTMLDivElement>(null)
  // An item opened for editing underneath comes into view, with focus in its first field.
  useEffect(() => {
    if (!editBelow || !editingId) return
    formRef.current?.scrollIntoView({ block: 'start' })
    focusFirstField(formRef.current, { preventScroll: true })
  }, [editBelow, editingId])
  // An add form opened from its button takes focus, again after each one added; closed, the button does.
  const wasAdding = useRef(false)
  useEffect(() => {
    if (!addButton) return
    if (adding) focusFirstField(formRef.current)
    else if (wasAdding.current) formRef.current?.querySelector('button')?.focus()
    wasAdding.current = adding
  }, [addButton, adding, added])
  const { announcement, dragging, listRef, moveWithKeys, startDrag } = useRowMoves<T>({
    count: shown.length,
    moved: move?.moved ?? (() => ''),
    onMove: move?.onMove ?? (() => undefined),
  })
  return (
    <>
      <List label={label} listRef={movable ? listRef : undefined} scroll={scroll}>
        {shown.map((item) =>
          item.id === editingId && !editBelow ? (
            <ListItem id={item.id} key={item.id}>
              {form(item, () => setEditingId(null))}
            </ListItem>
          ) : (
            <ListItem
              actions={
                editable && (
                  <>
                    <EditButton name={item.name} onClick={() => setEditingId(item.id)} />
                    {actions?.(item)}
                  </>
                )
              }
              current={item.id === editing?.id}
              dragging={dragging === item.id}
              id={item.id}
              key={item.id}
              leading={
                movable && (
                  <RowHandle
                    label={move.handle(item)}
                    onKeyDown={(event) => moveWithKeys(event, item)}
                    onPointerDown={(event) => startDrag(event, item.id)}
                  />
                )
              }
              meta={meta?.(item)}
              title={item.name}
            />
          ),
        )}
      </List>
      {movable && <MoveAnnouncement>{announcement}</MoveAnnouncement>}
      {((addable ?? editable) || editing) && (
        <div className={styles.add} key={editing ? `edit-${editing.id}` : `add-${added}`} ref={formRef}>
          {editing ? (
            form(editing, () => setEditingId(null))
          ) : addButton && !adding ? (
            <Button icon="plus" onClick={() => setAdding(true)}>
              {addButton}
            </Button>
          ) : (
            form(undefined, () => setAdded((count) => count + 1), addButton ? () => setAdding(false) : undefined)
          )}
        </div>
      )}
    </>
  )
}
