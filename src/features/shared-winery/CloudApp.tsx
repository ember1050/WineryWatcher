import type { AuthError, Session, SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Workspace } from '../../app/Workspace'
import { setActorName } from '../../domain/domain'
import { setErrorReporter } from '../../app/errorReporting'
import { FullScreenMessage, Icon } from '../../ui/ui'
import { usePersistentState } from '../../storage/usePersistentState'
import {
  sampleWineryState,
  starterWineryState,
  wineryStateFromBackup,
  type WineryState,
} from '../../storage/wineryData'
import {
  acceptInvitation,
  applyChanges,
  createWinery,
  JOIN_TOKEN_KEY,
  listMyWineries,
  previewInvitation,
  reportClientError,
  sendFeedback,
  toCloudError,
  type InvitationPreview,
  type MyWinery,
} from '../../storage/cloud/api'
import { getClient } from '../../storage/cloud/client'
import { MembersPanel } from './MembersPanel'
import { PasswordDialog } from './PasswordDialog'
import { diffState, type RecordChange } from '../../storage/cloud/records'
import { useCloudWinery } from '../../storage/cloud/useCloudWinery'
import { strings } from '../../strings'
import './cloud.css'

export default function CloudApp({ onExitToDemo }: { onExitToDemo: () => void }) {
  const client = useMemo(() => getClient(), [])
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [joinToken, setJoinToken] = useState(() => sessionStorage.getItem(JOIN_TOKEN_KEY))

  useEffect(() => {
    let active = true
    void client.auth.getSession().then(({ data }) => {
      if (active) setSession(data.session)
    })
    // Only store the session here: Supabase calls inside this callback can deadlock.
    const { data } = client.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [client])

  const finishJoin = useCallback(() => {
    sessionStorage.removeItem(JOIN_TOKEN_KEY)
    setJoinToken(null)
  }, [])

  if (session === undefined) return <FullScreenMessage title="Opening WineryWatcher…" />
  if (!session) {
    return <AuthScreen client={client} invited={joinToken !== null} onExitToDemo={onExitToDemo} />
  }
  return (
    <SignedIn
      client={client}
      joinToken={joinToken}
      key={session.user.id}
      onExitToDemo={onExitToDemo}
      onJoinFinished={finishJoin}
      session={session}
    />
  )
}

function CloudScreen({
  children,
  footer,
  subtitle,
  title,
}: {
  children: ReactNode
  footer?: ReactNode
  subtitle?: string
  title: string
}) {
  return (
    <main className="cloud-screen">
      <section className="cloud-card" aria-label={title}>
        <header className="cloud-card-header">
          <span aria-hidden="true" className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <div>
            <p>WINERYWATCHER BETA</p>
            <h1>{title}</h1>
            {subtitle && <span>{subtitle}</span>}
          </div>
        </header>
        <div className="cloud-card-body">{children}</div>
        {footer && <footer className="cloud-card-footer">{footer}</footer>}
      </section>
    </main>
  )
}

function authMessage(error: unknown) {
  const { code, message } = (error ?? {}) as Partial<AuthError> & { message?: string }
  if (/failed to fetch|networkerror|load failed/i.test(message ?? '')) {
    return "You're offline. Check your connection and try again."
  }
  switch (code) {
    case 'invalid_credentials':
      return "That email and password don't match an account."
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Sign in instead.'
    case 'weak_password':
      return 'Choose a longer password of at least 8 characters.'
    case 'email_address_invalid':
      return 'Enter a valid email address.'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Too many attempts. Wait a minute, then try again.'
    case 'signup_disabled':
      return 'New accounts are closed right now.'
    default:
      return message || 'Something went wrong. Try again.'
  }
}

function AuthScreen({
  client,
  invited,
  onExitToDemo,
}: {
  client: SupabaseClient
  invited: boolean
  onExitToDemo: () => void
}) {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>(invited ? 'sign-up' : 'sign-in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setMessage(null)
    if (mode === 'sign-up' && !name.trim()) {
      setError('Enter your name. It appears on the records you make.')
      return
    }
    if (mode === 'sign-up' && password.length < 8) {
      setError('Choose a password of at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'sign-in') {
        const { error: signInError } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (signInError) throw signInError
      } else {
        const { data, error: signUpError } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() } },
        })
        if (signUpError) throw signUpError
        if (!data.session) setMessage('Check your email to confirm your account, then sign in.')
      }
    } catch (caught) {
      setError(authMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <CloudScreen
      footer={
        <button className="cloud-link" onClick={onExitToDemo} type="button">
          <Icon name="arrow-left" size={14} />
          Back to the demo
        </button>
      }
      subtitle="Shared wineries keep every member's records in sync."
      title={mode === 'sign-in' ? 'Sign in' : 'Create your account'}
    >
      {invited && (
        <p className="cloud-note" role="note">
          You've been invited to a winery. Sign in or create an account to join it.
        </p>
      )}
      <div className="cloud-tabs" role="tablist">
        <button
          aria-selected={mode === 'sign-in'}
          className={mode === 'sign-in' ? 'active' : undefined}
          onClick={() => setMode('sign-in')}
          role="tab"
          type="button"
        >
          Sign in
        </button>
        <button
          aria-selected={mode === 'sign-up'}
          className={mode === 'sign-up' ? 'active' : undefined}
          onClick={() => setMode('sign-up')}
          role="tab"
          type="button"
        >
          Create account
        </button>
      </div>
      <form className="cloud-form form-stack" onSubmit={submit}>
        {mode === 'sign-up' && (
          <label>
            <span>Your name</span>
            <input
              autoComplete="name"
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
        )}
        <label>
          <span>Email</span>
          <input
            autoComplete="email"
            inputMode="email"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </label>
        <label>
          <span>Password</span>
          <input
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            minLength={mode === 'sign-up' ? 8 : undefined}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        {message && <p className="cloud-note">{message}</p>}
        <button className="primary-button cloud-submit" disabled={busy} type="submit">
          {busy ? 'One moment…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
        </button>
        {mode === 'sign-in' && (
          <p className="cloud-hint">
            Forgot your password? Email resets aren't switched on during the beta yet, so contact
            whoever runs your beta.
          </p>
        )}
      </form>
    </CloudScreen>
  )
}

function SignedIn({
  client,
  joinToken,
  onExitToDemo,
  onJoinFinished,
  session,
}: {
  client: SupabaseClient
  joinToken: string | null
  onExitToDemo: () => void
  onJoinFinished: () => void
  session: Session
}) {
  const userId = session.user.id
  const [wineryId, setWineryId] = usePersistentState<string | null>(
    `winerywatcher.cloud.${userId}.winery`,
    null,
  )
  const userName =
    (session.user.user_metadata?.display_name as string | undefined)?.trim() ||
    session.user.email?.split('@')[0] ||
    ''
  const signOut = useCallback(async () => {
    await client.auth.signOut({ scope: 'local' })
  }, [client])

  if (joinToken) {
    return (
      <JoinScreen
        client={client}
        defaultName={userName}
        onDone={(joinedId) => {
          onJoinFinished()
          if (joinedId) setWineryId(joinedId)
        }}
        token={joinToken}
      />
    )
  }
  if (!wineryId) {
    return (
      <WineryPicker
        client={client}
        email={session.user.email ?? ''}
        onExitToDemo={onExitToDemo}
        onOpen={setWineryId}
        onSignOut={signOut}
        userName={userName}
      />
    )
  }
  return (
    <CloudWorkspace
      client={client}
      key={wineryId}
      onLeave={() => setWineryId(null)}
      onSignOut={signOut}
      session={session}
      wineryId={wineryId}
    />
  )
}

const inviteStatusMessages: Record<Exclude<InvitationPreview['status'], 'open'>, string> = {
  revoked: 'This invite was cancelled. Ask the winery owner for a new link.',
  accepted: 'This invite has already been used. Ask the winery owner for a new link.',
  expired: 'This invite has expired. Ask the winery owner for a new link.',
}

function JoinScreen({
  client,
  defaultName,
  onDone,
  token,
}: {
  client: SupabaseClient
  defaultName: string
  onDone: (wineryId: string | null) => void
  token: string
}) {
  const [preview, setPreview] = useState<InvitationPreview | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [name, setName] = useState(defaultName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    previewInvitation(client, token)
      .then((result) => {
        if (active) setPreview(result)
      })
      .catch((caught) => {
        if (active) setLoadError(toCloudError(caught as Error).message)
      })
    return () => {
      active = false
    }
  }, [client, token])

  const later = (
    <button className="cloud-link" onClick={() => onDone(null)} type="button">
      Not now
    </button>
  )

  if (loadError) {
    return (
      <CloudScreen footer={later} title="Couldn't check the invite">
        <p className="form-error">{loadError}</p>
        <button className="primary-button" onClick={() => window.location.reload()} type="button">
          Try again
        </button>
      </CloudScreen>
    )
  }
  if (preview === undefined) return <FullScreenMessage title="Checking your invite…" />
  if (preview === null) {
    return (
      <CloudScreen footer={later} title="Invite not found">
        <p>This invite link isn't valid. Check that you copied all of it.</p>
      </CloudScreen>
    )
  }
  if (preview.alreadyMember) {
    return (
      <CloudScreen title={preview.wineryName}>
        <p>You're already a member of this winery.</p>
        <button className="primary-button" onClick={() => onDone(preview.wineryId)} type="button">
          Open {preview.wineryName}
        </button>
      </CloudScreen>
    )
  }
  if (preview.status !== 'open') {
    return (
      <CloudScreen footer={later} title={preview.wineryName}>
        <p>{inviteStatusMessages[preview.status]}</p>
      </CloudScreen>
    )
  }

  return (
    <CloudScreen
      footer={later}
      subtitle={`You're invited as ${strings.members.roles[preview.role].toLocaleLowerCase()}.`}
      title={`Join ${preview.wineryName}`}
    >
      <form
        className="cloud-form form-stack"
        onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          setError(null)
          try {
            onDone(await acceptInvitation(client, token, name.trim()))
          } catch (caught) {
            setError(toCloudError(caught as Error).message)
            setBusy(false)
          }
        }}
      >
        <label>
          <span>Your name at this winery</span>
          <input
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            placeholder={preview.displayName}
            value={name}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="primary-button cloud-submit" disabled={busy} type="submit">
          {busy ? 'Joining…' : 'Join winery'}
        </button>
      </form>
    </CloudScreen>
  )
}

