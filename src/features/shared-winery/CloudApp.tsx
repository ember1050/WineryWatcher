import type { AuthError, Session, SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { screensFor, wineriesBase, wineryBase, type Screen } from '../../app/places'
import { Workspace } from '../../app/Workspace'
import { setActorName } from '../../domain/domain'
import { setErrorReporter } from '../../app/errorReporting'
import { ChoiceList } from '../../ui/ChoiceList'
import { PasswordInput } from '../../ui/PasswordInput'
import { ScreenCard } from '../../ui/ScreenCard'
import { FullScreenMessage, Icon } from '../../ui/ui'
import { holdReload, reportRefused } from '../../lib/appUpdate'
import { go, resuming } from '../../lib/hashRoute'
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
  deleteWinery,
  getSnapshot,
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
import { AccountPanel } from './AccountPanel'
import { ActivityPanel } from './ActivityPanel'
import { CopySetupPanel } from './CopySetupPanel'
import { MembersPanel } from './MembersPanel'
import { newPasswordRules, passwordMinLength } from './passwordRules'
import { WineryNamePanel } from './WineryNamePanel'
import { diffState, stateFromRecords, type RecordChange } from '../../storage/cloud/records'
import { useCloudWinery } from '../../storage/cloud/useCloudWinery'
import { setupStart } from '../../systems/setupCopy'
import { strings } from '../../strings'
import './cloud.css'

const s = strings.sharedWinery

/**
 * The shared wineries: signing in, joining from an invite, choosing a winery,
 * and the open winery. The address names the winery and its screen.
 */
export default function CloudApp({
  onExitToDemo,
  screen,
  wineryId,
}: {
  onExitToDemo: () => void
  screen: Screen
  /** The winery the address names; without one, the list of wineries shows. */
  wineryId?: string
}) {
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

  if (session === undefined) return <FullScreenMessage title={s.opening} />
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
      screen={screen}
      session={session}
      wineryId={wineryId}
    />
  )
}

