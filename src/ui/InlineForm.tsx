import type { ReactNode } from 'react'
import { strings } from '../strings'
import { Button } from './Button'
import { FormError } from './Field'
import styles from './InlineForm.module.css'

/** Fields in a row that wraps, with the buttons at the end and any error underneath. */
export function InlineForm({
  children,
  error,
  onCancel,
  onSubmit,
  submitDisabled = false,
  submitLabel,
}: {
  children: ReactNode
  error?: string | null
  /** Shows a Cancel button. */
  onCancel?: () => void
  onSubmit: () => void
  submitDisabled?: boolean
  submitLabel: string
}) {
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      {children}
      <div className={styles.buttons}>
        {onCancel && <Button onClick={onCancel}>{strings.common.cancel}</Button>}
        <Button disabled={submitDisabled} type="submit" variant="primary">
          {submitLabel}
        </Button>
      </div>
      {error && (
        <div className={styles.error}>
          <FormError>{error}</FormError>
        </div>
      )}
    </form>
  )
}
