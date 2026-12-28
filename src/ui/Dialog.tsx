import { useEffect, useId, useRef, type ReactNode } from 'react'
import { strings } from '../strings'
import { Button } from './Button'
import { cx } from './cx'
import styles from './Dialog.module.css'
import { openModal } from './focus'

/**
 * A modal dialog on a dark surface. The browser keeps focus inside it and
 * Escape calls onClose; render it only while it's open.
 */
export function Dialog({
  children,
  detail,
  eyebrow,
  onClose,
  size = 'regular',
  title,
}: {
  children: ReactNode
  /** Under the title, across the header: what the dialog acts on, such as the tanks it deletes. */
  detail?: ReactNode
  eyebrow?: string
  onClose: () => void
  /** Wide fits a form in two columns; full fits a cellar map. */
  size?: 'regular' | 'wide' | 'full'
  title: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => openModal(ref.current), [])
  return (
    <dialog
      aria-labelledby={titleId}
      className={cx(styles.dialog, size !== 'regular' && styles[size])}
      data-surface="dark"
      onCancel={(event) => {
        // React passes cancel on to the dialogs around this one; only this one closes.
        event.stopPropagation()
        event.preventDefault()
        onClose()
      }}
      ref={ref}
    >
      <header className={styles.header}>
        <div>
          {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
          <h2 className={styles.title} id={titleId}>
            {title}
          </h2>
        </div>
        <Button aria-label={strings.common.close} icon="close" onClick={onClose} title={strings.common.close} variant="ghost" />
        {detail && <div className={styles.detail}>{detail}</div>}
      </header>
      <div className={styles.body}>{children}</div>
    </dialog>
  )
}

/** The row of buttons at the end of a dialog's form. */
export function DialogFooter({ children }: { children: ReactNode }) {
  return <div className={styles.footer}>{children}</div>
}
