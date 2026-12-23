import { proposeRackVolumes, shareRackVolumes } from '../../domain/domain'
import type { Vessel } from '../../domain/types'

/** A tank an operation puts wine in. A volume someone typed is kept; the others share out what's left. */
export type TankRow = { key: string; vesselId: string; volumeL: string; typed: boolean; confirmClean: boolean }

/** A row for a tank, with a volume someone gave, or one to be proposed. */
export const tankRow = (vessel: Vessel | undefined, volumeL?: number, confirmClean?: boolean): TankRow => ({
  key: crypto.randomUUID(),
  vesselId: vessel?.id ?? '',
  volumeL: volumeL === undefined ? '' : String(volumeL),
  typed: volumeL !== undefined,
  confirmClean: confirmClean ?? vessel?.cleanliness === 'clean',
})

/**
 * Fills in the volumes nobody typed from what's left of `volumeL` after the
 * typed ones: in order, each up to its tank's capacity, or shared out when a
 * tank would get none (shareRackVolumes).
 */
export function proposeRows(rows: TankRow[], volumeL: number, vessels: Vessel[]) {
  const typed = rows.reduce((sum, row) => sum + (row.typed ? Number(row.volumeL) || 0 : 0), 0)
  const open = rows.filter((row) => !row.typed)
  const volumes = shareRackVolumes(
    volumeL - typed,
    open.map((row) => vessels.find((vessel) => vessel.id === row.vesselId)?.capacityL ?? 0),
  )
  return rows.map((row) => (row.typed ? row : { ...row, volumeL: String(volumes[open.indexOf(row)]) }))
}

/** The wine the rows take, in liters. */
export const rowsVolume = (rows: TankRow[]) => rows.reduce((sum, row) => sum + (Number(row.volumeL) || 0), 0)

/** Rows for tanks chosen together: those the wine reaches filling them in order, each up to its capacity. */
export function reachedRows(rows: TankRow[], volumeL: number, vessels: Vessel[]) {
  const volumes = proposeRackVolumes(
    volumeL,
    rows.map((row) => vessels.find((vessel) => vessel.id === row.vesselId)?.capacityL ?? 0),
  )
  return rows.filter((_, index) => volumes[index] > 0)
}
