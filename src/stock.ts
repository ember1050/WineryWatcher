import type { Batch, Cellar, Vessel } from './types'

export interface StockRow {
  vessel: Vessel
  cellarName: string
  batch?: Batch
  volumeL: number
  capacityL: number
  fillPercent: number
  freeL: number
}

export type StockGrouping = 'variety' | 'vintage' | 'category' | 'cellar'

export interface StockGroup {
  key: string
  volumeL: number
  share: number
  batchCount: number
  vesselCount: number
}

export function stockRows(
  vessels: Vessel[],
  batches: Batch[],
  cellars: Cellar[],
): StockRow[] {
  return vessels
    .map((vessel) => {
      const batch = batches.find(
        (item) => item.id === vessel.batchId && item.status === 'active',
      )
      const volumeL = batch?.currentVolumeL ?? 0
      return {
        vessel,
        cellarName:
          cellars.find((cellar) => cellar.id === vessel.cellarId)?.name ??
          'Unassigned',
        batch,
        volumeL,
        capacityL: vessel.capacityL,
        fillPercent:
          vessel.capacityL > 0
            ? Math.round((volumeL / vessel.capacityL) * 100)
            : 0,
        freeL: Math.max(0, vessel.capacityL - volumeL),
      }
    })
    .sort(
      (left, right) =>
        left.cellarName.localeCompare(right.cellarName) ||
        left.vessel.name.localeCompare(right.vessel.name, undefined, {
          numeric: true,
        }),
    )
}

export function stockTotals(rows: StockRow[]) {
  const volumeL = rows.reduce((total, row) => total + row.volumeL, 0)
  const capacityL = rows.reduce((total, row) => total + row.capacityL, 0)
  return {
    volumeL,
    capacityL,
    freeL: Math.max(0, capacityL - volumeL),
    fillPercent: capacityL > 0 ? Math.round((volumeL / capacityL) * 100) : 0,
    occupied: rows.filter((row) => row.batch).length,
    vessels: rows.length,
  }
}

export function stockGroups(
  rows: StockRow[],
  grouping: StockGrouping,
): StockGroup[] {
  const total = rows.reduce((sum, row) => sum + row.volumeL, 0)
  const groups = new Map<string, StockGroup>()
  const batchIds = new Map<string, Set<string>>()
  rows.forEach((row) => {
    if (!row.batch) return
    const key =
      grouping === 'variety'
        ? row.batch.variety
        : grouping === 'vintage'
          ? String(row.batch.productionYear)
          : grouping === 'category'
            ? row.batch.category
            : row.cellarName
    const group = groups.get(key) ?? {
      key,
      volumeL: 0,
      share: 0,
      batchCount: 0,
      vesselCount: 0,
    }
    const ids = batchIds.get(key) ?? new Set<string>()
    ids.add(row.batch.id)
    batchIds.set(key, ids)
    groups.set(key, {
      ...group,
      volumeL: group.volumeL + row.volumeL,
      vesselCount: group.vesselCount + 1,
      batchCount: ids.size,
    })
  })
  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      share: total > 0 ? group.volumeL / total : 0,
    }))
    .sort(
      (left, right) =>
        right.volumeL - left.volumeL || left.key.localeCompare(right.key),
    )
}
