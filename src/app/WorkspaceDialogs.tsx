import { formatNumber } from '../domain/format'
import { lotLabel } from '../domain/inventory'
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { formatDate, formatVolume, isWaiting, isWorkable, workOrderStatus, workOrderStatusLabel } from '../domain/domain'
import {
  canPromptInstall,
  isInstalled,
  isIosDevice,
  promptInstall,
  subscribeInstall,
} from './install'
import { ChoiceList } from '../ui/ChoiceList'
import { Icon, ModalFrame, type IconName } from '../ui/ui'
import { useTankSections } from '../systems/winery'
import { strings } from '../strings'
import type { BarrelCare, Batch, Cellar, InventoryLot, Vessel, WorkOrder } from '../domain/types'
import { isBarrel, type BarrelStorage } from '../domain/barrels'
import { storageStatus } from '../features/barrels/storageText'
import { emptyTankState, fillOrder } from '../features/tanks/fillCheck'
import { lastVesselId } from '../domain/packaging'
import { inUse } from '../domain/removal'
import { canBeClose, matchesWords, search, searchWords } from '../lib/search'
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
  /** Every tank, archived ones too: a finished batch is found by the tank it was last in. */
  vessels: Vessel[]
  workOrders: WorkOrder[]
}) {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => inputRef.current?.focus(), [])
  const sections = useTankSections()

  const words = searchWords(query)
  const go = (action: () => void) => () => {
    action()
    onClose()
  }
  const lastTankName = (batch: Batch) => vessels.find((vessel) => vessel.id === lastVesselId(batch))?.name

  // Every word in any order; a letter off only when nothing matches exactly (lib/search.ts).
  const groupsFor = (close: boolean): Array<{ label: string; results: SearchResult[] }> => {
    const matches = (...fields: Array<string | number | undefined>) => matchesWords(fields.join(' '), words, close)
    return [
      {
        label: 'Tanks',
        results: vessels
          .filter((vessel) => {
            if (!inUse(vessel)) return false
            const batch = batches.find((item) => item.id === vessel.batchId)
            return matches(vessel.name, sections.get(vessel.id)?.name, vessel.description, batch?.number, batch?.variety)
          })
          .map((vessel) => {
            const batch = batches.find((item) => item.id === vessel.batchId)
            return {
              key: `vessel-${vessel.id}`,
              icon: 'vessels' as const,
              title: vessel.name,
              detail: batch
                ? `${batch.number} · ${batch.variety} · ${formatVolume(batch.currentVolumeL)}`
                : [sections.get(vessel.id)?.name, 'empty'].filter(Boolean).join(' · '),
              open: go(() => onOpenVessel(vessel)),
            }
          }),
      },
      {
        label: 'Batches',
        results: batches
          .filter((batch) =>
            matches(
              batch.number,
              batch.variety,
              batch.designation,
              batch.category,
              batch.productionYear,
              // A finished batch is found by its bottling lot, and by the tank it was last in.
              batch.finish?.lot,
              batch.status === 'finished' ? lastTankName(batch) : undefined,
            ),
          )
          .map((batch) => ({
            key: `batch-${batch.id}`,
            icon: 'batches' as const,
            title: batch.number,
            detail: [
              batch.variety,
              batch.designation,
              ...(batch.status === 'finished'
                ? [strings.batches.list.finishedIn(lastTankName(batch)), batch.finish?.lot]
                : []),
            ]
              .filter(Boolean)
              .join(' · '),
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
            detail: [order.target, order.assignee, workOrderStatusLabel(workOrderStatus(order, now)).toLocaleLowerCase()].filter(Boolean).join(' · '),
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
            title: `${lot.product} · ${lotLabel(lot)}`,
            detail: `${formatNumber(lot.currentQuantity)} ${lot.unit} in stock`,
            open: go(() => onOpenLot(lot.id)),
          })),
      },
    ]
      .map((group) => ({ ...group, results: group.results.slice(0, 6) }))
      .filter((group) => group.results.length > 0)
  }
  const exactGroups = words.length === 0 ? [] : groupsFor(false)
  const closeGroups = words.length > 0 && exactGroups.length === 0 && canBeClose(words) ? groupsFor(true) : []
  const close = closeGroups.length > 0
  const groups = close ? closeGroups : exactGroups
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
        {words.length > 0 && groups.length === 0 && (
          <p className="search-empty">Nothing matches “{query.trim()}”.</p>
        )}
        {close && <p className="search-empty">{strings.common.closeMatches}</p>}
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

