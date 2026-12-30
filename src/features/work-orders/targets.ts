import { strings } from '../../strings'

/** How many are chosen, and of what: one or several, tanks too or only wines. */
export interface Choosing {
  one?: boolean
  winesOnly?: boolean
}

/** What the button and the window choosing them say. */
export function chooseText({ one = false, winesOnly = false }: Choosing) {
  const c = strings.workOrders.targets.choose
  return one ? (winesOnly ? c.wine : c.one) : winesOnly ? c.wines : c.any
}
