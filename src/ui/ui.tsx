import { useEffect, useRef, type ReactNode } from 'react'
import { openModal } from './focus'
import { strings } from '../strings'

export type IconName =
  | 'activity'
  | 'alert'
  | 'arrow-left'
  | 'arrow-right'
  | 'bars'
  | 'batches'
  | 'bell'
  | 'calendar'
  | 'cellar'
  | 'check'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'clipboard'
  | 'clock'
  | 'close'
  | 'collapse'
  | 'copy'
  | 'download'
  | 'expand'
  | 'eye'
  | 'eye-off'
  | 'file'
  | 'first'
  | 'flask'
  | 'grip'
  | 'help'
  | 'last'
  | 'level'
  | 'magnet'
  | 'merge'
  | 'minus'
  | 'more'
  | 'pencil'
  | 'plus'
  | 'print'
  | 'redo-arrow'
  | 'resize'
  | 'rotate'
  | 'search'
  | 'settings'
  | 'share'
  | 'spark'
  | 'split'
  | 'sulfur'
  | 'team'
  | 'trash'
  | 'treatment'
  | 'undo'
  | 'undo-arrow'
  | 'vessels'
  | 'water'
  | 'zoom-in'
  | 'zoom-out'

export function Icon({
  name,
  size = 20,
  strokeWidth = 1.8,
}: {
  name: IconName
  size?: number
  strokeWidth?: number
}) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeWidth,
  }

  return (
    <svg
      aria-hidden="true"
      className="icon"
      data-icon={name}
      height={size}
      viewBox="0 0 24 24"
      width={size}
    >
      {name === 'cellar' && (
        <>
          <rect {...common} height="7" rx="2" width="7" x="3" y="3" />
          <rect {...common} height="7" rx="2" width="7" x="14" y="3" />
          <rect {...common} height="7" rx="2" width="7" x="3" y="14" />
          <rect {...common} height="7" rx="2" width="7" x="14" y="14" />
        </>
      )}
      {name === 'vessels' && (
        <>
          <path {...common} d="M7 5c0-1.1 2.2-2 5-2s5 .9 5 2v14c0 1.1-2.2 2-5 2s-5-.9-5-2V5Z" />
          <path {...common} d="M7 5c0 1.1 2.2 2 5 2s5-.9 5-2M7 17c0 1.1 2.2 2 5 2s5-.9 5-2" />
        </>
      )}
      {name === 'batches' && (
        <>
          <path {...common} d="M12 2s6 7 6 12a6 6 0 0 1-12 0c0-5 6-12 6-12Z" />
          <path {...common} d="M9 15c.8 1.7 2.2 2.5 4.2 2.2" />
        </>
      )}
      {name === 'clipboard' && (
        <>
          <rect {...common} height="17" rx="2" width="14" x="5" y="4" />
          <path {...common} d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4" />
        </>
      )}
      {/* A dropper letting a drop fall: something added to the wine. Readings keep the flask. */}
      {name === 'treatment' && (
        <>
          <g transform="rotate(45 12 12)">
            <path {...common} d="M8.5 8.5v-3a3.5 3.5 0 0 1 7 0v3M6.5 8.5h11M9.5 8.5V16l2.5 3.5 2.5-3.5V8.5" />
          </g>
          <path {...common} d="M5.5 18.3s-1.5 1.8-1.5 2.8a1.5 1.5 0 0 0 3 0c0-1-1.5-2.8-1.5-2.8Z" />
        </>
      )}
      {name === 'settings' && (
        <>
          <circle {...common} cx="12" cy="12" r="3" />
          <path {...common} d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1A7 7 0 0 0 15 6l-.4-2.6h-4L10 6a7 7 0 0 0-1.5 1.1l-2.4-1-2 3.4L6.2 11a7 7 0 0 0 0 2l-2.1 1.5 2 3.4 2.4-1A7 7 0 0 0 10 18l.5 2.6h4L15 18a7 7 0 0 0 1.5-1.1l2.4 1 2-3.4-2-1.5a7 7 0 0 0 .1-1Z" />
        </>
      )}
      {name === 'search' && (
        <>
          <circle {...common} cx="10.5" cy="10.5" r="6.5" />
          <path {...common} d="m16 16 5 5" />
        </>
      )}
      {name === 'zoom-in' && (
        <>
          <circle {...common} cx="10.5" cy="10.5" r="6.5" />
          <path {...common} d="m16 16 5 5M10.5 7.5v6M7.5 10.5h6" />
        </>
      )}
      {name === 'zoom-out' && (
        <>
          <circle {...common} cx="10.5" cy="10.5" r="6.5" />
          <path {...common} d="m16 16 5 5M7.5 10.5h6" />
        </>
      )}
      {name === 'bell' && (
        <>
          <path {...common} d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path {...common} d="M10 21h4" />
        </>
      )}
      {name === 'alert' && (
        <>
          <path {...common} d="M12 3 2.8 19h18.4L12 3Z" />
          <path {...common} d="M12 9v4M12 17h.01" />
        </>
      )}
      {name === 'calendar' && (
        <>
          <rect {...common} height="17" rx="2" width="18" x="3" y="4" />
          <path {...common} d="M8 2v4M16 2v4M3 9h18" />
        </>
      )}
      {name === 'file' && (
        <>
          <path {...common} d="M6 3h8l4 4v14H6V3Z" />
          <path {...common} d="M14 3v4h4M9 12h6M9 16h6" />
        </>
      )}
      {name === 'bars' && <path {...common} d="M4 20h16M7 16v-5M12 16V6M17 16V9" />}
      {/* The handle that drags a row into order: three lines. */}
      {name === 'grip' && <path {...common} d="M5 8h14M5 12h14M5 16h14" />}
      {name === 'plus' && <path {...common} d="M12 5v14M5 12h14" />}
      {name === 'minus' && <path {...common} d="M5 12h14" />}
      {/* Copying: a second sheet behind the first. */}
      {name === 'copy' && (
        <>
          <rect {...common} height="12" rx="2" width="12" x="9" y="9" />
          <path {...common} d="M15 5.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h.5" />
        </>
      )}
      {/* More actions: three dots in a row. */}
      {name === 'more' && <path {...common} d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth={3} />}
      {/* Tips: a question mark in a circle. */}
      {name === 'help' && (
        <>
          <circle {...common} cx="12" cy="12" r="9" />
          <path {...common} d="M9.5 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.3 2.2-2.3 3.6M12 17h.01" />
        </>
      )}
      {name === 'resize' && <path {...common} d="M21 7 7 21M21 12l-9 9M21 17l-4 4" />}
      {/* A quarter turn clockwise: a circling arrow. */}
      {name === 'rotate' && <path {...common} d="M17.9 17.2A7.9 7.9 0 1 1 19.5 9.5M19.5 4.5v5h-5" />}
      {name === 'close' && <path {...common} d="m6 6 12 12M18 6 6 18" />}
      {name === 'expand' && <path {...common} d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />}
      {name === 'collapse' && <path {...common} d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />}
      {name === 'check' && <path {...common} d="m5 12 4 4L19 6" />}
      {name === 'chevron-right' && <path {...common} d="m9 5 7 7-7 7" />}
      {name === 'chevron-left' && <path {...common} d="m15 5-7 7 7 7" />}
      {name === 'chevron-down' && <path {...common} d="m5 9 7 7 7-7" />}
      {name === 'first' && <path {...common} d="M6 5v14M18 5l-7 7 7 7" />}
      {name === 'last' && <path {...common} d="M18 5v14M6 5l7 7-7 7" />}
      {name === 'arrow-left' && <path {...common} d="m15 18-6-6 6-6M9 12h11" />}
      {name === 'arrow-right' && <path {...common} d="m9 6 6 6-6 6M15 12H4" />}
      {name === 'merge' && (
        <>
          <path {...common} d="M7 3v4a5 5 0 0 0 5 5 5 5 0 0 0 5-5V3" />
          <path {...common} d="M12 12v9m-3-3 3 3 3-3" />
        </>
      )}
      {name === 'split' && (
        <>
          <path {...common} d="M12 3v9" />
          <path {...common} d="M7 21v-4a5 5 0 0 1 5-5 5 5 0 0 1 5 5v4" />
          <path {...common} d="m4 18 3 3 3-3M14 18l3 3 3-3" />
        </>
      )}
      {/* Sulfur burned in a barrel: a flame. Holding water: waves, as a drop already means batches. */}
      {name === 'sulfur' && (
        <path {...common} d="M12 3c.6 3.2 4.5 5.4 4.5 10a4.5 4.5 0 0 1-9 0c0-2.6 1.5-4.4 2.8-5.6.2 1.7 1 2.8 2.2 3.3C12.3 8.2 11.4 5.6 12 3Z" />
      )}
      {name === 'water' && (
        <path {...common} d="M3 8c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0M3 12.5c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0M3 17c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0" />
      )}
      {/* Snapping into line: a horseshoe magnet. */}
      {name === 'magnet' && (
        <>
          <path {...common} d="M5 3v9a7 7 0 0 0 14 0V3h-4v9a3 3 0 0 1-6 0V3Z" />
          <path {...common} d="M5 7h4M15 7h4" />
        </>
      )}
      {name === 'level' && (
        <>
          <path {...common} d="M7 3v16a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V3" />
          <path {...common} d="M7 11h10M17 7h-3M17 15h-3" />
        </>
      )}
      {name === 'clock' && (
        <>
          <circle {...common} cx="12" cy="12" r="9" />
          <path {...common} d="M12 7v5l3 2" />
        </>
      )}
      {name === 'undo' && (
        <>
          <path {...common} d="M4 4v5h5" />
          <path {...common} d="M4.5 9A8 8 0 1 1 4 13" />
        </>
      )}
      {/* Undo and Redo while editing: an arrow turning back, or on, beside the round one of Rotate. */}
      {name === 'undo-arrow' && <path {...common} d="M9 15 4 10l5-5M4 10h10a5 5 0 0 1 0 10h-3" />}
      {name === 'redo-arrow' && <path {...common} d="m15 15 5-5-5-5M20 10H10a5 5 0 0 0 0 10h3" />}
      {/* Delete: a bin. */}
      {name === 'trash' && <path {...common} d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />}
      {name === 'print' && (
        <>
          <path {...common} d="M7 8V3h10v5" />
          <path {...common} d="M7 17H4V8h16v9h-3" />
          <path {...common} d="M7 13h10v8H7v-8Z" />
        </>
      )}
      {name === 'team' && (
        <>
          <circle {...common} cx="9" cy="8" r="3.5" />
          <path {...common} d="M2.5 20a6.5 6.5 0 0 1 13 0" />
          <path {...common} d="M15.5 4.6a3.5 3.5 0 0 1 0 6.8M17.5 14.2A6.5 6.5 0 0 1 21.5 20" />
        </>
      )}
      {name === 'download' && (
        <>
          <path {...common} d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14" />
        </>
      )}
      {name === 'activity' && <path {...common} d="M3 12h4l2.5-7 5 14 2.5-7h4" />}
      {(name === 'eye' || name === 'eye-off') && (
        <>
          <path {...common} d="M2 12c2.5-4.5 6-7 10-7s7.5 2.5 10 7c-2.5 4.5-6 7-10 7s-7.5-2.5-10-7Z" />
          <circle {...common} cx="12" cy="12" r="3" />
          {name === 'eye-off' && <path {...common} d="m3 3 18 18" />}
        </>
      )}
      {name === 'pencil' && (
        <>
          <path {...common} d="m4 20 1-5L16 4l4 4L9 19l-5 1Z" />
          <path {...common} d="m14 6 4 4" />
        </>
      )}
      {name === 'flask' && (
        <>
          <path {...common} d="M9 3h6M10 3v5l-5 9a2.5 2.5 0 0 0 2.2 4h9.6A2.5 2.5 0 0 0 19 17l-5-9V3" />
          <path {...common} d="M8 15h8" />
        </>
      )}
      {name === 'share' && (
        <>
          <path {...common} d="M12 15V3M7 8l5-5 5 5" />
          <path {...common} d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
        </>
      )}
      {name === 'spark' && (
        <>
          <path {...common} d="m12 2 1.2 4.8L18 8l-4.8 1.2L12 14l-1.2-4.8L6 8l4.8-1.2L12 2Z" />
          <path {...common} d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z" />
        </>
      )}
    </svg>
  )
}

