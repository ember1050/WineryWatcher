import { useState } from 'react'
import { formatDate, formatDateTime, formatMoney, winerySettings } from '../../domain/domain'
import { lotStatus } from '../../domain/inventory'
import { downloadWorkbook } from '../../lib/download'
import type {
  Batch,
  InventoryMovement,
  InventoryLot,
  TreatmentApplication,
} from '../../domain/types'
import { Icon, ModalFrame } from '../../ui/ui'
import { strings } from '../../strings'
import { LinkList } from '../../ui/LinkList'
import { LotActions } from './LotActions'
import { useWinery, type Permissions } from '../../systems/winery'

export function TreatmentsView({
  applications,
  batches,
  can,
  lots,
  movements,
  onOpenLot,
  onReceiveLot,
}: {
  applications: TreatmentApplication[]
  batches: Batch[]
  can: Permissions
  lots: InventoryLot[]
  movements: InventoryMovement[]
  onOpenLot: (lotId: string) => void
  onReceiveLot: () => void
}) {
  const [referenceNow] = useState(() => Date.now())
  const sixtyDaysFromNow = referenceNow + 60 * 24 * 60 * 60 * 1000
  const openLots = lots.filter((lot) => !lot.closedAt)
  const expiringSoon = openLots.filter(
    (lot) =>
      new Date(lot.expiresAt).getTime() <= sixtyDaysFromNow &&
      new Date(lot.expiresAt).getTime() >= referenceNow,
  ).length

  return (
    <div className="screen-stack">
      <section className="inventory-summary">
        <article>
          <span>Active lots</span>
          <strong>{openLots.length}</strong>
          <p>Across {new Set(openLots.map((lot) => lot.product)).size} products</p>
        </article>
        <article>
          <span>Low stock</span>
          <strong>{openLots.filter((lot) => lot.currentQuantity <= lot.lowStockAt).length}</strong>
          <p>Review before the next treatment</p>
        </article>
        <article>
          <span>Expiring soon</span>
          <strong>{expiringSoon}</strong>
          <p>Within the next 60 days</p>
        </article>
        <article>
          <span>Movement records</span>
          <strong>{movements.length}</strong>
          <p>{strings.stock.movementsSummary}</p>
        </article>
      </section>
      <section className="panel inventory-panel">
        <div className="panel-heading list-heading">
          <div>
            <p>PRODUCT LOTS</p>
            <h2>Inventory and traceability</h2>
          </div>
          {can.edit && (
            <button className="primary-button" onClick={onReceiveLot} type="button">
              <Icon name="plus" size={17} />
              Receive lot
            </button>
          )}
        </div>
        <div className="table-scroll">
          <table className="inventory-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Producer</th>
                <th scope="col">Lot</th>
                <th scope="col">Stock</th>
                <th scope="col">Expires</th>
                <th scope="col">Batches</th>
                <th scope="col">Status</th>
                <th scope="col" aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {lots.map((lot) => {
                const percent = Math.round(
                  (lot.currentQuantity / lot.startingQuantity) * 100,
                )
                const status = lotStatus(lot, referenceNow)
                const affectedBatchIds = new Set(
                  applications
                    .filter((application) => application.lotId === lot.id)
                    .map((application) => application.batchId),
                )
                return (
                  <tr key={lot.id} onClick={() => onOpenLot(lot.id)}>
                    <td>
                      <span className="product-cell">
                        <span className="product-mark">
                          <Icon name="treatment" size={17} />
                        </span>
                        <strong>{lot.product}</strong>
                      </span>
                    </td>
                    <td>{lot.producer}</td>
                    <td>{lot.lotNumber}</td>
                    <td>
                      <div className="table-stock">
                        <span>
                          <i style={{ width: `${percent}%` }} />
                        </span>
                        <small>
                          {lot.currentQuantity.toLocaleString()} {lot.unit} /{' '}
                          {lot.startingQuantity.toLocaleString()} {lot.unit}
                        </small>
                      </div>
                    </td>
                    <td>{formatDate(lot.expiresAt)}</td>
                    <td>
                      {affectedBatchIds.size
                        ? Array.from(affectedBatchIds)
                            .map(
                              (batchId) =>
                                batches.find((batch) => batch.id === batchId)
                                  ?.number ?? 'Unknown',
                            )
                            .join(', ')
                        : '—'}
                    </td>
                    <td>
                      <span className={`stock-label ${['low', 'empty', 'expired'].includes(status) ? 'low' : ''}`}>
                        {lot.closedAt ? strings.stock.closedOn(formatDate(lot.closedAt)) : strings.stock.status[status]}
                      </span>
                    </td>
                    <td>
                      <button
                        aria-label={`View batches affected by ${lot.lotNumber}`}
                        className="row-action"
                        onClick={(event) => {
                          event.stopPropagation()
                          onOpenLot(lot.id)
                        }}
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

export function LotDetailModal({
  applications,
  batches,
  lot,
  movements,
  onClose,
  onOpenBatch,
}: {
  applications: TreatmentApplication[]
  batches: Batch[]
  lot?: InventoryLot
  movements: InventoryMovement[]
  onClose: () => void
  onOpenBatch: (batchId: string) => void
}) {
  const { settings, treatmentProducts } = useWinery().data.state
  const product = treatmentProducts.find((item) => item.id === lot?.productId)
  const { currency } = winerySettings(settings)
  if (!lot) {
    return (
      <ModalFrame
        eyebrow="TRACEABILITY"
        onClose={onClose}
        title="Lot unavailable"
      >
        <p className="empty-modal-copy">
          This inventory lot no longer exists.
        </p>
      </ModalFrame>
    )
  }
  const lotApplications = applications
    .filter((application) => application.lotId === lot.id)
    .sort(
      (left, right) =>
        new Date(right.appliedAt).getTime() -
        new Date(left.appliedAt).getTime(),
    )
  const lotMovements = movements
    .filter((movement) => movement.lotId === lot.id)
    .sort(
      (left, right) =>
        new Date(right.occurredAt).getTime() -
        new Date(left.occurredAt).getTime(),
    )

  return (
    <ModalFrame
      eyebrow={`${lot.product} · ${lot.lotNumber}`}
      onClose={onClose}
      title="Lot traceability"
      wide
    >
      <div className="lot-summary">
        <span>
          <small>Available stock</small>
          <strong>
            {lot.currentQuantity.toLocaleString()} {lot.unit}
          </strong>
        </span>
        <span>
          <small>Received</small>
          <strong>
            {formatDate(lot.receivedAt)} · {lot.startingQuantity.toLocaleString()} {lot.unit}
          </strong>
        </span>
        <span>
          <small>Expires</small>
          <strong>{formatDate(lot.expiresAt)}</strong>
        </span>
        {lot.closedAt && (
          <span>
            <small>{strings.stock.closedLabel}</small>
            <strong>{formatDate(lot.closedAt)}</strong>
          </span>
        )}
        <span>
          <small>Producer</small>
          <strong>{lot.producer || '—'}</strong>
        </span>
        {lot.price !== null && lot.price !== undefined && (
          <>
            <span>
              <small>{strings.stock.priceLabel}</small>
              <strong>{strings.stock.pricePerUnit(formatMoney(lot.price, currency), lot.unit)}</strong>
            </span>
            <span>
              <small>{strings.stock.stockValue}</small>
              <strong>{formatMoney(lot.price * lot.currentQuantity, currency)}</strong>
            </span>
          </>
        )}
        {product?.packSize && (
          <span>
            <small>{strings.treatments.pack}</small>
            <strong>
              {product.packSize} {product.packUnit ?? product.inventoryUnit}
            </strong>
          </span>
        )}
        <span>
          <small>Affected batches</small>
          <strong>
            {new Set(lotApplications.map((item) => item.batchId)).size}
          </strong>
        </span>
      </div>
      {lot.comment && <p className="lot-comment">{lot.comment}</p>}
      <LinkList label={strings.treatments.documents} links={product?.documents ?? []} />
      <LotActions lot={lot} />
      <div className="modal-toolbar">
        <span>{lotMovements.length} inventory movements</span>
        <button
          className="secondary-button"
          onClick={() =>
            downloadWorkbook(
              `${lot.lotNumber}-traceability.xlsx`,
              strings.exports.sheets.traceability,
              lotMovements.map((movement) => {
                const batch = movement.batchId
                  ? batches.find((item) => item.id === movement.batchId)
                  : undefined
                return {
                  Date: new Date(movement.occurredAt),
                  Kind: strings.stock.movements[movement.kind],
                  Quantity: movement.quantity,
                  Unit: lot.unit,
                  Batch: batch?.number ?? '',
                  Category: batch?.category ?? '',
                  Variety: batch?.variety ?? '',
                  Actor: movement.actor,
                  Comment: movement.comment ?? '',
                }
              }),
            )
          }
          type="button"
        >
          <Icon name="download" size={16} />
          {strings.exports.recall}
        </button>
      </div>
      <div className="table-scroll modal-table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Movement</th>
              <th>Quantity</th>
              <th>Batch</th>
              <th>Category</th>
              <th>Variety</th>
              <th>Actor</th>
              <th>{strings.stock.note}</th>
            </tr>
          </thead>
          <tbody>
            {lotMovements.map((movement) => {
              const batch = movement.batchId
                ? batches.find((item) => item.id === movement.batchId)
                : undefined
              return (
                <tr key={movement.id}>
                  <td>{formatDateTime(movement.occurredAt)}</td>
                  <td>{strings.stock.movements[movement.kind]}</td>
                  <td>
                    {movement.quantity > 0 ? '+' : ''}
                    {movement.quantity.toLocaleString()} {lot.unit}
                  </td>
                  <td>
                    {batch ? (
                      <button className="table-link" onClick={() => onOpenBatch(batch.id)} type="button">
                        {batch.number}
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{batch?.category ?? '—'}</td>
                  <td>{batch?.variety ?? '—'}</td>
                  <td>{movement.actor}</td>
                  <td>{movement.comment ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </ModalFrame>
  )
}
