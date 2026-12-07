import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import {
  createInvitation,
  inviteLink,
  listInvitations,
  removeMember,
  renameWinery,
  revokeInvitation,
  toCloudError,
  updateMember,
  type Invitation,
  type Member,
  type WineryRole,
} from '../../storage/cloud/api'
import { strings } from '../../strings'
import { Avatar } from '../../ui/Avatar'
import { Button } from '../../ui/Button'
import { Field, FormError } from '../../ui/Field'
import { InlineForm } from '../../ui/InlineForm'
import { Input, Select, TextArea } from '../../ui/Input'
import { List, ListItem } from '../../ui/List'
import { Panel } from '../../ui/Panel'
import styles from './MembersPanel.module.css'

const m = strings.members
const roles: WineryRole[] = ['owner', 'cellar_worker', 'viewer']

const formatDay = (value: string) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function RoleOptions() {
  return roles.map((role) => (
    <option key={role} value={role}>
      {m.roles[role]}
    </option>
  ))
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
  const [link, setLink] = useState<{ name: string; role: WineryRole; url: string } | null>(null)
  const [copied, setCopied] = useState<'link' | 'message' | null>(null)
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

  const inviteText = (invite: { name: string; role: WineryRole; url: string }) =>
    m.inviteMessage(invite.name, wineryName, m.roleWithArticle[invite.role], invite.url)
  const canShare = typeof navigator.share === 'function'
  const copy = async (what: 'link' | 'message', text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
    } catch {
      setError(m.copyBlocked)
    }
  }

  const openInvites = invitations.filter(
    (invite) => !invite.acceptedAt && !invite.revokedAt && Date.parse(invite.expiresAt) > now,
  )
  const ownerCount = members.filter((member) => member.role === 'owner').length
  const newWineryName = nameDraft.trim()
  const canRename = Boolean(newWineryName) && newWineryName !== wineryName
  const newName = myName.trim()
  const canSaveName = Boolean(newName) && newName !== me?.displayName

  return (
    <Panel description={isOwner ? m.ownerDescription : m.memberDescription} eyebrow={m.eyebrow} title={m.title}>
      {isOwner && (
        <div className={styles.form}>
          <InlineForm
            onSubmit={() => canRename && void run(() => renameWinery(client, wineryId, newWineryName))}
            submitDisabled={busy || !canRename}
            submitLabel={m.rename}
          >
            <Field label={m.wineryName}>
              <Input maxLength={120} onChange={(event) => setNameDraft(event.target.value)} value={nameDraft} />
            </Field>
          </InlineForm>
        </div>
      )}

      <List label={m.title} scroll={false}>
        {members.map((member) => {
          const isMe = member.userId === currentUserId
          const lastOwner = member.role === 'owner' && ownerCount === 1
          return (
            <ListItem
              actions={
                isOwner && !isMe ? (
                  <>
                    <Select
                      aria-label={m.roleFor(member.displayName)}
                      className={styles.role}
                      disabled={busy}
                      onChange={(event) =>
                        void run(() =>
                          updateMember(client, wineryId, member.userId, event.target.value as WineryRole, member.displayName),
                        )
                      }
                      title={m.roleHelp[member.role]}
                      value={member.role}
                    >
                      <RoleOptions />
                    </Select>
                    <Button
                      aria-label={m.remove(member.displayName)}
                      disabled={busy || lastOwner}
                      icon="close"
                      onClick={() => {
                        if (window.confirm(m.confirmRemove(member.displayName))) {
                          void run(() => removeMember(client, wineryId, member.userId))
                        }
                      }}
                      size="small"
                      variant="ghost"
                    />
                  </>
                ) : (
                  <span className={styles.roleLabel} title={m.roleHelp[member.role]}>
                    {m.roles[member.role]}
                  </span>
                )
              }
              key={member.userId}
              leading={<Avatar name={member.displayName} />}
              meta={member.email ?? m.noEmail}
              title={isMe ? m.you(member.displayName) : member.displayName}
            />
          )
        })}
      </List>

      {me && (
        <div className={styles.form}>
          <InlineForm
            onSubmit={() => canSaveName && void run(() => updateMember(client, wineryId, me.userId, me.role, newName))}
            submitDisabled={busy || !canSaveName}
            submitLabel={m.saveName}
          >
            <Field label={m.myName}>
              <Input maxLength={80} onChange={(event) => setMyName(event.target.value)} value={myName} />
            </Field>
          </InlineForm>
        </div>
      )}

      {isOwner && (
        <div className={styles.invite}>
          <h3 className={styles.subtitle}>{m.inviteTitle}</h3>
          <div className={styles.form}>
            <InlineForm
              onSubmit={() => {
                const name = inviteName.trim()
                if (!name) {
                  setError(m.inviteNameRequired)
                  return
                }
                void run(async () => {
                  const token = await createInvitation(client, wineryId, inviteRole, name)
                  setLink({ name, role: inviteRole, url: inviteLink(token) })
                  setCopied(null)
                  setInviteName('')
                })
              }}
              submitDisabled={busy}
              submitLabel={m.createLink}
            >
              <Field label={m.inviteName}>
                <Input maxLength={80} onChange={(event) => setInviteName(event.target.value)} value={inviteName} />
              </Field>
              <Field label={m.inviteRole}>
                <Select onChange={(event) => setInviteRole(event.target.value as WineryRole)} value={inviteRole}>
                  <RoleOptions />
                </Select>
              </Field>
            </InlineForm>
          </div>
          <p className={styles.help}>{m.roleHelp[inviteRole]}</p>
          {link && (
            <div className={styles.link} role="status">
              <p>{m.sendLink(link.name)}</p>
              <div className={styles.linkRow}>
                <Input
                  aria-label={m.inviteLink}
                  className={styles.url}
                  onFocus={(event) => event.target.select()}
                  readOnly
                  value={link.url}
                />
              </div>
              <Field label={m.inviteMessageLabel}>
                <TextArea onFocus={(event) => event.target.select()} readOnly rows={7} value={inviteText(link)} />
              </Field>
              <div className={styles.linkRow}>
                {canShare && (
                  <Button
                    icon="share"
                    onClick={() =>
                      navigator.share({ title: m.inviteShareTitle(wineryName), text: inviteText(link) }).catch((caught: Error) => {
                        // Closing the share sheet isn't an error.
                        if (caught.name !== 'AbortError') setError(caught.message)
                      })
                    }
                    variant="primary"
                  >
                    {m.share}
                  </Button>
                )}
                <Button icon={copied === 'message' ? 'check' : 'file'} onClick={() => void copy('message', inviteText(link))}>
                  {copied === 'message' ? m.copied : m.copyMessage}
                </Button>
                <Button icon={copied === 'link' ? 'check' : 'file'} onClick={() => void copy('link', link.url)}>
                  {copied === 'link' ? m.copied : m.copyLink}
                </Button>
              </div>
            </div>
          )}
          {openInvites.length > 0 && (
            <List label={m.openInvites} scroll={false}>
              {openInvites.map((invite) => (
                <ListItem
                  actions={
                    <Button
                      aria-label={m.cancelInviteFor(invite.displayName)}
                      disabled={busy}
                      onClick={() => void run(() => revokeInvitation(client, invite.id))}
                      size="small"
                    >
                      {m.cancelInvite}
                    </Button>
                  }
                  key={invite.id}
                  meta={m.inviteMeta(m.roles[invite.role], formatDay(invite.expiresAt))}
                  title={invite.displayName}
                />
              ))}
            </List>
          )}
        </div>
      )}

      {error && (
        <div className={styles.error}>
          <FormError>{error}</FormError>
        </div>
      )}

      {me && !(me.role === 'owner' && ownerCount === 1) && (
        <div className={styles.leave}>
          <Button
            disabled={busy}
            onClick={() => {
              if (!window.confirm(m.confirmLeave)) return
              setBusy(true)
              removeMember(client, wineryId, me.userId)
                .then(onLeft)
                .catch((caught) => {
                  setError(toCloudError(caught as Error).message)
                  setBusy(false)
                })
            }}
            variant="danger"
          >
            {m.leave}
          </Button>
        </div>
      )}
    </Panel>
  )
}
