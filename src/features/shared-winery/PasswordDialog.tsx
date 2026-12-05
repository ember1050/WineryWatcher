import type { SupabaseClient } from '@supabase/supabase-js'
import { useState } from 'react'
import { Icon, ModalFrame } from '../../ui/ui'

function passwordMessage(error: unknown) {
  const { code, message } = (error ?? {}) as { code?: string; message?: string }
  if (/failed to fetch|networkerror|load failed/i.test(message ?? '')) {
    return "You're offline. Check your connection and try again."
  }
  if (code === 'same_password') return 'Choose a password that differs from your current one.'
  if (code === 'weak_password') return 'Choose a longer password of at least 8 characters.'
  return message || 'Your password could not be changed.'
}

/** Changes the signed-in member's password after checking the current one. */
export function PasswordDialog({
  client,
  email,
  onClose,
  onChanged,
}: {
  client: SupabaseClient
  email: string
  onClose: () => void
  onChanged: () => void
}) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <ModalFrame eyebrow="ACCOUNT" onClose={onClose} title="Change password">
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          setError(null)
          if (next.length < 8) {
            setError('Choose a new password of at least 8 characters.')
            return
          }
          if (next !== confirm) {
            setError("The new passwords don't match.")
            return
          }
          setBusy(true)
          try {
            const check = await client.auth.signInWithPassword({ email, password: current })
            if (check.error) {
              setError(
                check.error.code === 'invalid_credentials'
                  ? "Your current password isn't right."
                  : passwordMessage(check.error),
              )
              setBusy(false)
              return
            }
            const { error: updateError } = await client.auth.updateUser({ password: next })
            if (updateError) throw updateError
            onChanged()
          } catch (caught) {
            setError(passwordMessage(caught))
            setBusy(false)
          }
        }}
      >
        <div className="form-stack">
          <label>
            <span>Current password</span>
            <input
              autoComplete="current-password"
              onChange={(event) => setCurrent(event.target.value)}
              required
              type="password"
              value={current}
            />
          </label>
          <label>
            <span>New password</span>
            <input
              autoComplete="new-password"
              minLength={8}
              onChange={(event) => setNext(event.target.value)}
              required
              type="password"
              value={next}
            />
          </label>
          <label>
            <span>Confirm new password</span>
            <input
              autoComplete="new-password"
              minLength={8}
              onChange={(event) => setConfirm(event.target.value)}
              required
              type="password"
              value={confirm}
            />
          </label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" disabled={busy} type="submit">
            <Icon name="check" size={16} />
            {busy ? 'Changing…' : 'Change password'}
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}
