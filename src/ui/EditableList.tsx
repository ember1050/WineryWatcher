import { useState, type ReactNode } from 'react'
import { strings } from '../strings'
import { Button } from './Button'
import styles from './EditableList.module.css'
import { List, ListItem } from './List'

/**
 * A list whose items are edited in place, with a form underneath to add
 * another. `form` gets no item when it's the add form, and calls `done` once
 * saved; the add form then starts over empty. Read-only, it shows only the
 * items in use, with no buttons or form.
 */
export function EditableList<T extends { id: string; name: string; active?: boolean }>({
  actions,
  addable,
  editable = true,
  form,
  items,
  label,
  meta,
}: {
  /** Buttons after Edit, such as Disable. */
  actions?: (item: T) => ReactNode
  /** Shows the add form; by default, when the list is editable. */
  addable?: boolean
  /** False shows the list read-only. */
  editable?: boolean
  form: (item: T | undefined, done: () => void) => ReactNode
  items: T[]
  label: string
  meta?: (item: T) => ReactNode
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [added, setAdded] = useState(0)
  return (
    <>
      <List label={label}>
        {(editable ? items : items.filter((item) => item.active !== false)).map((item) =>
          item.id === editingId ? (
            <ListItem key={item.id}>{form(item, () => setEditingId(null))}</ListItem>
          ) : (
            <ListItem
              actions={
                editable && (
                  <>
                    <Button aria-label={strings.common.editItem(item.name)} onClick={() => setEditingId(item.id)} size="small">
                      {strings.common.edit}
                    </Button>
                    {actions?.(item)}
                  </>
                )
              }
              key={item.id}
              meta={meta?.(item)}
              title={item.name}
            />
          ),
        )}
      </List>
      {(addable ?? editable) && (
        <div className={styles.add} key={added}>
          {form(undefined, () => setAdded((count) => count + 1))}
        </div>
      )}
    </>
  )
}