/** An empty alt marks the logo as decoration: the heading or button label beside it names the app. */
const decorative = ''

/** The WineryWatcher logo: the same picture as the browser tab's icon. */
export function BrandMark() {
  return <img alt={decorative} className="brand-mark" src={`${import.meta.env.BASE_URL}icon.svg`} />
}

/** A centred message shown while the app loads or after a failure. */
export function FullScreenMessage({
  children,
  role = 'status',
  title,
}: {
  children?: ReactNode
  role?: 'status' | 'alert'
  title: string
}) {
  return (
    <div className="full-screen-message" role={role}>
      <BrandMark />
      <h1>{title}</h1>
      {children}
    </div>
  )
}

/**
 * A modal form, such as an operation on a batch. It's the browser's own modal
 * dialog, so Escape, or Back on Android, closes it like the Close button.
 */
export function ModalFrame({
  children,
  className,
  detail,
  eyebrow,
  onClose,
  title,
  wide = false,
}: {
  children: ReactNode
  className?: string
  /** A line under the title. */
  detail?: string
  eyebrow: string
  onClose: () => void
  title: string
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => openModal(ref.current), [])
  return (
    <dialog
      aria-label={title}
      className={`modal-backdrop ${className ?? ''}`}
      onCancel={(event) => {
        // React passes cancel on to the dialogs around this one; only this one closes.
        event.stopPropagation()
        event.preventDefault()
        onClose()
      }}
      ref={ref}
    >
      <section className={`modal ${wide ? 'modal-wide' : 'modal-compact'}`} data-surface="dark">
        <div className="modal-header">
          <div>
            <p>{eyebrow}</p>
            <h2>{title}</h2>
            {detail && <p className="modal-detail">{detail}</p>}
          </div>
          <button
            aria-label={strings.common.close}
            className="icon-button"
            onClick={onClose}
            title={strings.common.close}
            type="button"
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}

/**
 * A short message at the foot of the screen. It's a popover, so it shows above
 * a dialog that's already open; give each message its own key.
 */
export function Toast({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = ref.current
    if (node && 'showPopover' in node) node.showPopover()
  }, [])
  return (
    <div className={`toast${warning ? ' toast-warning' : ''}`} popover="manual" ref={ref} role="status">
      <span>
        <Icon name={warning ? 'alert' : 'check'} size={16} strokeWidth={2.2} />
      </span>
      {children}
    </div>
  )
}