type StartingPoint = 'sample' | 'starter' | 'backup'

const startingPoints: Array<{ id: StartingPoint; title: string; copy: string }> = [
  {
    id: 'sample',
    title: 'Sample records',
    copy: 'Example tanks, batches, and work orders to practise with.',
  },
  {
    id: 'starter',
    title: 'Starter settings',
    copy: 'One cellar plus standard varieties, measurements, and products. No tanks or wine yet.',
  },
  {
    id: 'backup',
    title: 'A backup file',
    copy: 'Records from a JSON backup, such as one downloaded from the demo.',
  },
]

const SEED_CHUNK_CHANGES = 250
const SEED_CHUNK_BYTES = 900_000

/** Saves a whole winery state in batches small enough for one request each. */
async function seedWinery(client: SupabaseClient, wineryId: string, state: WineryState, summary: string) {
  const changes = diffState(new Map(), state)
  let chunk: RecordChange[] = []
  let bytes = 0
  const flush = async () => {
    if (chunk.length === 0) return
    await applyChanges(client, wineryId, chunk, summary, crypto.randomUUID())
    chunk = []
    bytes = 0
  }
  for (const change of changes) {
    const size = JSON.stringify(change.data ?? null).length
    if (chunk.length >= SEED_CHUNK_CHANGES || (chunk.length > 0 && bytes + size > SEED_CHUNK_BYTES)) {
      await flush()
    }
    chunk.push(change)
    bytes += size
  }
  await flush()
}

