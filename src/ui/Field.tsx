import type { InputHTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'
import styles from './Field.module.css'

/** A labelled form control with an optional hint or error underneath. */
export function Field({
  children,
  className,
  error,
  hint,
  label,
  wide = false,
}: {
  children: ReactNode
  className?: string
  error?: ReactNode
  hint?: ReactNode
  label: ReactNode
  /** Takes the whole row of a FormGrid or InlineForm. */
  wide?: boolean
}) {
  return (
    <label className={cx(styles.field, className)} data-wide={wide || undefined}>
      <span className={styles.label}>{label}</span>
      {children}
      {hint && <small className={styles.hint}>{hint}</small>}
      {error && <small className={styles.error}>{error}</small>}
    </label>
  )
}

/** A checkbox with its label beside it. */
export function CheckboxField({
  label,
  wide = false,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode
  /** Takes the whole row of a FormGrid or InlineForm. */
  wide?: boolean
}) {
  return (
    <label className={styles.check} data-check data-wide={wide || undefined}>
      <input type="checkbox" {...input} />
      {label}
    </label>
  )
}

/** A form-level error message. */
export function FormError({ children }: { children: ReactNode }) {
  return (
    <p className={styles.error} role="alert">
      {children}
    </p>
  )
}
