import { useState } from 'react'
import { formatDate, formatDateTime, localDateTimeValue } from '../../domain/domain'
import { downloadCsv } from '../../app/export'
import type {
  Batch,
  InventoryMovement,
  InventoryLot,
  TreatmentApplication,
  TreatmentProduct,
} from '../../domain/types'
import { Icon, ModalFrame } from '../../ui/ui'
import type { InventoryLotDraft } from '../../app/Workspace'
import { strings } from '../../strings'
import { LinkList } from '../../ui/LinkList'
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
  const expiringSoon = lots.filter(
    (lot) =>
      new Date(lot.expiresAt).getTime() <= sixtyDaysFromNow &&
      new Date(lot.expiresAt).getTime() >= referenceNow,
  ).length

  return (
    <div className="screen-stack">
      <section className="inventory-summary">
        <article>
          <span>Active lots</span>
          <strong>{lots.length}</strong>
          <p>Across {new Set(lots.map((lot) => lot.product)).size} products</p>
        </article>
        <article>
          <span>Low stock</span>
          <strong>{lots.filter((lot) => lot.currentQuantity <= lot.lowStockAt).length}</strong>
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
          <p>Receipts and applications</p>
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
                const isLow = lot.currentQuantity <= lot.lowStockAt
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
                      <span className={`stock-label ${isLow ? 'low' : ''}`}>
                        {isLow ? 'Low stock' : 'In stock'}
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

export function ReceiveLotModal({
  onClose,
  onSubmit,
  products,
}: {
  onClose: () => void
  onSubmit: (draft: InventoryLotDraft) => string | null
  products: TreatmentProduct[]
}) {
  const activeProducts = products.filter((product) => product.active)
  const [productId, setProductId] = useState(activeProducts[0]?.id ?? '')
  const [lotNumber, setLotNumber] = useState('')
  const [quantity, setQuantity] = useState('10')
  const [lowStockAt, setLowStockAt] = useState('2')
  const [receivedAt, setReceivedAt] = useState(localDateTimeValue())
  const [expiresAt, setExpiresAt] = useState(() =>
    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10),
  )
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const product = products.find((item) => item.id === productId)

  return (
    <ModalFrame
      eyebrow="TREATMENT INVENTORY"
      onClose={onClose}
      title="Receive supplier lot"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setError(
            onSubmit({
              productId,
              lotNumber,
              startingQuantity: Number(quantity),
              lowStockAt: Number(lowStockAt),
              receivedAt: new Date(receivedAt).toISOString(),
              expiresAt: new Date(`${expiresAt}T12:00:00`).toISOString(),
              comment: comment.trim() || undefined,
            }),
          )
        }}
      >
        <div className="form-stack">
          <label>
            <span>Product</span>
            <select
              onChange={(event) => setProductId(event.target.value)}
              value={productId}
            >
              {activeProducts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.producer}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Supplier lot number</span>
            <input
              onChange={(event) => setLotNumber(event.target.value)}
              required
              value={lotNumber}
            />
          </label>
          <div className="form-grid">
            <label>
              <span>Received quantity</span>
              <div className="input-suffix">
                <input
                  min="0.001"
                  onChange={(event) => setQuantity(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={quantity}
                />
                <b>{product?.inventoryUnit ?? ''}</b>
              </div>
            </label>
            <label>
              <span>Low-stock threshold</span>
              <div className="input-suffix">
                <input
                  min="0"
                  onChange={(event) => setLowStockAt(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={lowStockAt}
                />
                <b>{product?.inventoryUnit ?? ''}</b>
              </div>
            </label>
            <label>
              <span>Received at</span>
              <input
                onChange={(event) => setReceivedAt(event.target.value)}
                required
                type="datetime-local"
                value={receivedAt}
              />
            </label>
            <label>
              <span>Expires</span>
              <input
                onChange={(event) => setExpiresAt(event.target.value)}
                required
                type="date"
                value={expiresAt}
              />
            </label>
          </div>
          <label>
            <span>Comment</span>
            <textarea
              onChange={(event) => setComment(event.target.value)}
              rows={3}
              value={comment}
            />
          </label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" type="submit">
            Receive lot
          </button>
        </div>
      </form>
    </ModalFrame>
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
  const product = useWinery().data.state.treatmentProducts.find((item) => item.id === lot?.productId)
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
        <span>
          <small>Producer</small>
          <strong>{lot.producer || '—'}</strong>
        </span>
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
      <div className="modal-toolbar">
        <span>{lotMovements.length} inventory movements</span>
        <button
          className="secondary-button"
          onClick={() =>
            downloadCsv(
              `${lot.lotNumber}-traceability.csv`,
              lotMovements.map((movement) => {
                const batch = movement.batchId
                  ? batches.find((item) => item.id === movement.batchId)
                  : undefined
                return {
                  Date: movement.occurredAt,
                  Kind: movement.kind,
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
          Export recall CSV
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
                  <td>{movement.kind}</td>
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
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </ModalFrame>
  )
}