function WineryPicker({
  client,
  email,
  onExitToDemo,
  onOpen,
  onSignOut,
  userName,
}: {
  client: SupabaseClient
  email: string
  onExitToDemo: () => void
  onOpen: (wineryId: string) => void
  onSignOut: () => Promise<void>
  userName: string
}) {
  const [wineries, setWineries] = useState<MyWinery[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let active = true
    listMyWineries(client)
      .then((rows) => {
        if (active) setWineries(rows)
      })
      .catch((caught) => {
        if (active) setLoadError(toCloudError(caught as Error).message)
      })
    return () => {
      active = false
    }
  }, [client])

  const footer = (
    <>
      <button className="cloud-link" onClick={onExitToDemo} type="button">
        <Icon name="arrow-left" size={14} />
        Back to the demo
      </button>
      <button className="cloud-link" onClick={() => void onSignOut()} type="button">
        Sign out
      </button>
    </>
  )

  if (loadError) {
    return (
      <CloudScreen footer={footer} subtitle={email} title="Your wineries">
        <p className="form-error">{loadError}</p>
        <button className="primary-button" onClick={() => window.location.reload()} type="button">
          Try again
        </button>
      </CloudScreen>
    )
  }
  if (!wineries) return <FullScreenMessage title="Loading your wineries…" />

  if (creating || wineries.length === 0) {
    return (
      <CloudScreen
        footer={footer}
        subtitle={
          wineries.length === 0
            ? 'You are not part of a winery yet. Create one, or open an invite link from your winery.'
            : email
        }
        title="Create a winery"
      >
        <CreateWineryForm
          client={client}
          onCancel={wineries.length > 0 ? () => setCreating(false) : undefined}
          onCreated={onOpen}
          userName={userName}
        />
      </CloudScreen>
    )
  }

  return (
    <CloudScreen footer={footer} subtitle={email} title="Your wineries">
      <ul className="winery-choices">
        {wineries.map((winery) => (
          <li key={winery.wineryId}>
            <button onClick={() => onOpen(winery.wineryId)} type="button">
              <span className="winery-avatar">{winery.name.slice(0, 2).toUpperCase()}</span>
              <span>
                <strong>{winery.name}</strong>
                <small>
                  {strings.members.roles[winery.role]} · as {winery.displayName}
                </small>
              </span>
              <Icon name="chevron-right" size={16} />
            </button>
          </li>
        ))}
      </ul>
      <button className="secondary-button cloud-create" onClick={() => setCreating(true)} type="button">
        <Icon name="plus" size={15} />
        Create another winery
      </button>
    </CloudScreen>
  )
}

