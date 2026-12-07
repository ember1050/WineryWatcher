import type { ReactNode } from 'react'
import styles from './ScreenCard.module.css'

/**
 * A full-page card for steps before a winery opens, such as choosing the demo,
 * signing in, or creating a winery. Named by its title.
 */
export function ScreenCard({
  children,
  eyebrow,
  footer,
  subtitle,
  title,
}: {
  children: ReactNode
  eyebrow: string
  footer?: ReactNode
  subtitle?: string
  title: string
}) {
  return (
    <main className={styles.screen}>
      <section aria-label={title} className={styles.card} data-surface="dark">
        <header className={styles.header}>
          <span aria-hidden="true" className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <div>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h1 className={styles.title}>{title}</h1>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </section>
    </main>
  )
}
