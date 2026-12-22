import { sourceList } from '../../domain/fields'
import type { FieldDefinition } from '../../domain/types'
import { saveListItem } from '../../systems/definitions'
import { useCommand, useWinery } from '../../systems/winery'

/**
 * Adds options on the spot to the winery's own lists, for those who may add
 * them. `adder` gives a choice field's way to add one, returning its id.
 */
export function useOptionAdder() {
  const { can } = useWinery()
  const command = useCommand(saveListItem)
  const adder = (field: FieldDefinition) => {
    const listId = sourceList(field.source)
    if (!listId || !can.add('listItems')) return undefined
    return (name: string) => {
      const id = crypto.randomUUID()
      return command.run({ listId, name, newId: id }) ? id : null
    }
  }
  return { adder, error: command.error }
}