function authMessage(error: unknown) {
  const { code, message } = (error ?? {}) as Partial<AuthError> & { message?: string }
  if (/failed to fetch|networkerror|load failed/i.test(message ?? '')) {
    return s.auth.errors.offline
  }
  switch (code) {
    case 'invalid_credentials':
      return s.auth.errors.invalidCredentials
    case 'user_already_exists':
    case 'email_exists':
      return s.auth.errors.accountExists
    case 'weak_password':
      return s.auth.errors.weakPassword
    case 'email_address_invalid':
      return s.auth.errors.invalidEmail
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return s.auth.errors.rateLimited
    case 'signup_disabled':
      return s.auth.errors.signUpClosed
    default:
      return message || s.auth.errors.unknown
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
      setError(s.auth.nameRequired)
      return
    }
    if (mode === 'sign-up' && password.length < passwordMinLength) {
      setError(s.auth.passwordShort)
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
        if (!data.session) setMessage(s.auth.confirmEmail)
      }
    } catch (caught) {
      setError(authMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScreenCard
      eyebrow={s.eyebrow}
      footer={
        <button className="cloud-link" onClick={onExitToDemo} type="button">
          <Icon name="arrow-left" size={14} />
          {s.backToDemo}
        </button>
      }
      subtitle={s.auth.subtitle}
      title={mode === 'sign-in' ? s.auth.signInTitle : s.auth.signUpTitle}
    >
      {invited && (
        <p className="cloud-note" role="note">
          {s.auth.invited}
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
          {s.auth.signInTab}
        </button>
        <button
          aria-selected={mode === 'sign-up'}
          className={mode === 'sign-up' ? 'active' : undefined}
          onClick={() => setMode('sign-up')}
          role="tab"
          type="button"
        >
          {s.auth.signUpTab}
        </button>
      </div>
      <form className="cloud-form form-stack" onSubmit={submit}>
        {mode === 'sign-up' && (
          <label>
            <span>{s.auth.name}</span>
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
          <span>{s.auth.email}</span>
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
          <span>{s.auth.password}</span>
          <PasswordInput
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            label={s.auth.password}
            minLength={mode === 'sign-up' ? passwordMinLength : undefined}
            onChange={(event) => setPassword(event.target.value)}
            required
            rules={mode === 'sign-up' ? newPasswordRules(password) : undefined}
            value={password}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        {message && <p className="cloud-note">{message}</p>}
        <button className="primary-button cloud-submit" disabled={busy} type="submit">
          {!busy && <Icon name="check" size={16} />}
          {busy ? s.auth.working : mode === 'sign-in' ? s.auth.signIn : s.auth.signUp}
        </button>
        {mode === 'sign-in' && (
          <p className="cloud-hint">
            {s.auth.forgotPassword}
          </p>
        )}
      </form>
    </ScreenCard>
  )
}

function SignedIn({
  client,
  joinToken,
  onExitToDemo,
  onJoinFinished,
  screen,
  session,
  wineryId,
}: {
  client: SupabaseClient
  joinToken: string | null
  onExitToDemo: () => void
  onJoinFinished: () => void
  screen: Screen
  session: Session
  wineryId?: string
}) {
  const userId = session.user.id
  // The winery this account last had open, to pick up where it left off.
  const lastKey = `winerywatcher.cloud.${userId}.winery`
  const lastWineryId = readLast(lastKey)
  const resumeTo = !wineryId && !joinToken && resuming() ? lastWineryId : null
  useEffect(() => {
    if (wineryId) localStorage.setItem(lastKey, JSON.stringify(wineryId))
  }, [lastKey, wineryId])
  useEffect(() => {
    if (resumeTo) go(wineryBase(resumeTo), { replace: true })
  }, [resumeTo])
  const openWinery = (id: string) => go(wineryBase(id))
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
          if (joinedId) go(wineryBase(joinedId), { replace: true })
        }}
        token={joinToken}
      />
    )
  }
  if (resumeTo) return <FullScreenMessage title={s.workspace.loading} />
  if (!wineryId) {
    return (
      <WineryPicker
        client={client}
        email={session.user.email ?? ''}
        onExitToDemo={onExitToDemo}
        onOpen={openWinery}
        onSignOut={signOut}
        userName={userName}
      />
    )
  }
  return (
    <CloudWorkspace
      client={client}
      key={wineryId}
      onExitToDemo={onExitToDemo}
      onLeave={() => go(wineriesBase)}
      onSignOut={signOut}
      screen={screen}
      session={session}
      wineryId={wineryId}
    />
  )
}

function readLast(key: string): string | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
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
      {s.notNow}
    </button>
  )

  if (loadError) {
    return (
      <ScreenCard eyebrow={s.eyebrow} footer={later} title={s.join.checkFailed}>
        <p className="form-error">{loadError}</p>
        <button className="primary-button" onClick={() => window.location.reload()} type="button">
          {s.tryAgain}
        </button>
      </ScreenCard>
    )
  }
  if (preview === undefined) return <FullScreenMessage title={s.join.checking} />
  if (preview === null) {
    return (
      <ScreenCard eyebrow={s.eyebrow} footer={later} title={s.join.notFound}>
        <p>{s.join.notFoundHelp}</p>
      </ScreenCard>
    )
  }
  if (preview.alreadyMember) {
    return (
      <ScreenCard eyebrow={s.eyebrow} title={preview.wineryName}>
        <p>{s.join.alreadyMember}</p>
        <button className="primary-button" onClick={() => onDone(preview.wineryId)} type="button">
          {s.join.open(preview.wineryName)}
        </button>
      </ScreenCard>
    )
  }
  if (preview.status !== 'open') {
    return (
      <ScreenCard eyebrow={s.eyebrow} footer={later} title={preview.wineryName}>
        <p>{s.join.status[preview.status]}</p>
      </ScreenCard>
    )
  }

  return (
    <ScreenCard
      eyebrow={s.eyebrow}
      footer={later}
      subtitle={s.join.invitedAs(strings.members.roles[preview.role])}
      title={s.join.title(preview.wineryName)}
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
          <span>{s.join.name}</span>
          <input
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            placeholder={preview.displayName}
            value={name}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="primary-button cloud-submit" disabled={busy} type="submit">
          {!busy && <Icon name="check" size={16} />}
          {busy ? s.join.joining : s.join.join}
        </button>
      </form>
    </ScreenCard>
  )
}