/**
 * Picks an active batch for something started from the + menu away from a
 * batch's page: grouped by cellar and sorted by tank, then those not in a tank.
 * Typing narrows the list, by number, variety, designation, or tank; Enter picks the first.
 */
export function ChooseBatchDialog({
  action,
  batches,
  cellars,
  onChoose,
  onClose,
  vessels,
}: {
  /** What the batch is for, such as Reading. */
  action: string
  batches: Batch[]
  cellars: Cellar[]
  onChoose: (batch: Batch) => void
  onClose: () => void
  vessels: Vessel[]
}) {
  const c = strings.create.chooseBatch
  const [query, setQuery] = useState('')
  const tankOf = (batch: Batch) => vessels.find((vessel) => vessel.id === batch.vesselId)
  // Work is done on a wine in several tanks through its parts.
  const active = batches.filter(isWorkable)
  const { found: shown, close } = search(active, (batch) => [batch.number, batch.variety, batch.designation, tankOf(batch)?.name].filter(Boolean).join(' '), query)
  const byTank = (left: Batch, right: Batch) =>
    (tankOf(left)?.name ?? '').localeCompare(tankOf(right)?.name ?? '', undefined, { numeric: true }) ||
    left.number.localeCompare(right.number, undefined, { numeric: true })
  const groups = [
    ...cellars.map((cellar) => ({ key: cellar.id, title: cellar.name, batches: shown.filter((batch) => tankOf(batch)?.cellarId === cellar.id) })),
    { key: 'not-in-tank', title: c.notInTank, batches: shown.filter((batch) => !tankOf(batch)) },
  ]
    .filter((group) => group.batches.length > 0)
    .map((group) => ({ ...group, batches: [...group.batches].sort(byTank) }))
  const first = groups[0]?.batches[0]

  return (
    <ModalFrame eyebrow={action.toLocaleUpperCase()} onClose={onClose} title={c.title}>
      <form
        className="tank-chooser"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          if (first) onChoose(first)
        }}
      >
        {active.length > 0 && (
          <label className="search-input">
            <Icon name="search" size={16} />
            <input aria-label={c.search} onChange={(event) => setQuery(event.target.value)} placeholder={c.search} value={query} />
          </label>
        )}
        {active.length === 0 ? (
          <p className="search-empty">{c.noBatches}</p>
        ) : (
          groups.length === 0 && <p className="search-empty">{c.none}</p>
        )}
        {close && <p className="search-empty">{strings.common.closeMatches}</p>}
        {groups.map((group) => (
          <section className="search-group" key={group.key}>
            <h3>{group.title}</h3>
            <ul>
              {group.batches.map((batch) => (
                <li key={batch.id}>
                  <button onClick={() => onChoose(batch)} type="button">
                    <Icon name="batches" size={15} />
                    <span>
                      <strong>{batch.number}</strong>
                      <small>{[tankOf(batch)?.name, batch.variety, formatVolume(batch.currentVolumeL)].filter(Boolean).join(' · ')}</small>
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

/** Picks an empty tank to start a batch in, or starts it without one. */
export function ChooseTankDialog({
  cellars,
  onChoose,
  onClose,
  onStartWithout,
  vessels,
}: {
  cellars: Cellar[]
  onChoose: (vessel: Vessel) => void
  onClose: () => void
  onStartWithout: () => void
  vessels: Vessel[]
}) {
  const w = strings.batches.waiting
  const sections = useTankSections()
  const byName = (left: Vessel, right: Vessel) =>
    left.name.localeCompare(right.name, undefined, { numeric: true })
  const groups = cellars
    .map((cellar) => ({
      cellar,
      tanks: vessels
        .filter((vessel) => vessel.cellarId === cellar.id && !vessel.batchId)
        .sort((left, right) => fillOrder(left) - fillOrder(right) || byName(left, right)),
    }))
    .filter((group) => group.tanks.length > 0)

  return (
    <ModalFrame eyebrow="START A BATCH" onClose={onClose} title="Choose an empty tank">
      <div className="tank-chooser">
        {groups.length === 0 && (
          <p className="search-empty">{strings.tanks.allFull}</p>
        )}
        {groups.map(({ cellar, tanks }) => (
          <section className="search-group" key={cellar.id}>
            <h3>{cellar.name}</h3>
            <ul>
              {tanks.map((vessel) => (
                <li key={vessel.id}>
                  <button onClick={() => onChoose(vessel)} type="button">
                    <Icon name="vessels" size={15} />
                    <span>
                      <strong>{vessel.name}</strong>
                      <small>
                        {[
                          sections.get(vessel.id)?.name,
                          formatVolume(vessel.capacityL),
                          emptyTankState(vessel, 'ready'),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section className="search-group">
          <h3>{w.notInTank}</h3>
          <ul>
            <li>
              <button onClick={onStartWithout} type="button">
                <Icon name="plus" size={15} />
                <span>
                  <strong>{w.startWithout}</strong>
                  <small>{w.startWithoutHint}</small>
                </span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </ModalFrame>
  )
}

/**
 * An empty tank, chosen while some batches aren't in a tank, or one that needs cleaning: start a new
 * batch in it, or put one of them in. One that needs cleaning is first offered its cleaning, and a
 * barrel in storage its drain and rinse.
 */
export function EmptyTankDialog({
  batches,
  barrelCare,
  cleaningOrder,
  now,
  onCare,
  onClose,
  onEditTank,
  onMarkClean,
  onOrderCleaning,
  onPutIn,
  onStart,
  storage,
  vessel,
}: {
  batches: Batch[]
  /** Weeks between sulfur burns and between top-ups, for an empty barrel's choices. */
  barrelCare?: { sulfurWeeks: number; topUpWeeks: number }
  /** The tank's open Cleaning order, opened rather than another made. */
  cleaningOrder?: Pick<WorkOrder, 'code'>
  /** For an empty barrel's status: how long ago its care was done, and how overdue the next is. */
  now: number
  /** For an empty barrel: burn sulfur in it, or fill or top up its holding water. */
  onCare?: (kind: BarrelCare) => void
  onClose: () => void
  /** Owners: leaves for the tank's own dialog, to fix or remove it. */
  onEditTank?: () => void
  /** For a tank that needs cleaning, or a barrel in storage: records it as cleaned, or drained and rinsed, now. */
  onMarkClean?: () => void
  /** For a tank that needs cleaning, or a barrel in storage: a Cleaning order for it, or its open one. */
  onOrderCleaning?: () => void
  onPutIn: (batchId: string) => void
  onStart: () => void
  storage?: BarrelStorage | null
  vessel: Vessel
}) {
  const w = strings.batches.waiting
  const b = strings.barrels
  const c = strings.tanks.cleaning
  const r = b.rinsing
  const waiting = batches.filter(isWaiting)
  // A barrel in storage is drained and rinsed rather than cleaned (Emma 2026-12-30, 5A).
  const stored = Boolean(onMarkClean) && vessel.cleanliness === 'stored'
  const dirty = Boolean(onMarkClean) && vessel.cleanliness !== 'clean' && !stored
  const status = isBarrel(vessel) ? storageStatus(storage ?? null, now) : null
  // The care that's due is picked out: sulfur or a top-up, or either when it isn't known how the barrel is kept.
  const dueCare: BarrelCare[] = !storage?.due
    ? []
    : storage.method === 'sulfur'
      ? ['sulfured']
      : storage.method === 'water'
        ? ['topped-up']
        : ['sulfured', 'holding-water']
  const care = (kind: BarrelCare, description: string, icon: 'sulfur' | 'water') => ({
    id: `care:${kind}`,
    title: b.action[kind],
    description,
    mark: <Icon name={icon} size={16} />,
    flag: dueCare.includes(kind) ? b.status.flag : undefined,
  })
  return (
    <ModalFrame eyebrow={w.emptyTankEyebrow} onClose={onClose} title={dirty ? c.needs(vessel.name) : stored ? r.title(vessel.name) : w.emptyTank(vessel.name)}>
      {status && (
        <div className={`empty-tank-storage ${status.tone}`}>
          <span aria-hidden="true" className="empty-tank-storage-mark">
            <Icon name={status.icon} size={16} />
          </span>
          <strong>{status.title}</strong>
          <span className="empty-tank-storage-detail">{status.detail}</span>
        </div>
      )}
      <ChoiceList
        choices={[
          ...(dirty || stored
            ? [
                { id: 'clean:mark', title: stored ? r.mark : c.mark, mark: <Icon name="spark" size={16} /> },
                ...(onOrderCleaning
                  ? [
                      cleaningOrder
                        ? { id: 'clean:order', title: c.open(cleaningOrder.code), description: stored ? r.ordered : c.ordered, mark: <Icon name="clipboard" size={16} /> }
                        : { id: 'clean:order', title: stored ? r.order : c.order, mark: <Icon name="clipboard" size={16} /> },
                    ]
                  : []),
                { id: '', title: c.startAnyway, mark: <Icon name="plus" size={16} /> },
              ]
            : [{ id: '', title: w.startNew, description: w.startNewHint(vessel.name), mark: <Icon name="plus" size={16} /> }]),
          ...waiting.map((batch) => ({
            id: batch.id,
            title: w.putInHere(batch.number),
            description: w.waitingSince(formatVolume(batch.currentVolumeL), batch.variety, formatDate(batch.startedAt)),
            mark: <Icon name="batches" size={16} />,
          })),
          ...(onCare && barrelCare
            ? [
                care('sulfured', b.choice.sulfured(barrelCare.sulfurWeeks), 'sulfur'),
                care('holding-water', b.choice['holding-water'](barrelCare.topUpWeeks), 'water'),
                ...(storage?.method === 'water' ? [care('topped-up', b.choice['topped-up'], 'water')] : []),
              ]
            : []),
        ]}
        label={w.choices}
        onChoose={(id) => {
          if (id === 'clean:mark') onMarkClean?.()
          else if (id === 'clean:order') onOrderCleaning?.()
          else if (id.startsWith('care:')) onCare?.(id.slice('care:'.length) as BarrelCare)
          else if (id) onPutIn(id)
          else onStart()
        }}
      />
      {onEditTank && (
        <div className="modal-footer">
          <button className="secondary-button footer-start" onClick={onEditTank} type="button">
            <Icon name="pencil" size={16} />
            {strings.tanks.editTitle}
          </button>
        </div>
      )}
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
  onClose,
  onFeedback,
  onOpenDemo,
  onOpenSettings,
  onSignIn,
  onSignOut,
  onSwitchWinery,
  roleLabel,
  wineryName,
}: {
  displayName: string
  email?: string
  mode: 'demo' | 'cloud'
  onClose: () => void
  onFeedback?: () => void
  onOpenDemo?: () => void
  /** Opens Settings: the account, the team, and winery preferences. */
  onOpenSettings: () => void
  onSignIn?: () => void
  onSignOut?: () => void
  onSwitchWinery?: () => void
  roleLabel?: string
  wineryName: string
}) {
  const a = strings.account
  const [iosBefore, iosAfter] = a.iosHint.split('{action}')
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
    <div aria-label={a.label} className="account-menu" ref={menuRef} role="dialog">
      <header>
        <strong>{displayName}</strong>
        {email && <span>{email}</span>}
        <small>
          {mode === 'demo' ? a.demoPlace : a.wineryPlace(wineryName, roleLabel)}
        </small>
      </header>
      <div className="account-menu-actions">
        {mode === 'demo' && onSignIn && (
          <button className="account-primary" onClick={act(onSignIn)} type="button">
            <Icon name="team" size={15} />
            {strings.welcome.team.title}
          </button>
        )}
        {onSwitchWinery && (
          <button onClick={act(onSwitchWinery)} type="button">
            <Icon name="cellar" size={15} />
            {a.switchWinery}
          </button>
        )}
        {onOpenDemo && (
          <button onClick={act(onOpenDemo)} type="button">
            <Icon name="spark" size={15} />
            {a.openDemo}
          </button>
        )}
        <button onClick={act(onOpenSettings)} type="button">
          <Icon name="settings" size={15} />
          {a.settings}
        </button>
        {onFeedback && (
          <button onClick={act(onFeedback)} type="button">
            <Icon name="spark" size={15} />
            {a.feedback}
          </button>
        )}
        {!installed && canInstall && (
          <button onClick={act(() => void promptInstall())} type="button">
            <Icon name="download" size={15} />
            {a.install}
          </button>
        )}
        {!installed && !canInstall && ios && (
          <button onClick={() => setShowIosHint((value) => !value)} type="button">
            <Icon name="download" size={15} />
            {a.addToHomeScreen}
          </button>
        )}
        {showIosHint && (
          <p className="account-hint">
            {iosBefore}
            <b>{a.addToHomeScreen}</b>
            {iosAfter}
          </p>
        )}
        {onSignOut && (
          <button onClick={act(onSignOut)} type="button">
            <Icon name="arrow-left" size={15} />
            {a.signOut}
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
          <p className="feedback-note">{strings.feedback.includes}</p>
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