function CreateWineryForm({
  client,
  onCancel,
  onCreated,
  userName,
}: {
  client: SupabaseClient
  onCancel?: () => void
  onCreated: (wineryId: string) => void
  userName: string
}) {
  const [name, setName] = useState('')
  const [displayName, setDisplayName] = useState(userName)
  const [start, setStart] = useState<StartingPoint>('sample')
  const [backup, setBackup] = useState<{ fileName: string; state: WineryState } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const readBackup = async (file: File | undefined) => {
    setBackup(null)
    setError(null)
    if (!file) return
    try {
      setBackup({ fileName: file.name, state: wineryStateFromBackup(JSON.parse(await file.text())) })
    } catch (caught) {
      setError(
        caught instanceof SyntaxError
          ? 'That file is not a WineryWatcher backup.'
          : caught instanceof Error
            ? caught.message
            : 'That backup could not be read.',
      )
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (start === 'backup' && !backup) {
      setError('Choose a backup file first.')
      return
    }
    setBusy(true)
    setError(null)
    let wineryId: string | null = null
    try {
      wineryId = await createWinery(client, name.trim(), displayName.trim())
      const state =
        start === 'sample' ? sampleWineryState() : start === 'starter' ? starterWineryState() : backup!.state
      await seedWinery(
        client,
        wineryId,
        state,
        start === 'backup' ? `Imported ${backup!.fileName}` : `Added ${start} records`,
      )
      onCreated(wineryId)
    } catch (caught) {
      const message = toCloudError(caught as Error).message
      if (wineryId) {
        const createdId = wineryId
        setError(`The winery was created, but some records weren't added: ${message}`)
        setBusy(false)
        if (window.confirm(`${message}\n\nOpen the new winery anyway?`)) onCreated(createdId)
        return
      }
      setError(message)
      setBusy(false)
    }
  }

  return (
    <form className="cloud-form form-stack" onSubmit={submit}>
      <label>
        <span>Winery name</span>
        <input
          autoFocus
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Hillside Cellars"
          required
          value={name}
        />
      </label>
      <label>
        <span>Your name</span>
        <input
          autoComplete="name"
          maxLength={80}
          onChange={(event) => setDisplayName(event.target.value)}
          required
          value={displayName}
        />
      </label>
      <fieldset className="cloud-choices">
        <legend>Start with</legend>
        {startingPoints.map((option) => (
          <label className={start === option.id ? 'active' : undefined} key={option.id}>
            <input
              checked={start === option.id}
              name="starting-point"
              onChange={() => setStart(option.id)}
              type="radio"
              value={option.id}
            />
            <span>
              <strong>{option.title}</strong>
              <small>{option.copy}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {start === 'backup' && (
        <label>
          <span>Backup file</span>
          <input
            accept="application/json,.json"
            onChange={(event) => void readBackup(event.target.files?.[0])}
            type="file"
          />
          {backup && (
            <small className="cloud-hint">
              {backup.state.vessels.length} tanks, {backup.state.batches.length} batches,{' '}
              {backup.state.workOrders.length} work orders
            </small>
          )}
        </label>
      )}
      {error && <p className="form-error">{error}</p>}
      <div className="cloud-actions">
        {onCancel && (
          <button className="secondary-button" onClick={onCancel} type="button">
            Cancel
          </button>
        )}
        <button className="primary-button cloud-submit" disabled={busy} type="submit">
          {busy ? 'Creating…' : 'Create winery'}
        </button>
      </div>
    </form>
  )
}

function CloudWorkspace({
  client,
  onLeave,
  onSignOut,
  session,
  wineryId,
}: {
  client: SupabaseClient
  onLeave: () => void
  onSignOut: () => Promise<void>
  session: Session
  wineryId: string
}) {
  const [notice, setNotice] = useState<{ id: number; message: string } | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)
  const noticeCount = useRef(0)
  const showNotice = useCallback((message: string) => {
    noticeCount.current += 1
    setNotice({ id: noticeCount.current, message })
  }, [])
  const cloud = useCloudWinery(client, wineryId, showNotice)
  const userId = session.user.id
  const me = cloud.members.find((member) => member.userId === userId)
  const displayName =
    me?.displayName ??
    ((session.user.user_metadata?.display_name as string | undefined) || session.user.email || 'Member')

  useEffect(() => {
    setActorName(displayName)
  }, [displayName])

  useEffect(() => {
    setErrorReporter((message, stack, context) => {
      void reportClientError(client, message, stack, { ...context, wineryId })
    })
    return () => setErrorReporter(null)
  }, [client, wineryId])

  const leaveIfSaved = (action: () => void) => () => {
    if (
      cloud.hasUnsavedChanges() &&
      !window.confirm('Some changes are still being saved. Leave anyway and lose them?')
    ) {
      return
    }
    action()
  }

  if (cloud.loadError) {
    return (
      <CloudScreen
        footer={
          <button className="cloud-link" onClick={onLeave} type="button">
            Choose another winery
          </button>
        }
        title="Couldn't open this winery"
      >
        <p className="form-error">{cloud.loadError}</p>
        <button className="primary-button" onClick={() => window.location.reload()} type="button">
          Try again
        </button>
      </CloudScreen>
    )
  }
  if (!cloud.data || !cloud.role) return <FullScreenMessage title="Loading your winery…" />

  const memberCount = cloud.members.length
  return (
    <>
    <Workspace
      account={{
        userId,
        email: session.user.email ?? '',
        displayName,
        role: cloud.role,
        members: cloud.members,
      }}
      data={cloud.data}
      externalNotice={notice}
      membersPanel={
        <MembersPanel
          client={client}
          currentUserId={userId}
          members={cloud.members}
          onChanged={cloud.refresh}
          onLeft={onLeave}
          role={cloud.role}
          wineryId={wineryId}
          wineryName={cloud.wineryName}
        />
      }
      mode="cloud"
      onChangePassword={() => setChangingPassword(true)}
      onSendFeedback={(message, context) => sendFeedback(client, wineryId, message, context)}
      onSignOut={leaveIfSaved(() => void onSignOut())}
      onSwitchWinery={leaveIfSaved(onLeave)}
      storagePrefix={`winerywatcher.cloud.${wineryId}`}
      syncStatus={cloud.status}
      wineryName={cloud.wineryName}
      winerySubtitle={`${strings.members.roles[cloud.role]} · ${memberCount} member${memberCount === 1 ? '' : 's'}`}
    />
    {changingPassword && (
      <PasswordDialog
        client={client}
        email={session.user.email ?? ''}
        onChanged={() => {
          setChangingPassword(false)
          showNotice('Password changed.')
        }}
        onClose={() => setChangingPassword(false)}
      />
    )}
    </>
  )
}
