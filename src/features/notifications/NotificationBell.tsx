import { useEffect, useRef, useState } from 'react'
import { formatDateTime } from '../../domain/domain'
import type { AppNotification } from '../../domain/notifications'
import { Icon, type IconName } from '../../ui/ui'
import './NotificationBell.css'

const icons: Record<AppNotification['kind'], IconName> = {
  'behind-plan': 'activity',
  temperature: 'alert',
  overdue: 'clipboard',
  assigned: 'clipboard',
  'low-stock': 'treatment',
  expiring: 'calendar',
  'sulfur-due': 'sulfur',
  'top-up-due': 'water',
}

export function NotificationBell({
  notifications,
  onMarkAllRead,
  onSelect,
  readIds,
}: {
  notifications: AppNotification[]
  onMarkAllRead: () => void
  onSelect: (notification: AppNotification) => void
  readIds: string[]
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const read = new Set(readIds)
  const unread = notifications.filter((item) => !read.has(item.id)).length

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <div className="notification-wrap" ref={wrapRef}>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifications, ${unread} unread`}
        className="icon-button notification-button"
        onClick={() => setOpen((current) => !current)}
        title="Notifications"
        type="button"
      >
        <Icon name="bell" />
        {unread > 0 && <span />}
      </button>
      {open && (
        <section aria-label="Notifications" className="notification-panel" role="dialog">
          <header>
            <div>
              <strong>Notifications</strong>
              <span>
                {notifications.length === 0
                  ? 'All clear'
                  : `${unread} unread of ${notifications.length}`}
              </span>
            </div>
            <button disabled={unread === 0} onClick={onMarkAllRead} type="button">
              Mark all read
            </button>
          </header>
          {notifications.length === 0 ? (
            <p className="notification-empty">Nothing needs attention right now.</p>
          ) : (
            <ul>
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button
                    className={`notification-item ${notification.severity} ${
                      read.has(notification.id) ? 'read' : 'unread'
                    }`}
                    onClick={() => {
                      onSelect(notification)
                      setOpen(false)
                    }}
                    type="button"
                  >
                    <span className="notification-icon">
                      <Icon name={icons[notification.kind]} size={15} />
                    </span>
                    <span className="notification-copy">
                      <strong>{notification.title}</strong>
                      <small>{notification.detail}</small>
                      {notification.at && <time dateTime={notification.at}>{formatDateTime(notification.at)}</time>}
                    </span>
                    {!read.has(notification.id) && (
                      <i aria-label="Unread" className="notification-unread" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <footer>
            Shown in the app. Email and push delivery come with shared winery
            accounts.
          </footer>
        </section>
      )}
    </div>
  )
}