type StartingPoint = 'sample' | 'starter' | 'backup' | 'setup'

/** Setup from another winery shows only to someone in one already. */
const startingPoints: StartingPoint[] = ['starter', 'setup', 'backup', 'sample']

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
        {s.backToDemo}
      </button>
      <button className="cloud-link" onClick={() => void onSignOut()} type="button">
        {s.signOut}
      </button>
    </>
  )

  if (loadError) {
    return (
      <ScreenCard eyebrow={s.eyebrow} footer={footer} subtitle={email} title={s.picker.title}>
        <p className="form-error">{loadError}</p>
        <button className="primary-button" onClick={() => window.location.reload()} type="button">
          {s.tryAgain}
        </button>
      </ScreenCard>
    )
  }
  if (!wineries) return <FullScreenMessage title={s.picker.loading} />

  if (creating || wineries.length === 0) {
    return (
      <ScreenCard
        eyebrow={s.eyebrow}
        footer={footer}
        subtitle={
          wineries.length === 0
            ? s.create.noWineries
            : email
        }
        title={s.create.title}
      >
        <CreateWineryForm
          client={client}
          onCancel={wineries.length > 0 ? () => setCreating(false) : undefined}
          onCreated={onOpen}
          userName={userName}
          wineries={wineries}
        />
      </ScreenCard>
    )
  }

  return (
    <ScreenCard eyebrow={s.eyebrow} footer={footer} subtitle={email} title={s.picker.title}>
      <ChoiceList
        choices={wineries.map((winery) => ({
          id: winery.wineryId,
          title: winery.name,
          description: s.picker.membership(strings.members.roles[winery.role], winery.displayName),
          mark: winery.name.slice(0, 2).toUpperCase(),
        }))}
        label={s.picker.label}
        onChoose={onOpen}
      />
      <button className="secondary-button cloud-create" onClick={() => setCreating(true)} type="button">
        <Icon name="plus" size={15} />
        {s.picker.createAnother}
      </button>
    </ScreenCard>
  )
}

