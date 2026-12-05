import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { formatVolume, workOrderStatus, workOrderStatusLabel } from './domain'
import {
  canPromptInstall,
  isInstalled,
  isIosDevice,
  promptInstall,
  subscribeInstall,
} from './install'
import { Icon, ModalFrame, type IconName } from './ui'
import type { Batch, InventoryLot, Vessel, WorkOrder } from './types'
import './WorkspaceDialogs.css'

interface SearchResult {
  key: string
  icon: IconName
  title: string
  detail: string
  open: () => void
}

export function SearchDialog({
  batches,
  lots,
  now,
  onClose,
  onOpenBatch,
  onOpenLot,
  onOpenVessel,
  onOpenWorkOrder,
  vessels,
  workOrders,
}: {
  batches: Batch[]
  lots: InventoryLot[]
  now: number
  onClose: () => void
  onOpenBatch: (batchId: string) => void
  onOpenLot: (lotId: string) => void
  onOpenVessel: (vessel: Vessel) => void
  onOpenWorkOrder: (orderId: string) => void
  vessels: Vessel[]
  workOrders: WorkOrder[]
}) {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => inputRef.current?.focus(), [])

  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const matches = (...fields: Array<string | number | undefined>) => {
    const text = fields.join(' ').toLocaleLowerCase()
    return terms.every((term) => text.includes(term))
  }
  const go = (action: () => void) => () => {
    action()
    onClose()
  }

  const groups: Array<{ label: string; results: SearchResult[] }> =
    terms.length === 0
      ? []
      : [
          {
            label: 'Tanks',
            results: vessels
              .filter((vessel) => {
                const batch = batches.find((item) => item.id === vessel.batchId)
                return matches(vessel.name, vessel.section, vessel.description, batch?.number, batch?.variety)
              })
              .map((vessel) => {
                const batch = batches.find((item) => item.id === vessel.batchId)
                return {
                  key: `vessel-${vessel.id}`,
                  icon: 'vessels' as const,
                  title: vessel.name,
                  detail: batch
                    ? `${batch.number} · ${batch.variety} · ${formatVolume(batch.currentVolumeL)}`
                    : `${vessel.section} · empty`,
                  open: go(() => onOpenVessel(vessel)),
                }
              }),
          },
          {
            label: 'Batches',
            results: batches
              .filter((batch) =>
                matches(batch.number, batch.variety, batch.designation, batch.category, batch.productionYear),
              )
              .map((batch) => ({
                key: `batch-${batch.id}`,
                icon: 'batches' as const,
                title: batch.number,
                detail: `${batch.variety} · ${batch.designation}${batch.status === 'finished' ? ' · finished' : ''}`,
                open: go(() => onOpenBatch(batch.id)),
              })),
          },
          {
            label: 'Work orders',
            results: workOrders
              .filter((order) => matches(order.code, order.name, order.target, order.assignee, order.type))
              .map((order) => ({
                key: `order-${order.id}`,
                icon: 'clipboard' as const,
                title: `${order.code} · ${order.name}`,
                detail: `${order.target} · ${order.assignee} · ${workOrderStatusLabel(workOrderStatus(order, now)).toLocaleLowerCase()}`,
                open: go(() => onOpenWorkOrder(order.id)),
              })),
          },
          {
            label: 'Treatment lots',
            results: lots
              .filter((lot) => matches(lot.product, lot.lotNumber, lot.producer))
              .map((lot) => ({
                key: `lot-${lot.id}`,
                icon: 'treatment' as const,
                title: `${lot.product} · ${lot.lotNumber}`,
                detail: `${lot.currentQuantity.toLocaleString()} ${lot.unit} in stock`,
                open: go(() => onOpenLot(lot.id)),
              })),
          },
        ]
          .map((group) => ({ ...group, results: group.results.slice(0, 6) }))
          .filter((group) => group.results.length > 0)
  const first = groups[0]?.results[0]

  return (
    <ModalFrame className="search-backdrop" eyebrow="SEARCH" onClose={onClose} title="Find a record">
      <form
        className="search-dialog"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          first?.open()
        }}
      >
        <label className="search-input">
          <Icon name="search" size={16} />
          <input
            aria-label="Search tanks, batches, work orders, and lots"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onClose()
            }}
            placeholder="Tank, batch number, variety, work order, lot…"
            ref={inputRef}
            value={query}
          />
        </label>
        {terms.length > 0 && groups.length === 0 && (
          <p className="search-empty">Nothing matches “{query.trim()}”.</p>
        )}
        {groups.map((group) => (
          <section className="search-group" key={group.label}>
            <h3>{group.label}</h3>
            <ul>
              {group.results.map((result) => (
                <li key={result.key}>
                  <button onClick={result.open} type="button">
                    <Icon name={result.icon} size={15} />
                    <span>
                      <strong>{result.title}</strong>
                      <small>{result.detail}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </form>
    </ModalFrame>
  )
}

function useInstallState() {
  return useSyncExternalStore(subscribeInstall, canPromptInstall, () => false)
}

export function AccountMenu({
  displayName,
  email,
  mode,
  onChangePassword,
  onClose,
  onFeedback,
  onSignIn,
  onSignOut,
  onSwitchWinery,
  roleLabel,
  wineryName,
}: {
  displayName: string
  email?: string
  mode: 'demo' | 'cloud'
  onChangePassword?: () => void
  onClose: () => void
  onFeedback?: () => void
  onSignIn?: () => void
  onSignOut?: () => void
  onSwitchWinery?: () => void
  roleLabel?: string
  wineryName: string
}) {
  const canInstall = useInstallState()
  const [installed] = useState(isInstalled)
  const [showIosHint, setShowIosHint] = useState(false)
  const ios = isIosDevice()
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Element
      if (!menuRef.current?.contains(target) && !target.closest('.profile-button')) onClose()
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [onClose])

  const act = (action?: () => void) => () => {
    onClose()
    action?.()
  }

  return (
    <div aria-label="Account" className="account-menu" ref={menuRef} role="dialog">
      <header>
        <strong>{displayName}</strong>
        {email && <span>{email}</span>}
        <small>
          {mode === 'demo' ? 'Demo · saved in this browser' : `${wineryName}${roleLabel ? ` · ${roleLabel}` : ''}`}
        </small>
      </header>
      <div className="account-menu-actions">
        {mode === 'demo' && onSignIn && (
          <button className="account-primary" onClick={act(onSignIn)} type="button">
            <Icon name="cellar" size={15} />
            Sign in to a shared winery
          </button>
        )}
        {onSwitchWinery && (
          <button onClick={act(onSwitchWinery)} type="button">
            <Icon name="cellar" size={15} />
            Switch winery
          </button>
        )}
        {onChangePassword && (
          <button onClick={act(onChangePassword)} type="button">
            <Icon name="settings" size={15} />
            Change password
          </button>
        )}
        {onFeedback && (
          <button onClick={act(onFeedback)} type="button">
            <Icon name="spark" size={15} />
            Send feedback
          </button>
        )}
        {!installed && canInstall && (
          <button onClick={act(() => void promptInstall())} type="button">
            <Icon name="download" size={15} />
            Install the app
          </button>
        )}
        {!installed && !canInstall && ios && (
          <button onClick={() => setShowIosHint((value) => !value)} type="button">
            <Icon name="download" size={15} />
            Add to Home Screen
          </button>
        )}
        {showIosHint && (
          <p className="account-hint">
            In Safari, tap the Share button, then <b>Add to Home Screen</b>. The app then opens full
            screen like any other app.
          </p>
        )}
        {onSignOut && (
          <button onClick={act(onSignOut)} type="button">
            <Icon name="arrow-left" size={15} />
            Sign out
          </button>
        )}
      </div>
    </div>
  )
}

export function FeedbackDialog({
  onClose,
  onSend,
}: {
  onClose: () => void
  onSend: (message: string) => Promise<void>
}) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <ModalFrame eyebrow="BETA" onClose={onClose} title="Send feedback">
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          if (!message.trim()) {
            setError('Write a few words first.')
            return
          }
          setSending(true)
          setError(null)
          try {
            await onSend(message.trim())
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'Feedback could not be sent.')
            setSending(false)
          }
        }}
      >
        <div className="form-stack">
          <label>
            <span>What worked, what didn't, or what's missing?</span>
            <textarea
              autoFocus
              maxLength={4000}
              onChange={(event) => setMessage(event.target.value)}
              rows={6}
              value={message}
            />
          </label>
          <p className="feedback-note">
            The screen you're on and your browser are included to help find problems.
          </p>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" disabled={sending} type="submit">
            <Icon name="check" size={16} />
            {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}
