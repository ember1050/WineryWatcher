import type { SupabaseClient } from '@supabase/supabase-js'
import type { RecordChange, StoredRecord } from './records'

export type WineryRole = 'owner' | 'cellar_worker' | 'viewer'

export interface MyWinery {
  wineryId: string
  name: string
  role: WineryRole
  displayName: string
}

export interface Member {
  userId: string
  role: WineryRole
  displayName: string
  email: string | null
  joinedAt: string
}

export interface Snapshot {
  winery: { id: string; name: string; revision: number }
  role: WineryRole
  members: Member[]
  records: StoredRecord[]
}

export interface Invitation {
  id: string
  role: WineryRole
  displayName: string
  createdAt: string
  expiresAt: string
  acceptedAt: string | null
  revokedAt: string | null
}

export interface InvitationPreview {
  wineryId: string
  wineryName: string
  role: WineryRole
  displayName: string
  status: 'open' | 'revoked' | 'accepted' | 'expired'
  alreadyMember: boolean
}

export class CloudError extends Error {
  code: string
  network: boolean
  conflict: boolean
  /** The server refused a save from this version of the app as too old (#7). */
  outdated: boolean

  constructor(message: string, code = '', network = false) {
    super(message)
    this.code = code
    this.network = network
    this.conflict = code === 'PT409' || code === '23P01'
    this.outdated = code === 'PT426'
  }
}

/**
 * Which version of the app's saves these are (#7). Raise it in a change that alters what saved
 * values mean, as #6 did for densities. Once that change is live, raise the server's minimum to
 * match (docs/architecture.md), so tabs still running older code can't save.
 *
 * 2: tanks can be archived. Older code would show archived tanks as empty ones, put wine in them,
 * and delete tanks that held wine.
 * 3: saves leave records of collections the app doesn't know alone. Older code deleted them, so
 * records of a collection added later would be lost to it.
 * 4: reading sets hold fields as well as measurements (#8). Older code dropped the fields from a
 * set it edited or copied.
 * 5: a wine can be in several tanks, a part in each (#10, #17). Older code would show the wine
 * itself as waiting for a tank and let people put it in one, and would finalize a planned rack or
 * blend into several tanks as one into the first.
 * 6: work-order templates and orders carry fields and checklist steps (#15), Filtration orders plan a
 * filtered rack, and orders have steps under them. Older code dropped a template's fields, reading
 * set, and steps when it saved the template, marked orders done without their fields, made
 * Filtration orders with no plan, and let a Filtration step be marked done apart from its move.
 * It also dropped a template's "for several tanks" when it saved the template, and showed an order
 * over several tanks as a treatment table it couldn't book.
 * 7: treatment orders list their additions, each added as it's ticked. Older code marked such an
 * order done without adding anything, and showed it with nothing to add.
 */
export const CLIENT_VERSION = 7

interface ApiError {
  message?: string
  code?: string
  details?: string | null
}

const networkPattern = /failed to fetch|networkerror|load failed|fetch failed|network request failed/i

/** Turns a Supabase error into a message for people working in the cellar. */
export function toCloudError(error: ApiError | Error | null | undefined): CloudError {
  const message = error?.message ?? 'Something went wrong.'
  const code = (error as ApiError | undefined)?.code ?? ''
  if (networkPattern.test(message)) {
    return new CloudError("You're offline. Changes will be saved when you reconnect.", code, true)
  }
  if (code === '23P01') {
    if (message.includes('vessel_name')) return new CloudError('Another tank already has that name.', code)
    if (message.includes('batch_number')) return new CloudError('Another batch already uses that number.', code)
    if (message.includes('active_batch')) return new CloudError('That tank already holds an active batch.', code)
  }
  if (code === '23514') {
    return new CloudError('A value was out of range, such as a negative volume.', code)
  }
  return new CloudError(message, code)
}

async function rpc<T>(client: SupabaseClient, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(name, args)
  if (error) throw toCloudError(error)
  return data as T
}

export async function listMyWineries(client: SupabaseClient): Promise<MyWinery[]> {
  const rows = await rpc<Array<{ winery_id: string; name: string; role: WineryRole; display_name: string }>>(
    client,
    'list_my_wineries',
    {},
  )
  return rows.map((row) => ({
    wineryId: row.winery_id,
    name: row.name,
    role: row.role,
    displayName: row.display_name,
  }))
}

export const createWinery = (client: SupabaseClient, name: string, displayName: string) =>
  rpc<string>(client, 'create_winery', { p_name: name, p_display_name: displayName })

export const renameWinery = (client: SupabaseClient, wineryId: string, name: string) =>
  rpc<null>(client, 'rename_winery', { p_winery_id: wineryId, p_name: name })

/** Owners only: removes the winery and all its records for every member. */
/** The server checks the name typed, and keeps a copy for 14 days. */
export const deleteWinery = (client: SupabaseClient, wineryId: string, name: string) =>
  rpc<null>(client, 'delete_winery', { p_winery_id: wineryId, p_name: name })

export const getSnapshot = (client: SupabaseClient, wineryId: string) =>
  rpc<Snapshot>(client, 'get_winery_snapshot', { p_winery_id: wineryId })

