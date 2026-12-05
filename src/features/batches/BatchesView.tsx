import { useState } from 'react'
import { formatDate, formatVolume, vesselLabel, vesselSince } from '../../domain/domain'
import type { Batch, Vessel } from '../../domain/types'
import { Icon } from '../../ui/ui'

export function BatchesView({
  batches,
  onOpenBatch,
  vessels,
}: {
  batches: Batch[]
  onOpenBatch: (id: string) => void
  vessels: Vessel[]
}) {
  const [status, setStatus] = useState<'active' | 'finished'>('active')
  const filtered = batches.filter((batch) => batch.status === status)

  return (
    <div className="screen-stack">
      <div className="segmented-control">
        <button
          className={status === 'active' ? 'active' : undefined}
          onClick={() => setStatus('active')}
          type="button"
        >
          Active
          <span>{batches.filter((batch) => batch.status === 'active').length}</span>
        </button>
        <button
          className={status === 'finished' ? 'active' : undefined}
          onClick={() => setStatus('finished')}
          type="button"
        >
          Finished
          <span>
            {batches.filter((batch) => batch.status === 'finished').length}
          </span>
        </button>
      </div>
      <section className="panel table-panel batches-table-panel">
        <div className="panel-heading">
          <div>
            <p>BATCH REGISTER</p>
            <h2>{status === 'active' ? 'Active batches' : 'Finished batches'}</h2>
            <span>
              {filtered.length} records · select a batch number to open
            </span>
          </div>
        </div>
        <div className="table-scroll">
          <table className="batch-register-table">
            <thead>
              <tr>
                <th scope="col">Batch</th>
                <th scope="col">Tank</th>
                <th scope="col">Year</th>
                <th scope="col">Volume</th>
                <th scope="col">Category</th>
                <th scope="col">Variety</th>
                <th scope="col">{status === 'active' ? 'In tank since' : 'Started'}</th>
                <th scope="col" aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((batch) => {
                const vessel = vessels.find((item) => item.id === batch.vesselId)
                return (
                  <tr key={batch.id}>
                    <td>
                      <button
                        className="table-link"
                        onClick={() => onOpenBatch(batch.id)}
                        type="button"
                      >
                        <strong>{batch.number}</strong>
                        <small>{batch.designation}</small>
                      </button>
                    </td>
                    <td>{vessel ? vesselLabel(vessel) : '—'}</td>
                    <td>{batch.productionYear}</td>
                    <td>{formatVolume(batch.currentVolumeL)}</td>
                    <td>{batch.category}</td>
                    <td>{batch.variety}</td>
                    <td>{formatDate(status === 'active' ? vesselSince(batch) : batch.startedAt)}</td>
                    <td>
                      <button
                        aria-label={`Open ${batch.number}`}
                        className="row-action"
                        onClick={() => onOpenBatch(batch.id)}
                        type="button"
                      >
                        <Icon name="chevron-right" size={15} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
