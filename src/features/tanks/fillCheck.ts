import type { Vessel } from '../../domain/types'
import { strings } from '../../strings'

/** An empty tank's state where wine could go in. Callers name the clean state, such as ready or empty. */
export const emptyTankState = (vessel: Vessel, clean: string) =>
  vessel.cleanliness === 'clean' ? clean : strings.tanks.cleanlinessOptions[vessel.cleanliness].toLocaleLowerCase()

/** The check before filling a tank that isn't clean. A barrel in storage is drained and rinsed rather than cleaned. */
export const fillCheck = (vessel: Vessel | undefined, cleaning: string) =>
  vessel?.cleanliness === 'stored' ? strings.barrels.rinse(vessel.name) : cleaning

/** Clean tanks first, then barrels in storage, which only need a rinse. */
export const fillOrder = (vessel: Vessel) =>
  vessel.cleanliness === 'clean' ? 0 : vessel.cleanliness === 'stored' ? 1 : 2
