import { useState } from 'react'
import { barrelStorage, isBarrel, type BarrelStorage } from '../../domain/barrels'
import { checksDue, isFermenting } from '../../domain/checks'
import { formatDate, formatVolume, getVesselState, openCleaningOrder, vesselLabel, winerySettings, winesIn } from '../../domain/domain'
import type { BarrelCare, Batch, Vessel, VesselState } from '../../domain/types'
import { strings } from '../../strings'
import { batchLabel } from '../../systems/fields'
import { useDensityScale, useTankSections, useWinery, type Permissions } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { DataTable, type Column } from '../../ui/DataTable'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import { Icon } from '../../ui/ui'
import { storageText } from '../barrels/storageText'
import { batchColumns } from '../batches/batchColumns'
import { search } from '../../lib/search'
import { TankHistoryDialog } from './TankHistoryDialog'
import styles from './VesselsView.module.css'

const l = strings.tanks.list
const c = strings.tanks.columns
const r = strings.tanks.remove.list

type TankRow = { vessel: Vessel; batch?: Batch; state: VesselState; storage: BarrelStorage | null }

/** The register of tanks in use, and under it any archived ones with their history. */
export function VesselsView({
  archived,
  batches,
  can,
  now,
  onAddVessel,
  onCare,
  onCompare,
  onEditVessel,
  onMarkClean,
  onNewWorkOrders,
  onOpenBatch,
  onOpenVessel,
  onOrderCleaning,
  onRestore,
  vessels,
}: {
  /** Tanks put away, listed under the register with their history. */
  archived: Vessel[]
  batches: Batch[]
  can: Permissions
  now: number
  onAddVessel: () => void
  /** Burns sulfur in the chosen empty barrels, or fills or tops up their holding water. */
  onCare?: (vesselIds: string[], kind: BarrelCare) => void
  /** Compares the wines in the chosen tanks on one chart. */
  onCompare: (batchIds: string[]) => void
  onEditVessel: (vesselId: string) => void
  onOpenBatch: (batchId: string) => void
  /** Records the tanks as cleaned now. */
  onMarkClean: (vesselIds: string[]) => void
  /** One work order for each chosen tank; members who can edit only. */
  onNewWorkOrders?: (vesselIds: string[]) => void
  onOpenVessel: (vessel: Vessel) => void
  /** A Cleaning order for a tank that needs cleaning, or its open one (Emma 2026-12-29). */
  onOrderCleaning?: (vesselId: string) => void
  /** Owners: opens an archived tank to put it back in use. */
  onRestore?: (vesselId: string) => void
  vessels: Vessel[]
}) {
  const winery = useWinery().data.state
  const { cellars, fermentationPlans, sanitationRecords, settings, workOrders } = winery
  const cl = strings.tanks.cleaning
  // Empty and needing cleaning; a barrel in storage only needs a rinse, asked for when it's filled.
  const dirty = (vessel: Vessel) => !vessel.batchId && vessel.cleanliness !== 'clean' && vessel.cleanliness !== 'stored'
  // A tank's open Cleaning order opens instead of another being made.
  const orderLabel = (vesselId: string) => {
    const open = openCleaningOrder(vesselId, workOrders)
    return open ? cl.open(open.code) : cl.order
  }
  const care = winerySettings(settings)
  const due = new Set(checksDue(batches, fermentationPlans, care, now).map((batch) => batch.id))
  const density = useDensityScale()
  const sections = useTankSections()
  const [query, setQuery] = useState('')
  const [historyVessel, setHistoryVessel] = useState<Vessel | null>(null)
  const allRows: TankRow[] = vessels.map((vessel) => ({
    vessel,
    batch: batches.find((item) => item.id === vessel.batchId),
    state: getVesselState(vessel, batches),
    storage: barrelStorage(vessel, sanitationRecords, care, now),
  }))
  // Every word in any order; a letter off only when nothing matches exactly (lib/search.ts).
  const { found: rows, close } = search(
    allRows,
    ({ vessel, batch }) => `${vessel.name} ${sections.get(vessel.id)?.name ?? ''} ${batch?.number ?? ''} ${batch?.variety ?? ''}`,
    query,
  )
  const columns: Column<TankRow>[] = [
    {
      id: 'tank',
      label: c.tank,
      value: ({ vessel }) => vesselLabel(vessel),
      render: ({ state, vessel }) => (
        <div className="table-primary">
          <span className={`mini-vessel ${state}`} />
          <div>
            <strong>{vesselLabel(vessel)}</strong>
            <span>{sections.get(vessel.id)?.name}</span>
          </div>
        </div>
      ),
    },
    { id: 'prefix', label: c.prefix, value: ({ vessel }) => vessel.prefix, hidden: true },
    {
      id: 'status',
      label: c.status,
      value: ({ state }) => strings.map.states[state],
      render: ({ state, vessel }) => (
        <>
          <span className={`status-pill ${state}`}>
            <span />
            {strings.map.states[state]}
          </span>
          {can.edit && dirty(vessel) && (
            <span className={styles.cleanActions}>
              <Button
                aria-label={l.markClean(vessel.name)}
                icon="spark"
                onClick={(event) => {
                  // The row opens the tank; this only records the cleaning.
                  event.stopPropagation()
                  onMarkClean([vessel.id])
                }}
                size="small"
                variant="ghost"
              >
                {cl.mark}
              </Button>
              {onOrderCleaning && (
                <Button
                  aria-label={cl.orderFor(vessel.name)}
                  icon="clipboard"
                  onClick={(event) => {
                    event.stopPropagation()
                    onOrderCleaning(vessel.id)
                  }}
                  size="small"
                  variant="ghost"
                >
                  {orderLabel(vessel.id)}
                </Button>
              )}
            </span>
          )}
        </>
      ),
      filter: 'choice',
    },
    { id: 'batch', label: c.batch, value: ({ batch }) => batch?.number },
    {
      id: 'check',
      label: strings.checks.column,
      // Due, or checked within the winery's interval, while its wine ferments (Emma 2026-12-28).
      value: ({ batch }) =>
        !batch ? undefined : due.has(batch.id) ? strings.checks.states.due : isFermenting(batch, batches, fermentationPlans, care.dryAtSg) ? strings.checks.states.checked : undefined,
      filter: 'choice',
    },
    { id: 'category', label: batchLabel(care, 'category'), value: ({ batch }) => batch?.category, filter: 'choice' },
    { id: 'variety', label: batchLabel(care, 'variety'), value: ({ batch }) => batch?.variety, filter: 'choice' },
    // The batch's grade, density, and the winery's own fields, there to choose (#13).
    ...batchColumns(({ batch }: TankRow) => batch, { density, hidden: true, lists: winery, settings: care }),
    {
      id: 'volume',
      label: c.volume,
      // A tank's volume is its size, so sorting and filtering go by capacity; the cell also shows the wine in it.
      value: ({ vessel }) => vessel.capacityL,
      render: ({ batch, vessel }) => c.volumeOf(formatVolume(batch?.currentVolumeL ?? 0), formatVolume(vessel.capacityL)),
    },
    // Keeps the id of the capacity column it replaced, so people's column choices carry over.
    { id: 'capacity', label: c.wine, value: ({ batch }) => batch?.currentVolumeL ?? 0, hidden: true },
    {
      id: 'cellar',
      label: c.cellar,
      value: ({ vessel }) => cellars.find((cellar) => cellar.id === vessel.cellarId)?.name,
      hidden: true,
      filter: 'choice',
    },
    { id: 'section', label: c.section, value: ({ vessel }) => sections.get(vessel.id)?.name, hidden: true, filter: 'choice' },
    {
      id: 'sanitation',
      label: c.sanitation,
      value: ({ vessel }) => strings.tanks.cleanlinessOptions[vessel.cleanliness],
      hidden: true,
      filter: 'choice',
    },
    { id: 'sanitized', label: c.lastSanitized, value: ({ vessel }) => new Date(vessel.lastSanitizedAt) },
    // Only with barrels, so it shows once the first one is added, even where Tanks was opened before.
    ...(vessels.some(isBarrel)
      ? [
          {
            id: 'storage',
            label: strings.barrels.storageColumn,
            value: ({ storage }: TankRow) => (storage ? storageText(storage, { next: true }) : undefined),
          },
        ]
      : []),
  ]

  return (
    <>
      <section className="panel table-panel">
        <div className="panel-heading list-heading">
          <div>
            <p>{l.eyebrow}</p>
            <h2>{l.count(rows.length)}</h2>
          </div>
          <div className="list-tools">
            <label className="search-field">
              <Icon name="search" size={17} />
              <input
                aria-label={l.search}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={l.searchPlaceholder}
                type="search"
                value={query}
              />
            </label>
            {can.manage && (
              <Button icon="plus" onClick={onAddVessel}>
                {strings.tanks.addTitle}
              </Button>
            )}
          </div>
        </div>
        {close && (
          <p className="search-empty" role="status">
            {strings.common.closeMatches}
          </p>
        )}
        <DataTable
          actions={({ vessel }) => (
            <>
              <Button
                aria-label={strings.tanks.historyItem(vessel.name)}
                icon="clock"
                onClick={() => setHistoryVessel(vessel)}
                size="small"
                title={strings.tanks.history}
                variant="ghost"
              />
              {can.manage && (
                <Button
                  aria-label={l.edit(vessel.name)}
                  icon="pencil"
                  onClick={() => onEditVessel(vessel.id)}
                  size="small"
                  title={l.edit(vessel.name)}
                  variant="ghost"
                />
              )}
              <Button
                aria-label={l.open(vessel.name)}
                icon="chevron-right"
                onClick={() => onOpenVessel(vessel)}
                size="small"
                title={l.open(vessel.name)}
                variant="ghost"
              />
            </>
          )}
          columns={columns}
          empty={vessels.length === 0 ? l.noTanks : l.none}
          id="tanks"
          label={l.label}
          onOpen={({ vessel }) => onOpenVessel(vessel)}
          rowKey={({ vessel }) => vessel.id}
          rowLabel={({ vessel }) => vesselLabel(vessel)}
          rows={rows}
          tools={(chosen, selected) => {
            if (!selected) return null
            const ids = chosen.map(({ vessel }) => vessel.id)
            const wines = winesIn(ids, batches)
            // A whole rack of empty barrels can be cared for at once.
            const emptyBarrels = chosen.length > 0 && chosen.every(({ vessel }) => isBarrel(vessel) && !vessel.batchId)
            const allWater = emptyBarrels && chosen.every(({ storage }) => storage?.method === 'water')
            const toClean = chosen.filter(({ vessel }) => dirty(vessel)).map(({ vessel }) => vessel.id)
            return (
              <>
                {can.edit && toClean.length > 0 && (
                  <Button icon="spark" onClick={() => onMarkClean(toClean)} size="small">
                    {cl.mark}
                  </Button>
                )}
                {onCare && emptyBarrels && (
                  <>
                    <Button icon="sulfur" onClick={() => onCare(ids, 'sulfured')} size="small">
                      {strings.barrels.action.sulfured}
                    </Button>
                    <Button icon="water" onClick={() => onCare(ids, 'holding-water')} size="small">
                      {strings.barrels.action['holding-water']}
                    </Button>
                    {allWater && (
                      <Button icon="water" onClick={() => onCare(ids, 'topped-up')} size="small">
                        {strings.barrels.action['topped-up']}
                      </Button>
                    )}
                  </>
                )}
                {wines.length > 1 && (
                  <Button icon="activity" onClick={() => onCompare(wines)} size="small">
                    {strings.batches.list.compare}
                  </Button>
                )}
                {onNewWorkOrders && (
                  <Button icon="plus" onClick={() => onNewWorkOrders(ids)} size="small">
                    {l.newOrders(chosen.length)}
                  </Button>
                )}
              </>
            )
          }}
        />
      </section>
      {archived.length > 0 && (
        <Panel description={r.description} eyebrow={r.eyebrow} title={r.title(archived.length)}>
          <List label={r.title(archived.length)}>
            {archived.map((vessel) => (
              <ListItem
                actions={
                  <>
                    <Button
                      aria-label={strings.tanks.historyItem(vessel.name)}
                      icon="clock"
                      onClick={() => setHistoryVessel(vessel)}
                      size="small"
                      title={strings.tanks.history}
                      variant="ghost"
                    />
                    {onRestore && (
                      <Button aria-label={r.restore(vesselLabel(vessel))} onClick={() => onRestore(vessel.id)} size="small">
                        {strings.tanks.remove.restore}
                      </Button>
                    )}
                  </>
                }
                key={vessel.id}
                meta={r.meta(
                  formatDate(vessel.archivedAt ?? ''),
                  cellars.find((cellar) => cellar.id === vessel.cellarId)?.name,
                )}
                title={vesselLabel(vessel)}
              />
            ))}
          </List>
        </Panel>
      )}
      {historyVessel && (
        <TankHistoryDialog
          onClose={() => setHistoryVessel(null)}
          onOpenBatch={(batchId) => {
            setHistoryVessel(null)
            onOpenBatch(batchId)
          }}
          vessel={historyVessel}
        />
      )}
    </>
  )
}
