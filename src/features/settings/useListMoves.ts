import { strings } from '../../strings'
import { moveItems, type OrderedList } from '../../systems/definitions'
import { useCommand } from '../../systems/winery'
import type { ListMoves } from '../../ui/EditableList'

const s = strings.settings

/** Lets an owner drag a setup list into the order every menu offering it follows. */
export function useListMoves(collection: OrderedList): ListMoves<{ id: string; name: string }> {
  const move = useCommand(moveItems)
  return {
    handle: (item) => s.forms.drag(item.name),
    moved: (item, position, count) => s.forms.moved(item.name, position, count),
    onMove: (ids) => {
      move.run({ collection, ids })
    },
  }
}
