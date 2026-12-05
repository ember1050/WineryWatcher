import { useEffect, useId, useRef, type ReactNode } from 'react'
import { strings } from '../strings'
import { Button } from './Button'
import { cx } from './cx'
import styles from './Dialog.module.css'

/**
 * A modal dialog on a dark surface. The browser keeps focus inside it and
 * Escape calls onClose; render it only while it's open.
 */
export function Dialog({
  children,
  eyebrow,
  onClose,
  title,
  wide = false,
}: {
  children: ReactNode
  eyebrow?: string
  onClose: () => void
  title: string
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  return (
    <dialog
      aria-labelledby={titleId}
      className={cx(styles.dialog, wide && styles.wide)}
      data-surface="dark"
      onCancel={(event) => {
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
        <Button aria-label={strings.common.close} icon="close" onClick={onClose} variant="ghost" />
      </header>
      <div className={styles.body}>{children}</div>
    </dialog>
  )
}

/** The row of buttons at the end of a dialog's form. */
export function DialogFooter({ children }: { children: ReactNode }) {
  return <div className={styles.footer}>{children}</div>
}
