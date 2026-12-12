import { useState } from 'react'
import { formatVolume } from '../../domain/domain'
import { downloadWorkbook } from '../../lib/download'
import { strings } from '../../strings'
import { stockGroups, stockRows, stockTotals, type StockGrouping } from '../../domain/stock'
import { useTankSections } from '../../systems/winery'
import { Icon } from '../../ui/ui'
import type { Batch, Cellar, Vessel } from '../../domain/types'
import './StockReport.css'

const groupings: Array<{ id: StockGrouping; label: string }> = [
  { id: 'variety', label: 'Variety' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'category', label: 'Category' },
  { id: 'cellar', label: 'Cellar' },
]

export function StockReport({
  batches,
  cellars,
  onOpenVessel,
  vessels,
}: {
  batches: Batch[]
  cellars: Cellar[]
  onOpenVessel: (vessel: Vessel) => void
  vessels: Vessel[]
}) {
  const sections = useTankSections()
  const [cellarId, setCellarId] = useState('all')
  const [grouping, setGrouping] = useState<StockGrouping>('variety')
  const rows = stockRows(
    cellarId === 'all'
      ? vessels
      : vessels.filter((vessel) => vessel.cellarId === cellarId),
    batches,
    cellars,
  )
  const totals = stockTotals(rows)
  const groups = stockGroups(rows, grouping)
  const largest = Math.max(1, ...groups.map((group) => group.volumeL))
  const groupingLabel = groupings.find((item) => item.id === grouping)!.label

  const exportStock = () =>
    downloadWorkbook(
      'winerywatcher-stock.xlsx',
      strings.exports.sheets.stock,
      rows.map((row) => ({
        Tank: row.vessel.name,
        Cellar: row.cellarName,
        Section: sections.get(row.vessel.id)?.name ?? '',
        Batch: row.batch?.number ?? '',
        Variety: row.batch?.variety ?? '',
        Vintage: row.batch?.productionYear ?? '',
        Category: row.batch?.category ?? '',
        'Volume (L)': row.volumeL,
        'Capacity (L)': row.capacityL,
        'Fill (%)': row.fillPercent,
        'Free (L)': row.freeL,
      })),
    )

  return (
    <div className="screen-stack stock-report">
      <section className="stock-summary" aria-label="Stock totals">
        <article>
          <span>Wine in tanks</span>
          <strong>{formatVolume(totals.volumeL)}</strong>
          <p>{totals.occupied} of {totals.vessels} tanks in use</p>
        </article>
        <article>
          <span>Capacity</span>
          <strong>{formatVolume(totals.capacityL)}</strong>
          <p>{formatVolume(totals.freeL)} free</p>
        </article>
        <article>
          <span>Cellar fill</span>
          <strong>{totals.fillPercent}%</strong>
          <div className="stock-total-meter" aria-hidden="true">
            <i style={{ width: `${Math.min(100, totals.fillPercent)}%` }} />
          </div>
        </article>
        <article>
          <span>Batches in tanks</span>
          <strong>{new Set(rows.filter((row) => row.batch).map((row) => row.batch!.id)).size}</strong>
          <p>Active batches in these tanks</p>
        </article>
      </section>

      <section className="panel stock-panel">
        <div className="panel-heading list-heading">
          <div>
            <p>CELLAR STOCK</p>
            <h2>Volume by {groupingLabel.toLocaleLowerCase()}</h2>
            <span>Wine currently in tanks, for inventory counts</span>
          </div>
          <div className="stock-controls">
            <label>
              <span>Cellar</span>
              <select onChange={(event) => setCellarId(event.target.value)} value={cellarId}>
                <option value="all">All cellars</option>
                {cellars.map((cellar) => (
                  <option key={cellar.id} value={cellar.id}>
                    {cellar.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="quick-range" role="group" aria-label="Group stock by">
              {groupings.map((item) => (
                <button
                  aria-pressed={grouping === item.id}
                  className={grouping === item.id ? 'active' : undefined}
                  key={item.id}
                  onClick={() => setGrouping(item.id)}
                  type="button"
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button className="secondary-button" onClick={exportStock} type="button">
              <Icon name="download" size={15} />
              {strings.exports.button}
            </button>
            <button className="secondary-button" onClick={() => window.print()} type="button">
              <Icon name="print" size={15} />
              {strings.print.order}
            </button>
          </div>
        </div>
        {groups.length === 0 ? (
          <p className="stock-empty">No wine in these tanks.</p>
        ) : (
          <ul className="stock-bars">
            {groups.map((group) => (
              <li key={group.key}>
                <span className="stock-bar-label">
                  <strong>{group.key}</strong>
                  <small>
                    {group.batchCount} batch{group.batchCount === 1 ? '' : 'es'} ·{' '}
                    {group.vesselCount} tank{group.vesselCount === 1 ? '' : 's'}
                  </small>
                </span>
                <span className="stock-bar-track" aria-hidden="true">
                  <i style={{ width: `${(group.volumeL / largest) * 100}%` }} />
                </span>
                <span className="stock-bar-value">
                  <strong>{formatVolume(group.volumeL)}</strong>
                  <small>{Math.round(group.share * 100)}%</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel table-panel stock-table-panel">
        <div className="panel-heading">
          <div>
            <p>BY TANK</p>
            <h2>Contents of every tank</h2>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table stock-table">
            <thead>
              <tr>
                <th scope="col">Tank</th>
                <th scope="col">Cellar</th>
                <th scope="col">Batch</th>
                <th scope="col">Variety</th>
                <th scope="col">Vintage</th>
                <th scope="col">Volume</th>
                <th scope="col">Fill</th>
                <th scope="col">Free</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.vessel.id} onClick={() => onOpenVessel(row.vessel)}>
                  <td>
                    <strong>{row.vessel.name}</strong>
                    <small>{sections.get(row.vessel.id)?.name}</small>
                  </td>
                  <td>{row.cellarName}</td>
                  <td>{row.batch?.number ?? '—'}</td>
                  <td>{row.batch?.variety ?? '—'}</td>
                  <td>{row.batch?.productionYear ?? '—'}</td>
                  <td>
                    {formatVolume(row.volumeL)} / {formatVolume(row.capacityL)}
                  </td>
                  <td>
                    <span className="stock-fill">
                      <span aria-hidden="true">
                        <i style={{ width: `${Math.min(100, row.fillPercent)}%` }} />
                      </span>
                      {row.fillPercent}%
                    </span>
                  </td>
                  <td>{formatVolume(row.freeL)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={5}>
                  Total
                </th>
                <td>
                  {formatVolume(totals.volumeL)} / {formatVolume(totals.capacityL)}
                </td>
                <td>{totals.fillPercent}%</td>
                <td>{formatVolume(totals.freeL)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  )
}
