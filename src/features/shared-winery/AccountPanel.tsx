import type { SupabaseClient } from '@supabase/supabase-js'
import { useState } from 'react'
import { toCloudError, updateMember, type Member } from '../../storage/cloud/api'
import { strings } from '../../strings'
import { useWinery } from '../../systems/winery'
import { Avatar } from '../../ui/Avatar'
import { Field } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input } from '../../ui/Input'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import { PasswordInput, type PasswordRule } from '../../ui/PasswordInput'
import styles from './AccountPanel.module.css'
import { newPasswordRules, passwordMinLength } from './passwordRules'

const a = strings.account
const m = strings.members
const eyebrow = strings.settings.page.sections.account

/** The signed-in member: the name on their records, the email they sign in with, their role, and their password. */
export function AccountPanel({
  client,
  email,
  me,
  onChanged,
  wineryId,
}: {
  client: SupabaseClient
  email: string
  me?: Member
  onChanged: () => Promise<void>
  wineryId: string
}) {
  const [name, setName] = useState(me?.displayName ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const newName = name.trim()
  const saveName = async (member: Member) => {
    setBusy(true)
    setError(null)
    try {
      await updateMember(client, wineryId, member.userId, member.role, newName)
      await onChanged()
    } catch (caught) {
      setError(toCloudError(caught as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Panel description={a.panel.description} eyebrow={eyebrow} title={a.panel.title}>
        {me && (
          <>
            <List label={a.panel.title} scroll={false}>
              <ListItem
                actions={
                  <span className={styles.role} title={m.roleHelp[me.role]}>
                    {m.roles[me.role]}
                  </span>
                }
                leading={<Avatar name={me.displayName} />}
                meta={email}
                title={me.displayName}
              />
            </List>
            <div className={styles.form}>
              <InlineForm
                error={error}
                onSubmit={() => void saveName(me)}
                submitDisabled={busy || !newName || newName === me.displayName}
                submitLabel={m.saveName}
              >
                <Field label={m.myName}>
                  <Input maxLength={80} onChange={(event) => setName(event.target.value)} value={name} />
                </Field>
              </InlineForm>
            </div>
          </>
        )}
      </Panel>
      <PasswordPanel client={client} email={email} />
    </>
  )
}

const p = a.password

function passwordMessage(error: unknown) {
  const { code, message } = (error ?? {}) as { code?: string; message?: string }
  if (/failed to fetch|networkerror|load failed/i.test(message ?? '')) return p.offline
  if (code === 'same_password') return p.same
  if (code === 'weak_password') return strings.sharedWinery.auth.errors.weakPassword
  return message || p.failed
}

/** Changes the password after checking the current one. */
function PasswordPanel({ client, email }: { client: SupabaseClient; email: string }) {
  const { notify } = useWinery()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const change = async () => {
    setError(null)
    if (next.length < passwordMinLength) return setError(p.tooShort)
    if (next !== confirm) return setError(p.mismatch)
    setBusy(true)
    try {
      const check = await client.auth.signInWithPassword({ email, password: current })
      if (check.error) {
        setError(check.error.code === 'invalid_credentials' ? p.wrongCurrent : passwordMessage(check.error))
        return
      }
      const { error: updateError } = await client.auth.updateUser({ password: next })
      if (updateError) throw updateError
      setCurrent('')
      setNext('')
      setConfirm('')
      notify(p.changed)
    } catch (caught) {
      setError(passwordMessage(caught))
    } finally {
      setBusy(false)
    }
  }
  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string,
    rules?: PasswordRule[],
  ) => (
    <Field label={label}>
      <PasswordInput
        autoComplete={autoComplete}
        label={label}
        minLength={autoComplete === 'new-password' ? passwordMinLength : undefined}
        onChange={(event) => onChange(event.target.value)}
        required
        rules={rules}
        value={value}
      />
    </Field>
  )
  return (
    <Panel eyebrow={eyebrow} title={p.title}>
      <div className={styles.form}>
        <InlineForm error={error} onSubmit={() => void change()} submitDisabled={busy} submitLabel={p.submit}>
          {field(p.current, current, setCurrent, 'current-password')}
          {field(p.next, next, setNext, 'new-password', newPasswordRules(next))}
          {field(p.confirm, confirm, setConfirm, 'new-password', [
            { text: strings.common.password.matches, met: confirm !== '' && confirm === next },
          ])}
        </InlineForm>
      </div>
    </Panel>
  )
}
