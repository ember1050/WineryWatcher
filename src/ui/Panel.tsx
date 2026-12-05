import { useId, type ReactNode } from 'react'
import { cx } from './cx'
import styles from './Panel.module.css'

/** A titled section on a light page, named by its title. Pass `padded` to inset the content. */
export function Panel({
  actions,
  children,
  className,
  description,
  eyebrow,
  padded = false,
  title,
}: {
  actions?: ReactNode
  children?: ReactNode
  className?: string
  description?: ReactNode
  eyebrow?: ReactNode
  padded?: boolean
  title?: ReactNode
}) {
  const titleId = useId()
  return (
    <section aria-labelledby={title ? titleId : undefined} className={cx(styles.panel, className)}>
      {(title || eyebrow) && (
        <header className={styles.header}>
          <div>
            {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
            {title && (
              <h2 className={styles.title} id={titleId}>
                {title}
              </h2>
            )}
            {description && <p className={styles.description}>{description}</p>}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </header>
      )}
      {padded ? <div className={styles.body}>{children}</div> : children}
    </section>
  )
}
