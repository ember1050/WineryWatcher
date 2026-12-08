import { useState } from 'react'
import { formatVolume, getVesselState, vesselLabel } from '../../domain/domain'
import type { Batch, Vessel, VesselState } from '../../domain/types'
import { strings } from '../../strings'
import { useTankSections, useWinery, type Permissions } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { DataTable, type Column } from '../../ui/DataTable'
import { Icon } from '../../ui/ui'
import { TankHistoryDialog } from './TankHistoryDialog'

const l = strings.tanks.list
const c = strings.tanks.columns

type TankRow = { vessel: Vessel; batch?: Batch; state: VesselState }

export function VesselsView({
  batches,
  can,
  onAddVessel,
  onEditVessel,
  onMarkClean,
  onNewWorkOrders,
  onOpenBatch,
  onOpenVessel,
  vessels,
}: {
  batches: Batch[]
  can: Permissions
  onAddVessel: () => void
  onEditVessel: (vesselId: string) => void
  onOpenBatch: (batchId: string) => void
  onMarkClean: (vesselId: string) => void
  /** One work order for each chosen tank; members who can edit only. */
  onNewWorkOrders?: (vesselIds: string[]) => void
  onOpenVessel: (vessel: Vessel) => void
  vessels: Vessel[]
}) {
  const { cellars } = useWinery().data.state
  const sections = useTankSections()
  const [query, setQuery] = useState('')
  const [historyVessel, setHistoryVessel] = useState<Vessel | null>(null)
  const rows: TankRow[] = vessels
    .map((vessel) => ({
      vessel,
      batch: batches.find((item) => item.id === vessel.batchId),
      state: getVesselState(vessel, batches),
    }))
    .filter(({ vessel, batch }) =>
      `${vessel.name} ${sections.get(vessel.id)?.name ?? ''} ${batch?.number ?? ''} ${batch?.variety ?? ''}`
        .toLowerCase()
        .includes(query.toLowerCase()),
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
      render: ({ state }) => (
        <span className={`status-pill ${state}`}>
          <span />
          {strings.map.states[state]}
        </span>
      ),
    },
    { id: 'batch', label: c.batch, value: ({ batch }) => batch?.number },
    { id: 'category', label: c.category, value: ({ batch }) => batch?.category },
    { id: 'variety', label: c.variety, value: ({ batch }) => batch?.variety },
    {
      id: 'volume',
      label: c.volume,
      value: ({ batch }) => batch?.currentVolumeL ?? 0,
      render: ({ batch, vessel }) => c.volumeOf(formatVolume(batch?.currentVolumeL ?? 0), formatVolume(vessel.capacityL)),
    },
    { id: 'capacity', label: c.capacity, value: ({ vessel }) => vessel.capacityL, hidden: true },
    {
      id: 'cellar',
      label: c.cellar,
      value: ({ vessel }) => cellars.find((cellar) => cellar.id === vessel.cellarId)?.name,
      hidden: true,
    },
    { id: 'section', label: c.section, value: ({ vessel }) => sections.get(vessel.id)?.name, hidden: true },
    {
      id: 'sanitation',
      label: c.sanitation,
      value: ({ vessel }) => strings.tanks.cleanlinessOptions[vessel.cleanliness],
      hidden: true,
    },
    { id: 'sanitized', label: c.lastSanitized, value: ({ vessel }) => new Date(vessel.lastSanitizedAt) },
  ]

  return (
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
      <DataTable
        actions={({ vessel }) => (
          <>
            {can.edit && !vessel.batchId && vessel.cleanliness !== 'clean' && (
              <Button
                aria-label={l.markClean(vessel.name)}
                icon="spark"
                onClick={() => onMarkClean(vessel.id)}
                size="small"
                title={l.markClean(vessel.name)}
                variant="ghost"
              />
            )}
            <Button
              aria-label={strings.tanks.historyItem(vessel.name)}
              icon="calendar"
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
        tools={(chosen, selected) =>
          selected &&
          onNewWorkOrders && (
            <Button icon="plus" onClick={() => onNewWorkOrders(chosen.map(({ vessel }) => vessel.id))} size="small">
              {l.newOrders(chosen.length)}
            </Button>
          )
        }
      />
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
    </section>
  )
}
