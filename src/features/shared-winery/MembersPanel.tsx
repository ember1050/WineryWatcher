import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { initialsFor } from '../../domain/domain'
import { Icon } from '../../ui/ui'
import {
  createInvitation,
  inviteLink,
  listInvitations,
  removeMember,
  renameWinery,
  revokeInvitation,
  roleLabels,
  toCloudError,
  updateMember,
  type Invitation,
  type Member,
  type WineryRole,
} from '../../storage/cloud/api'

const roleHelp: Record<WineryRole, string> = {
  owner: 'Everything, including settings, tanks, and members',
  cellar_worker: 'Records cellar work; cannot change settings or tanks',
  viewer: 'Can look at records but not change them',
}

const roles: WineryRole[] = ['owner', 'cellar_worker', 'viewer']

function formatDay(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function MembersPanel({
  client,
  currentUserId,
  members,
  onChanged,
  onLeft,
  role,
  wineryId,
  wineryName,
}: {
  client: SupabaseClient
  currentUserId: string
  members: Member[]
  onChanged: () => Promise<void>
  onLeft: () => void
  role: WineryRole
  wineryId: string
  wineryName: string
}) {
  const isOwner = role === 'owner'
  const me = members.find((member) => member.userId === currentUserId)
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState<WineryRole>('cellar_worker')
  const [link, setLink] = useState<{ name: string; url: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [myName, setMyName] = useState(me?.displayName ?? '')
  const [nameDraft, setNameDraft] = useState(wineryName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now] = useState(() => Date.now())

  const loadInvitations = useCallback(async () => {
    if (!isOwner) return
    setInvitations(await listInvitations(client, wineryId))
  }, [client, isOwner, wineryId])

  useEffect(() => {
    if (!isOwner) return
    let active = true
    listInvitations(client, wineryId)
      .then((rows) => {
        if (active) setInvitations(rows)
      })
      .catch((caught) => {
        if (active) setError(toCloudError(caught as Error).message)
      })
    return () => {
      active = false
    }
  }, [client, isOwner, wineryId])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChanged()
      await loadInvitations()
    } catch (caught) {
      setError(toCloudError(caught as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const openInvites = invitations.filter(
    (invite) => !invite.acceptedAt && !invite.revokedAt && Date.parse(invite.expiresAt) > now,
  )
  const ownerCount = members.filter((member) => member.role === 'owner').length

  return (
    <section className="panel admin-section members-panel">
      <div className="panel-heading">
        <div>
          <p>SHARED WINERY</p>
          <h2>Members</h2>
          <span>
            {isOwner
              ? 'Invite people, choose what they can do, and remove access.'
              : 'Everyone who can open this winery.'}
          </span>
        </div>
      </div>

      {isOwner && (
        <form
          className="inline-admin-form member-name-form winery-rename-form"
          onSubmit={(event) => {
            event.preventDefault()
            const name = nameDraft.trim()
            if (!name || name === wineryName) return
            void run(() => renameWinery(client, wineryId, name))
          }}
        >
          <label>
            <span>Winery name</span>
            <input maxLength={120} onChange={(event) => setNameDraft(event.target.value)} value={nameDraft} />
          </label>
          <button className="secondary-button" disabled={busy || !nameDraft.trim() || nameDraft.trim() === wineryName} type="submit">
            Rename winery
          </button>
        </form>
      )}

      <ul className="member-list">
        {members.map((member) => {
          const isMe = member.userId === currentUserId
          const lastOwner = member.role === 'owner' && ownerCount === 1
          return (
            <li key={member.userId}>
              <span className="member-avatar">{initialsFor(member.displayName)}</span>
              <div className="member-main">
                <strong>
                  {member.displayName}
                  {isMe && <em> · you</em>}
                </strong>
                <small>{member.email ?? 'No email'}</small>
              </div>
              {isOwner && !isMe ? (
                <select
                  aria-label={`Role for ${member.displayName}`}
                  disabled={busy}
                  onChange={(event) =>
                    void run(() =>
                      updateMember(
                        client,
                        wineryId,
                        member.userId,
                        event.target.value as WineryRole,
                        member.displayName,
                      ),
                    )
                  }
                  title={roleHelp[member.role]}
                  value={member.role}
                >
                  {roles.map((item) => (
                    <option key={item} value={item}>
                      {roleLabels[item]}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="member-role" title={roleHelp[member.role]}>
                  {roleLabels[member.role]}
                </span>
              )}
              {isOwner && !isMe && (
                <button
                  aria-label={`Remove ${member.displayName}`}
                  className="member-remove"
                  disabled={busy || lastOwner}
                  onClick={() => {
                    if (window.confirm(`Remove ${member.displayName} from this winery?`)) {
                      void run(() => removeMember(client, wineryId, member.userId))
                    }
                  }}
                  title="Remove from winery"
                  type="button"
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </li>
          )
        })}
      </ul>

      {me && (
        <form
          className="inline-admin-form member-name-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (!myName.trim() || myName.trim() === me.displayName) return
            void run(() => updateMember(client, wineryId, me.userId, me.role, myName.trim()))
          }}
        >
          <label>
            <span>Your name on records</span>
            <input maxLength={80} onChange={(event) => setMyName(event.target.value)} value={myName} />
          </label>
          <button
            className="secondary-button"
            disabled={busy || !myName.trim() || myName.trim() === me.displayName}
            type="submit"
          >
            Save name
          </button>
        </form>
      )}

      {isOwner && (
        <div className="invite-section">
          <h3>Invite someone</h3>
          <form
            className="inline-admin-form invite-form"
            onSubmit={(event) => {
              event.preventDefault()
              const name = inviteName.trim()
              if (!name) {
                setError('Enter who the invite is for.')
                return
              }
              void run(async () => {
                const token = await createInvitation(client, wineryId, inviteRole, name)
                setLink({ name, url: inviteLink(token) })
                setCopied(false)
                setInviteName('')
              })
            }}
          >
            <input
              aria-label="Name of the person to invite"
              maxLength={80}
              onChange={(event) => setInviteName(event.target.value)}
              placeholder="Their name"
              value={inviteName}
            />
            <select
              aria-label="Role for the invite"
              onChange={(event) => setInviteRole(event.target.value as WineryRole)}
              title={roleHelp[inviteRole]}
              value={inviteRole}
            >
              {roles.map((item) => (
                <option key={item} value={item}>
                  {roleLabels[item]}
                </option>
              ))}
            </select>
            <button className="primary-button" disabled={busy} type="submit">
              Create link
            </button>
          </form>
          <p className="invite-help">{roleHelp[inviteRole]}.</p>
          {link && (
            <div className="invite-link" role="status">
              <span>
                Send this link to {link.name}. It works once and expires in 14 days. It won't be shown
                again.
              </span>
              <div>
                <input aria-label="Invite link" onFocus={(event) => event.target.select()} readOnly value={link.url} />
                <button
                  className="secondary-button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link.url)
                      setCopied(true)
                    } catch {
                      setError('Copying was blocked. Select the link and copy it yourself.')
                    }
                  }}
                  type="button"
                >
                  <Icon name={copied ? 'check' : 'file'} size={14} />
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
          {openInvites.length > 0 && (
            <ul className="invite-list">
              {openInvites.map((invite) => (
                <li key={invite.id}>
                  <span>
                    <strong>{invite.displayName}</strong>
                    <small>
                      {roleLabels[invite.role]} · expires {formatDay(invite.expiresAt)}
                    </small>
                  </span>
                  <button
                    className="secondary-button"
                    disabled={busy}
                    onClick={() => void run(() => revokeInvitation(client, invite.id))}
                    type="button"
                  >
                    Cancel invite
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && <p className="form-error members-error">{error}</p>}

      {me && !(me.role === 'owner' && ownerCount === 1) && (
        <div className="leave-row">
          <button
            className="danger-button"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('Leave this winery? You will need a new invite to come back.')) return
              setBusy(true)
              removeMember(client, wineryId, me.userId)
                .then(onLeft)
                .catch((caught) => {
                  setError(toCloudError(caught as Error).message)
                  setBusy(false)
                })
            }}
            type="button"
          >
            Leave winery
          </button>
        </div>
      )}
    </section>
  )
}