export async function getRevision(client: SupabaseClient, wineryId: string) {
  const { data, error } = await client
    .from('wineries')
    .select('revision')
    .eq('id', wineryId)
    .maybeSingle()
  if (error) throw toCloudError(error)
  return data ? Number(data.revision) : null
}

export const applyChanges = (
  client: SupabaseClient,
  wineryId: string,
  changes: RecordChange[],
  summary: string,
  requestId: string,
) =>
  rpc<{ revision: number; versions: Array<{ collection: string; id: string; version: number }> }>(
    client,
    'apply_winery_changes',
    {
      p_winery_id: wineryId,
      p_changes: changes.map((change) => ({
        collection: change.collection,
        id: change.id,
        op: change.op,
        data: change.data,
        baseVersion: change.baseVersion,
      })),
      p_summary: summary,
      p_request_id: requestId,
      p_client_version: CLIENT_VERSION,
    },
  )

export const createInvitation = (
  client: SupabaseClient,
  wineryId: string,
  role: WineryRole,
  displayName: string,
) =>
  rpc<string>(client, 'create_winery_invitation', {
    p_winery_id: wineryId,
    p_role: role,
    p_display_name: displayName,
  })

export async function listInvitations(client: SupabaseClient, wineryId: string): Promise<Invitation[]> {
  const { data, error } = await client
    .from('winery_invitations')
    .select('id, role, display_name, created_at, expires_at, accepted_at, revoked_at')
    .eq('winery_id', wineryId)
    .order('created_at', { ascending: false })
  if (error) throw toCloudError(error)
  return (data ?? []).map((row) => ({
    id: row.id,
    role: row.role,
    displayName: row.display_name,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    acceptedAt: row.accepted_at,
    revokedAt: row.revoked_at,
  }))
}

/** One record a save changed, as the server logs it. */
export interface ActivityChange {
  collection: string
  id: string
  op: 'insert' | 'update' | 'delete'
}

/** One save to a winery: who made it, when, and what it changed. */
export interface ActivityEntry {
  id: number
  actorId: string | null
  actorName: string | null
  summary: string
  changes: ActivityChange[]
  createdAt: string
}

export interface ActivityFilter {
  actorId?: string
  collection?: string
  /** ISO times: from `since`, up to but not including `until`. */
  since?: string
  until?: string
}

/** A page of a winery's saves, newest first, older than the save numbered `before` when given. */
export async function listActivity(
  client: SupabaseClient,
  wineryId: string,
  filter: ActivityFilter,
  before?: number,
  limit = 50,
): Promise<ActivityEntry[]> {
  let query = client
    .from('winery_activity')
    .select('id, actor, actor_name, summary, changes, created_at')
    .eq('winery_id', wineryId)
  if (filter.actorId) query = query.eq('actor', filter.actorId)
  // As JSON text: supabase-js would write an array as a Postgres array, not JSON.
  if (filter.collection) query = query.contains('changes', JSON.stringify([{ collection: filter.collection }]))
  if (filter.since) query = query.gte('created_at', filter.since)
  if (filter.until) query = query.lt('created_at', filter.until)
  if (before !== undefined) query = query.lt('id', before)
  const { data, error } = await query.order('id', { ascending: false }).limit(limit)
  if (error) throw toCloudError(error)
  return (data ?? []).map((row) => ({
    id: Number(row.id),
    actorId: row.actor,
    actorName: row.actor_name,
    summary: row.summary,
    changes: row.changes ?? [],
    createdAt: row.created_at,
  }))
}

export const revokeInvitation = (client: SupabaseClient, invitationId: string) =>
  rpc<null>(client, 'revoke_winery_invitation', { p_invitation_id: invitationId })

export const previewInvitation = (client: SupabaseClient, token: string) =>
  rpc<InvitationPreview | null>(client, 'preview_winery_invitation', { p_token: token })

export const acceptInvitation = (client: SupabaseClient, token: string, displayName: string) =>
  rpc<string>(client, 'accept_winery_invitation', { p_token: token, p_display_name: displayName })

export const updateMember = (
  client: SupabaseClient,
  wineryId: string,
  userId: string,
  role: WineryRole,
  displayName: string,
) =>
  rpc<null>(client, 'update_winery_member', {
    p_winery_id: wineryId,
    p_user_id: userId,
    p_role: role,
    p_display_name: displayName,
  })

export const removeMember = (client: SupabaseClient, wineryId: string, userId: string) =>
  rpc<null>(client, 'remove_winery_member', { p_winery_id: wineryId, p_user_id: userId })

export async function sendFeedback(
  client: SupabaseClient,
  wineryId: string | null,
  message: string,
  context: Record<string, unknown>,
) {
  const { error } = await client
    .from('beta_feedback')
    .insert({ winery_id: wineryId, message, context })
  if (error) throw toCloudError(error)
}

export async function reportClientError(
  client: SupabaseClient,
  message: string,
  stack: string | undefined,
  context: Record<string, unknown>,
) {
  await client.from('client_errors').insert({
    message: message.slice(0, 2000) || 'Unknown error',
    stack: stack?.slice(0, 8000),
    context,
  })
}

/** Session storage key for an invite token waiting for sign-in. */
export const JOIN_TOKEN_KEY = 'winerywatcher.join'

/** Invite links look like …/#join=<token>. */
export function inviteLink(token: string) {
  const { origin, pathname } = window.location
  return `${origin}${pathname}#join=${token}`
}
