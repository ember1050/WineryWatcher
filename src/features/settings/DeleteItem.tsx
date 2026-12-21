import { strings } from '../../strings'
import { canDeleteItem, deleteSetupItem, type Switchable } from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'

const c = strings.common

/** Deletes a setup item nothing uses. One in use can only be hidden, so it gets no button. */
export function DeleteItem({ collection, item }: { collection: Switchable; item: { id: string; name: string } }) {
  const { state } = useWinery().data
  const remove = useCommand(deleteSetupItem)
  if (!canDeleteItem(state, collection, item.id)) return null
  const copied = collection === 'planTemplates' ? 'plans' : collection === 'workOrderTemplates' ? 'work orders' : undefined
  return (
    <Button
      aria-label={c.deleteItem(item.name)}
      onClick={() => window.confirm(strings.settings.items.confirmDelete(item.name, copied)) && remove.run({ collection, id: item.id })}
      size="small"
      variant="danger"
    >
      {c.delete}
    </Button>
  )
}
