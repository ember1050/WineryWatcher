import { useState } from 'react'
import { formatDate, formatVolume, getVesselState, vesselLabel } from '../../domain/domain'
import type { Batch, Vessel, VesselState } from '../../domain/types'
import { Icon } from '../../ui/ui'
import { strings } from '../../strings'
import type { Permissions } from '../../systems/winery'
import { TankHistoryDialog } from './TankHistoryDialog'

export function VesselsView({
  batches,
  can,
  onAddVessel,
  onEditVessel,
  onMarkClean,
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
  onOpenVessel: (vessel: Vessel) => void
  vessels: Vessel[]
}) {
  const [query, setQuery] = useState('')
  const [historyVessel, setHistoryVessel] = useState<Vessel | null>(null)
  const filtered = vessels.filter((vessel) => {
    const batch = batches.find((item) => item.id === vessel.batchId)
    return `${vessel.name} ${vessel.section} ${batch?.number ?? ''} ${batch?.variety ?? ''}`
      .toLowerCase()
      .includes(query.toLowerCase())
  })

  return (
    <section className="panel table-panel">
      <div className="panel-heading list-heading">
        <div>
          <p>ALL VESSELS</p>
          <h2>{filtered.length} vessels</h2>
        </div>
        <div className="list-tools">
          <label className="search-field">
            <Icon name="search" size={17} />
            <input
              aria-label="Search vessels"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tank, batch, variety..."
              type="search"
              value={query}
            />
          </label>
          {can.manage && (
            <button className="secondary-button" onClick={onAddVessel} type="button">
              <Icon name="plus" size={17} />
              Add tank
            </button>
          )}
        </div>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Vessel</th>
              <th>Status</th>
              <th>Batch</th>
              <th>Variety</th>
              <th>Volume</th>
              <th>Last sanitation</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((vessel) => {
              const batch = batches.find((item) => item.id === vessel.batchId)
              const state = getVesselState(vessel, batches)
              return (
                <tr key={vessel.id} onClick={() => onOpenVessel(vessel)}>
                  <td>
                    <div className="table-primary">
                      <span className={`mini-vessel ${state}`} />
                      <div>
                        <strong>{vesselLabel(vessel)}</strong>
                        <span>{vessel.section}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <StatusPill state={state} />
                  </td>
                  <td>{batch?.number ?? '—'}</td>
                  <td>{batch?.variety ?? '—'}</td>
                  <td>
                    {batch
                      ? `${formatVolume(batch.currentVolumeL)} / ${formatVolume(vessel.capacityL)}`
                      : `0 / ${formatVolume(vessel.capacityL)}`}
                  </td>
                  <td>{formatDate(vessel.lastSanitizedAt)}</td>
                  <td>
                    <div className="row-actions">
                      {can.edit && !vessel.batchId && vessel.cleanliness !== 'clean' && (
                        <button
                          aria-label={`Mark ${vessel.name} as cleaned`}
                          className="row-button"
                          onClick={(event) => {
                            event.stopPropagation()
                            onMarkClean(vessel.id)
                          }}
                          title="Mark as cleaned"
                          type="button"
                        >
                          <Icon name="spark" size={16} />
                        </button>
                      )}
                      <button
                        aria-label={strings.tanks.historyItem(vessel.name)}
                        className="row-button"
                        onClick={(event) => {
                          event.stopPropagation()
                          setHistoryVessel(vessel)
                        }}
                        title={strings.tanks.history}
                        type="button"
                      >
                        <Icon name="calendar" size={16} />
                      </button>
                      {can.manage && (
                        <button
                          aria-label={`Edit ${vessel.name}`}
                          className="row-button"
                          onClick={(event) => {
                            event.stopPropagation()
                            onEditVessel(vessel.id)
                          }}
                          type="button"
                        >
                          <Icon name="settings" size={16} />
                        </button>
                      )}
                      <button
                        aria-label={`Open ${vessel.name}`}
                        className="row-button"
                        onClick={(event) => {
                          event.stopPropagation()
                          onOpenVessel(vessel)
                        }}
                        type="button"
                      >
                        <Icon name="chevron-right" size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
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

function StatusPill({ state }: { state: VesselState }) {
  const labels: Record<VesselState, string> = {
    active: 'Active',
    attention: 'Attention',
    ready: 'Ready',
    'needs-cleaning': 'Needs cleaning',
  }

  return (
    <span className={`status-pill ${state}`}>
      <span />
      {labels[state]}
    </span>
  )
}

