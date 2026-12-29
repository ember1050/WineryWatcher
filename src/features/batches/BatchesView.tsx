import { useState } from 'react'
import { comparedWines, formatVolume, isWorkable, partsOf, vesselLabel, vesselSince, wineVolume, winerySettings } from '../../domain/domain'
import { describePackaging, finishedAt, lastVesselId } from '../../domain/packaging'
import type { Batch, Vessel } from '../../domain/types'
import { strings } from '../../strings'
import { batchLabel } from '../../systems/fields'
import { useDensityScale, useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { DataTable, type Column } from '../../ui/DataTable'
import { batchColumns } from './batchColumns'
import { WaitingBatches } from './WaitingBatches'

const l = strings.batches.list
const c = strings.batches.columns

export function BatchesView({
  batches,
  onCompare,
  onNewWorkOrders,
  onOpenBatch,
  onPutIn,
  vessels,
}: {
  batches: Batch[]
  /** Shows the ticked batches' readings on one chart. */
  onCompare?: (batchIds: string[]) => void
  /** One work order for each chosen active batch; left out for people who can't plan work. */
  onNewWorkOrders?: (batchIds: string[]) => void
  onOpenBatch: (id: string) => void
  /** Puts a batch that isn't in a tank into one; left out for people who can't move wine. */
  onPutIn?: (batchId: string) => void
  /** Every tank, archived ones too, for the tank each finished batch was last in. */
  vessels: Vessel[]
}) {
  const [status, setStatus] = useState<'active' | 'finished'>('active')
  // Columns of the app's batch fields go by the winery's names for them (#9).
  const { state } = useWinery().data
  const settings = winerySettings(state.settings)
  const density = useDensityScale()
  const active = status === 'active'
  const filtered = batches.filter((batch) => batch.status === status)
  const vesselOf = (batch: Batch) => vessels.find((item) => item.id === batch.vesselId)
  const lastTank = (batch: Batch) => {
    const vessel = vessels.find((item) => item.id === lastVesselId(batch))
    return vessel ? vesselLabel(vessel) : undefined
  }
  const tankColumn: Column<Batch> = active
    ? {
        id: 'tank',
        label: c.tank,
        value: (batch) => {
          if (batch.inParts) return strings.parts.tanks(partsOf(batch, batches).filter((part) => part.status === 'active').length)
          const vessel = vesselOf(batch)
          return vessel ? vesselLabel(vessel) : strings.batches.waiting.notInTank
        },
      }
    : { id: 'lastTank', label: c.lastTank, value: lastTank }
  // A finished batch says when it finished, where its wine went, and its bottling lot.
  const finishColumns: Column<Batch>[] = active
    ? []
    : [
        {
          id: 'finished',
          label: c.finished,
          value: (batch) => {
            const at = finishedAt(batch)
            return at ? new Date(at) : undefined
          },
        },
        { id: 'packaged', label: c.packaged, value: describePackaging },
        { id: 'lot', label: c.lot, value: (batch) => batch.finish?.lot },
      ]
  const columns: Column<Batch>[] = [
    {
      id: 'batch',
      label: c.batch,
      value: (batch) => batch.number,
      render: (batch) => (
        <button className="table-link" onClick={() => onOpenBatch(batch.id)} type="button">
          <strong>{batch.number}</strong>
          <small>{batch.designation}</small>
        </button>
      ),
    },
    { id: 'designation', label: batchLabel(settings, 'designation'), value: (batch) => batch.designation, hidden: true },
    { id: 'prefix', label: c.prefix, value: (batch) => vesselOf(batch)?.prefix, hidden: true },
    tankColumn,
    // A year reads 2026, not 2,026, and is ticked among the years there are.
    { id: 'year', label: c.year, value: (batch) => String(batch.productionYear), filter: 'choice' },
    {
      id: 'volume',
      label: c.volume,
      value: (batch) => wineVolume(batch, batches),
      render: (batch) => formatVolume(wineVolume(batch, batches)),
    },
    { id: 'category', label: batchLabel(settings, 'category'), value: (batch) => batch.category, filter: 'choice' },
    { id: 'variety', label: batchLabel(settings, 'variety'), value: (batch) => batch.variety, filter: 'choice' },
    ...batchColumns((batch: Batch) => batch, { density, lists: state, settings }),
    {
      id: 'since',
      label: active ? c.inTankSince : c.started,
      value: (batch) => (active && !batch.vesselId ? undefined : new Date(active ? vesselSince(batch) : batch.startedAt)),
    },
    ...finishColumns,
  ]

  return (
    <div className="screen-stack">
      <div className="segmented-control">
        {(['active', 'finished'] as const).map((option) => (
          <button
            className={status === option ? 'active' : undefined}
            key={option}
            onClick={() => setStatus(option)}
            type="button"
          >
            {l[option]}
            <span>{batches.filter((batch) => batch.status === option).length}</span>
          </button>
        ))}
      </div>
      {active && <WaitingBatches batches={batches} onOpenBatch={onOpenBatch} onPutIn={onPutIn} />}
      <section className="panel table-panel batches-table-panel">
        <div className="panel-heading">
          <div>
            <p>{l.eyebrow}</p>
            <h2>{active ? l.activeTitle : l.finishedTitle}</h2>
            <span>{l.count(filtered.length)}</span>
          </div>
        </div>
        <DataTable
          actions={(batch) => (
            <Button
              aria-label={l.open(batch.number)}
              icon="chevron-right"
              onClick={() => onOpenBatch(batch.id)}
              size="small"
              title={l.open(batch.number)}
              variant="ghost"
            />
          )}
          columns={columns}
          empty={batches.length === 0 ? l.noBatches : active ? l.noneActive : l.noneFinished}
          id="batches"
          // Filters and selections belong to one list; switching starts afresh.
          key={status}
          label={active ? l.activeTitle : l.finishedTitle}
          rowKey={(batch) => batch.id}
          tools={(chosen, selected) => {
            // A wine in several tanks stands for its parts, each of which gets an order.
            const ids = [
              ...new Set(
                chosen.flatMap((batch) =>
                  batch.inParts ? partsOf(batch, batches).filter(isWorkable).map((part) => part.id) : [batch.id],
                ),
              ),
            ]
            // A wine in several tanks is compared as its parts, each its own curve.
            const compared = comparedWines(chosen, batches)
            return (
              selected && (
                <>
                  {onCompare && compared.length > 1 && (
                    <Button icon="activity" onClick={() => onCompare(compared)} size="small">
                      {l.compare}
                    </Button>
                  )}
                  {active && onNewWorkOrders && ids.length > 0 && (
                    <Button icon="plus" onClick={() => onNewWorkOrders(ids)} size="small">
                      {l.newOrders(ids.length)}
                    </Button>
                  )}
                </>
              )
            )
          }}
          rowLabel={(batch) => batch.number}
          rows={filtered}
        />
      </section>
    </div>
  )
}
