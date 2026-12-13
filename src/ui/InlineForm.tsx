import { useEffect, useRef, type ReactNode } from 'react'
import { strings } from '../strings'
import { Button } from './Button'
import { FormError } from './Field'
import { focusFirstField } from './focus'
import styles from './InlineForm.module.css'

/** Fields in a row that wraps, with the buttons at the end and any error underneath. */
export function InlineForm({
  children,
  error,
  focusFirst = false,
  onCancel,
  onSubmit,
  submitDisabled = false,
  submitLabel,
}: {
  children: ReactNode
  error?: string | null
  /** For a form that appears when asked for: on a computer, focus starts in its first field. */
  focusFirst?: boolean
  /** Shows a Cancel button. */
  onCancel?: () => void
  onSubmit: () => void
  submitDisabled?: boolean
  submitLabel: string
}) {
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (focusFirst) focusFirstField(ref.current)
  }, [focusFirst])
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
      ref={ref}
    >
      {children}
      <div className={styles.buttons}>
        {onCancel && <Button onClick={onCancel}>{strings.common.cancel}</Button>}
        <Button disabled={submitDisabled} icon="check" type="submit" variant="primary">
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