function CreateWineryForm({
  client,
  onCancel,
  onCreated,
  userName,
  wineries,
}: {
  client: SupabaseClient
  onCancel?: () => void
  onCreated: (wineryId: string) => void
  userName: string
  /** The wineries the person is in, whose setup a new one can start from. */
  wineries: MyWinery[]
}) {
  const [name, setName] = useState('')
  const [displayName, setDisplayName] = useState(userName)
  const [start, setStart] = useState<StartingPoint>('starter')
  const [backup, setBackup] = useState<{ fileName: string; state: WineryState } | null>(null)
  const [setupFrom, setSetupFrom] = useState(wineries[0]?.wineryId ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const offered = startingPoints.filter((option) => option !== 'setup' || wineries.length > 0)

  const readBackup = async (file: File | undefined) => {
    setBackup(null)
    setError(null)
    if (!file) return
    try {
      setBackup({ fileName: file.name, state: wineryStateFromBackup(JSON.parse(await file.text())) })
    } catch (caught) {
      setError(
        caught instanceof SyntaxError
          ? s.create.notBackup
          : caught instanceof Error
            ? caught.message
            : s.create.unreadable,
      )
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (start === 'backup' && !backup) {
      setError(s.create.chooseBackup)
      return
    }
    setBusy(true)
    setError(null)
    let wineryId: string | null = null
    try {
      // Another winery's setup is read first, so a winery isn't made when it can't be.
      const setupSource = start === 'setup' ? wineries.find((winery) => winery.wineryId === setupFrom) : undefined
      const setup = setupSource ? setupStart(stateFromRecords((await getSnapshot(client, setupSource.wineryId)).records)) : undefined
      wineryId = await createWinery(client, name.trim(), displayName.trim())
      const state =
        setup ?? (start === 'sample' ? sampleWineryState() : start === 'backup' ? backup!.state : starterWineryState())
      await seedWinery(
        client,
        wineryId,
        state,
        setupSource
          ? s.create.setupSummary(setupSource.name)
          : start === 'backup'
            ? s.create.importedSummary(backup!.fileName)
            : s.create.seededSummary[start === 'sample' ? 'sample' : 'starter'],
      )
      onCreated(wineryId)
    } catch (caught) {
      const message = toCloudError(caught as Error).message
      if (wineryId) {
        const createdId = wineryId
        setError(s.create.partlySeeded(message))
        setBusy(false)
        if (window.confirm(s.create.openAnyway(message))) onCreated(createdId)
        return
      }
      setError(message)
      setBusy(false)
    }
  }

  return (
    <form className="cloud-form form-stack" onSubmit={submit}>
      <label>
        <span>{s.create.name}</span>
        <input
          autoFocus
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          placeholder={s.create.namePlaceholder}
          required
          value={name}
        />
      </label>
      <label>
        <span>{s.create.yourName}</span>
        <input
          autoComplete="name"
          maxLength={80}
          onChange={(event) => setDisplayName(event.target.value)}
          required
          value={displayName}
        />
      </label>
      <fieldset className="cloud-choices">
        <legend>{s.create.startWith}</legend>
        {offered.map((option) => (
          <label className={start === option ? 'active' : undefined} key={option}>
            <input
              checked={start === option}
              name="starting-point"
              onChange={() => setStart(option)}
              type="radio"
              value={option}
            />
            <span>
              <strong>{s.create.starts[option].title}</strong>
              <small>{s.create.starts[option].copy}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {start === 'setup' && (
        <label>
          <span>{s.create.copyFrom}</span>
          <select onChange={(event) => setSetupFrom(event.target.value)} value={setupFrom}>
            {wineries.map((winery) => (
              <option key={winery.wineryId} value={winery.wineryId}>
                {winery.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {start === 'backup' && (
        <label>
          <span>{s.create.backupFile}</span>
          <input
            accept="application/json,.json"
            onChange={(event) => void readBackup(event.target.files?.[0])}
            type="file"
          />
          {backup && (
            <small className="cloud-hint">
              {s.create.backupSummary(
                backup.state.vessels.length,
                backup.state.batches.length,
                backup.state.workOrders.length,
              )}
            </small>
          )}
        </label>
      )}
      {error && <p className="form-error">{error}</p>}
      <div className="cloud-actions">
        {onCancel && (
          <button className="secondary-button" onClick={onCancel} type="button">
            {strings.common.cancel}
          </button>
        )}
        <button className="primary-button cloud-submit" disabled={busy} type="submit">
          {!busy && <Icon name="check" size={16} />}
          {busy ? s.create.creating : s.create.create}
        </button>
      </div>
    </form>
  )
}

function CloudWorkspace({
  client,
  onExitToDemo,
  onLeave,
  onSignOut,
  screen,
  session,
  wineryId,
}: {
  client: SupabaseClient
  onExitToDemo: () => void
  onLeave: () => void
  onSignOut: () => Promise<void>
  screen: Screen
  session: Session
  wineryId: string
}) {
  const screens = useMemo(() => screensFor(wineryBase(wineryId)), [wineryId])
  const [notice, setNotice] = useState<{ id: number; message: string } | null>(null)
  const noticeCount = useRef(0)
  const showNotice = useCallback((message: string) => {
    noticeCount.current += 1
    setNotice({ id: noticeCount.current, message })
  }, [])
  // This winery's per-device settings, and changes kept from a save refused as too old.
  const storagePrefix = `winerywatcher.cloud.${wineryId}`
  const cloud = useCloudWinery(client, wineryId, showNotice, storagePrefix)
  const userId = session.user.id
  const me = cloud.members.find((member) => member.userId === userId)
  const displayName =
    me?.displayName ??
    ((session.user.user_metadata?.display_name as string | undefined) || session.user.email || s.workspace.member)

  useEffect(() => {
    setActorName(displayName)
  }, [displayName])

  // A new version never reloads the tab over changes still saving, and a save refused as too old asks for one (#7).
  useEffect(() => holdReload(cloud.hasUnsavedChanges), [cloud.hasUnsavedChanges])
  useEffect(() => {
    if (cloud.outdated) reportRefused()
  }, [cloud.outdated])

  useEffect(() => {
    setErrorReporter((message, stack, context) => {
      void reportClientError(client, message, stack, { ...context, wineryId })
    })
    return () => setErrorReporter(null)
  }, [client, wineryId])

  const leaveIfSaved = (action: () => void) => () => {
    if (
      cloud.hasUnsavedChanges() &&
      !window.confirm(s.workspace.unsaved)
    ) {
      return
    }
    action()
  }

  const chooseAnother = (
    <button className="cloud-link" onClick={onLeave} type="button">
      {s.workspace.chooseAnother}
    </button>
  )
  if (cloud.gone) {
    return (
      <ScreenCard eyebrow={s.eyebrow} footer={chooseAnother} title={s.workspace.goneTitle}>
        <p>{s.workspace.goneHelp}</p>
      </ScreenCard>
    )
  }
  if (cloud.loadError) {
    return (
      <ScreenCard
        eyebrow={s.eyebrow}
        footer={chooseAnother}
        title={s.workspace.openFailed}
      >
        <p className="form-error">{cloud.loadError}</p>
        <button className="primary-button" onClick={() => window.location.reload()} type="button">
          {s.tryAgain}
        </button>
      </ScreenCard>
    )
  }
  if (!cloud.data || !cloud.role) return <FullScreenMessage title={s.workspace.loading} />

  const memberCount = cloud.members.length
  return (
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
      mode="cloud"
      onDeleteWinery={
        cloud.role === 'owner'
          ? async ({ name, password }) => {
              // The password again, so a computer left signed in can't delete the winery.
              const check = await client.auth.signInWithPassword({ email: session.user.email ?? '', password })
              if (check.error) {
                throw new Error(check.error.code === 'invalid_credentials' ? strings.settings.data.deletePasswordWrong : authMessage(check.error))
              }
              await deleteWinery(client, wineryId, name)
              onLeave()
            }
          : undefined
      }
      onOpenDemo={leaveIfSaved(onExitToDemo)}
      onSendFeedback={(message, context) => sendFeedback(client, wineryId, message, context)}
      onSignOut={leaveIfSaved(() => void onSignOut())}
      onSwitchWinery={leaveIfSaved(onLeave)}
      settingsPanels={{
        account: (
          <AccountPanel client={client} email={session.user.email ?? ''} me={me} onChanged={cloud.refresh} wineryId={wineryId} />
        ),
        team: (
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
        ),
        activity:
          cloud.role === 'owner' ? (
            <ActivityPanel
              client={client}
              members={cloud.members}
              onOpenBatch={(batchId) => screens.show({ view: 'batches', item: batchId })}
              wineryId={wineryId}
            />
          ) : undefined,
        wineryName:
          cloud.role === 'owner' ? (
            <WineryNamePanel client={client} onChanged={cloud.refresh} wineryId={wineryId} wineryName={cloud.wineryName} />
          ) : undefined,
        copySetup: cloud.role === 'owner' ? <CopySetupPanel client={client} wineryId={wineryId} /> : undefined,
      }}
      screen={screen}
      screens={screens}
      storagePrefix={storagePrefix}
      syncStatus={cloud.status}
      wineryName={cloud.wineryName}
      winerySubtitle={s.workspace.subtitle(strings.members.roles[cloud.role], memberCount)}
    />
  )
}
