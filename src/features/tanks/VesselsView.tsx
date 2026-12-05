import { useState } from 'react'
import { formatDate, formatVolume, getVesselState, localDateTimeValue } from '../../domain/domain'
import type { Batch, Cellar, Vessel, VesselState } from '../../domain/types'
import { Icon, ModalFrame } from '../../ui/ui'
import type { VesselDraft } from '../../app/Workspace'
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
                        <strong>{vessel.name}</strong>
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

export function VesselModal({
  cellars,
  onClose,
  onDelete,
  onSubmit,
  selectedCellarId,
  vessel,
}: {
  cellars: Cellar[]
  onClose: () => void
  onDelete: (vesselId: string) => string | null
  onSubmit: (draft: VesselDraft, vesselId?: string) => string | null
  selectedCellarId: string
  vessel?: Vessel
}) {
  const [cellarId, setCellarId] = useState(
    vessel?.cellarId ?? selectedCellarId,
  )
  const [name, setName] = useState(vessel?.name ?? '')
  const [description, setDescription] = useState(vessel?.description ?? '')
  const [section, setSection] = useState(vessel?.section ?? 'North row')
  const [capacity, setCapacity] = useState(
    vessel?.capacityL.toString() ?? '5000',
  )
  const [tankType, setTankType] = useState<Vessel['tankType']>(
    vessel?.tankType ?? 'standard',
  )
  const [cleanliness, setCleanliness] = useState<Vessel['cleanliness']>(
    vessel?.cleanliness ?? 'clean',
  )
  const [lastSanitizedAt, setLastSanitizedAt] = useState(() =>
    localDateTimeValue(
      vessel ? new Date(vessel.lastSanitizedAt) : new Date(),
    ),
  )
  const [error, setError] = useState<string | null>(null)

  return (
    <ModalFrame
      eyebrow={vessel ? vessel.name : 'CELLAR CONFIGURATION'}
      onClose={onClose}
      title={vessel ? 'Edit tank' : 'Add tank'}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setError(
            onSubmit(
              {
                cellarId,
                name,
                description,
                section,
                capacityL: Number(capacity),
                tankType,
                cleanliness,
                lastSanitizedAt: new Date(lastSanitizedAt).toISOString(),
              },
              vessel?.id,
            ),
          )
        }}
      >
        <div className="form-grid">
          <label>
            <span>Cellar</span>
            <select
              onChange={(event) => setCellarId(event.target.value)}
              value={cellarId}
            >
              {cellars.map((cellar) => (
                <option key={cellar.id} value={cellar.id}>
                  {cellar.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Tank number / name</span>
            <input
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
          <label>
            <span>Description</span>
            <input
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Stainless variable-capacity tank"
              value={description}
            />
          </label>
          <label>
            <span>Map section</span>
            <input
              onChange={(event) => setSection(event.target.value)}
              value={section}
            />
          </label>
          <label>
            <span>Capacity</span>
            <div className="input-suffix">
              <input
                min="1"
                onChange={(event) => setCapacity(event.target.value)}
                required
                type="number"
                value={capacity}
              />
              <b>L</b>
            </div>
          </label>
          <label>
            <span>Tank type</span>
            <select
              onChange={(event) =>
                setTankType(event.target.value as Vessel['tankType'])
              }
              value={tankType}
            >
              <option value="standard">Standard</option>
              <option value="small">Small lot</option>
              <option value="barrel-group">Barrel group</option>
            </select>
          </label>
          <label>
            <span>Sanitation state</span>
            <select
              onChange={(event) =>
                setCleanliness(
                  event.target.value as Vessel['cleanliness'],
                )
              }
              value={cleanliness}
            >
              <option value="clean">Clean</option>
              <option value="needs-cleaning">Needs cleaning</option>
            </select>
          </label>
          <label>
            <span>Last sanitized</span>
            <input
              onChange={(event) => setLastSanitizedAt(event.target.value)}
              required
              type="datetime-local"
              value={lastSanitizedAt}
            />
          </label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer split-footer">
          {vessel && (
            <button
              className="danger-button"
              onClick={() => setError(onDelete(vessel.id))}
              type="button"
            >
              Delete tank
            </button>
          )}
          <span />
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" type="submit">
            Save tank
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}
