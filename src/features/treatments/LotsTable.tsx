import { formatNumber } from '../../domain/format'
import { formatDate, formatMoney, winerySettings } from '../../domain/domain'
import { lotLabel, lotName, lotStatus } from '../../domain/inventory'
import type { Batch, InventoryLot, TreatmentApplication } from '../../domain/types'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Button } from '../../ui/Button'
import { DataTable, type Column } from '../../ui/DataTable'
import { Icon } from '../../ui/ui'

const s = strings.stock
const c = strings.stock.columns

/** Every received lot, with its stock, dates, and the batches it went into. */
export function LotsTable({
  applications,
  batches,
  lots,
  now,
  onOpenLot,
  onReceiveLot,
}: {
  applications: TreatmentApplication[]
  batches: Batch[]
  lots: InventoryLot[]
  now: number
  onOpenLot: (lotId: string) => void
  onReceiveLot?: () => void
}) {
  const { settings, treatmentProducts } = useWinery().data.state
  const { currency } = winerySettings(settings)
  const statusText = (lot: InventoryLot) =>
    lot.closedAt ? s.closedOn(formatDate(lot.closedAt)) : s.status[lotStatus(lot, now)]
  const affected = (lot: InventoryLot) =>
    [...new Set(applications.filter((item) => item.lotId === lot.id).map((item) => item.batchId))].map(
      (batchId) => batches.find((batch) => batch.id === batchId)?.number ?? batchId,
    )
  const columns: Column<InventoryLot>[] = [
    {
      id: 'product',
      label: c.product,
      value: (lot) => lot.product,
      render: (lot) => (
        <span className="product-cell">
          <span className="product-mark">
            <Icon name="treatment" size={17} />
          </span>
          <strong>{lot.product}</strong>
        </span>
      ),
    },
    {
      id: 'type',
      label: c.type,
      value: (lot) => treatmentProducts.find((product) => product.id === lot.productId)?.type,
      filter: 'choice',
    },
    { id: 'producer', label: c.producer, value: (lot) => lot.producer, filter: 'choice' },
    { id: 'lot', label: c.lot, value: (lot) => lot.lotNumber.trim() || s.noNumber },
    {
      id: 'stock',
      label: c.stock,
      value: (lot) => lot.currentQuantity,
      render: (lot) => (
        <div className="table-stock">
          <span>
            <i style={{ width: `${Math.round((lot.currentQuantity / lot.startingQuantity) * 100)}%` }} />
          </span>
          <small>
            {c.stockOf(formatNumber(lot.currentQuantity), formatNumber(lot.startingQuantity), lot.unit)}
          </small>
        </div>
      ),
    },
    { id: 'unit', label: c.unit, value: (lot) => lot.unit, hidden: true, filter: 'choice' },
    { id: 'received', label: c.received, value: (lot) => new Date(lot.receivedAt) },
    { id: 'closed', label: c.closed, value: (lot) => (lot.closedAt ? new Date(lot.closedAt) : undefined), hidden: true },
    { id: 'expires', label: c.expires, value: (lot) => new Date(lot.expiresAt) },
    {
      id: 'price',
      label: c.price,
      value: (lot) => lot.price,
      render: (lot) => (lot.price === null || lot.price === undefined ? null : formatMoney(lot.price, currency)),
      hidden: true,
    },
    { id: 'batches', label: c.batches, value: (lot) => affected(lot).join(', ') || undefined },
    {
      id: 'status',
      label: c.status,
      value: statusText,
      render: (lot) => (
        <span className={`stock-label ${['low', 'empty', 'expired'].includes(lotStatus(lot, now)) ? 'low' : ''}`}>
          {statusText(lot)}
        </span>
      ),
      filter: 'choice',
    },
  ]

  return (
    <section className="panel inventory-panel">
      <div className="panel-heading list-heading">
        <div>
          <p>{s.lots.eyebrow}</p>
          <h2>{s.lots.title}</h2>
        </div>
        {onReceiveLot && (
          <Button icon="plus" onClick={onReceiveLot} variant="primary">
            {s.receive}
          </Button>
        )}
      </div>
      <DataTable
        actions={(lot) => (
          <Button
            aria-label={s.lots.open(lotName(lot))}
            icon="chevron-right"
            onClick={() => onOpenLot(lot.id)}
            size="small"
            title={s.lots.open(lotName(lot))}
            variant="ghost"
          />
        )}
        columns={columns}
        empty={s.lots.none}
        id="lots"
        label={s.lots.label}
        onOpen={(lot) => onOpenLot(lot.id)}
        rowKey={(lot) => lot.id}
        rowLabel={lotLabel}
        rows={lots}
      />
    </section>
  )
}
