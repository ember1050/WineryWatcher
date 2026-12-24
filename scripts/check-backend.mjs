// Checks the shared-winery backend end to end against a real Supabase project.
// It creates temporary users (owner, cellar worker, viewer, outsider) and
// removes them and their winery afterwards.
//
//   SUPABASE_SECRET_KEY=sb_secret_... node scripts/check-backend.mjs
//
// The secret key is needed only to create and delete the test users. Never
// commit it. The URL and publishable key are read from .env.
import { readdirSync, readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
)
const url = process.env.SUPABASE_URL ?? env.VITE_SUPABASE_URL
const publishable = process.env.SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY
const secret = process.env.SUPABASE_SECRET_KEY
if (!url || !publishable || !secret) {
  console.error('Set SUPABASE_SECRET_KEY (and .env must hold the URL and publishable key).')
  process.exit(2)
}

// The version the app sends with each save, and the lowest the server accepts, as the
// repository has them (#7): the last value the migrations give the minimum.
const clientVersion = Number(
  /export const CLIENT_VERSION = (\d+)/.exec(readFileSync(new URL('../src/storage/cloud/api.ts', import.meta.url), 'utf8'))?.[1],
)
const migrations = new URL('../supabase/migrations/', import.meta.url)
const minimumVersion = readdirSync(migrations)
  .sort()
  .flatMap((file) => [...readFileSync(new URL(file, migrations), 'utf8').matchAll(/min_client_version(?:\)\s*values\s*\(|\s*=\s*)(\d+)/g)])
  .reduce((_, match) => Number(match[1]), 0)

const run = `check-${Date.now().toString(36)}`
const password = `Ww-${crypto.randomUUID()}`
const results = []
const created = { users: [], wineries: [] }

function check(name, ok, detail = '') {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

async function call(path, { method = 'GET', token, key = publishable, body } = {}) {
  const response = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: key,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: response.status, json }
}

// Secret keys aren't JWTs, so they go only in the apikey header.
const admin = (path, options = {}) => call(path, { ...options, key: secret })

async function createUser(label) {
  const email = `${run}-${label}@example.com`
  const made = await admin('/auth/v1/admin/users', {
    method: 'POST',
    body: { email, password, email_confirm: true },
  })
  if (made.status >= 300) throw new Error(`create ${label}: ${made.status} ${JSON.stringify(made.json)}`)
  created.users.push(made.json.id)
  const session = await call('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  })
  if (session.status >= 300) throw new Error(`sign in ${label}: ${session.status}`)
  return { id: made.json.id, email, token: session.json.access_token }
}

const rpc = (user, name, args) =>
  call(`/rest/v1/rpc/${name}`, { method: 'POST', token: user?.token, body: args })
const ok = (response) => response.status >= 200 && response.status < 300
const denied = (response) => response.status === 401 || response.status === 403

let wineryId
let revision = 0
const versions = new Map()
/** Saves as the app does, with its version; `version: null` saves as an app from before versions. */
const save = async (user, changes, requestId, version = clientVersion) => {
  const response = await rpc(user, 'apply_winery_changes', {
    p_winery_id: wineryId,
    p_changes: changes,
    p_summary: 'Backend check',
    p_request_id: requestId ?? crypto.randomUUID(),
    ...(version === null ? {} : { p_client_version: version }),
  })
  if (ok(response)) {
    revision = response.json.revision
    for (const entry of response.json.versions) {
      versions.set(`${entry.collection}/${entry.id}`, entry.version)
    }
  }
  return response
}
const upsert = (collection, id, data) => ({
  collection,
  id,
  op: 'upsert',
  data: { id, ...data },
  baseVersion: versions.get(`${collection}/${id}`) ?? null,
})
const describe = (response) => `${response.status} ${response.json?.code ?? ''} ${response.json?.message ?? ''}`.trim()

try {
  const owner = await createUser('owner')
  const worker = await createUser('worker')
  const viewer = await createUser('viewer')
  const outsider = await createUser('outsider')

  // Winery setup
  const made = await rpc(owner, 'create_winery', { p_name: 'Backend Check Cellars', p_display_name: 'Olive Owner' })
  wineryId = made.json
  if (typeof wineryId === 'string') created.wineries.push(wineryId)
  check('owner creates a winery', ok(made) && typeof wineryId === 'string', describe(made))

  const seeded = await save(owner, [
    upsert('vessels', 't1', { name: 'T1', capacityL: 1000, cleanliness: 'clean', batchId: 'b1' }),
    upsert('vessels', 't2', { name: 'T2', capacityL: 500, cleanliness: 'clean' }),
    upsert('batches', 'b1', { number: 'B-1', status: 'active', vesselId: 't1', currentVolumeL: 800 }),
    upsert('cellars', 'c1', { name: 'Main' }),
  ])
  check('owner saves records atomically', ok(seeded) && seeded.json.versions.length === 4, describe(seeded))

  // Database-enforced rules
  const duplicateTank = await save(owner, [upsert('vessels', 't3', { name: ' t1 ', capacityL: 10 })])
  check('tank names are unique regardless of case', duplicateTank.json?.code === '23P01', describe(duplicateTank))
  // An archived tank keeps its name in its history, but a tank in use may take it.
  const archivedTank = await save(owner, [
    upsert('vessels', 't4', { name: 'T4', capacityL: 10, cleanliness: 'clean', archivedAt: '2026-12-20T00:00:00.000Z' }),
  ])
  const reusedName = await save(owner, [upsert('vessels', 't5', { name: ' t4 ', capacityL: 10, cleanliness: 'clean' })])
  check("an archived tank's name can be used again", ok(archivedTank) && ok(reusedName), `${describe(archivedTank)}; ${describe(reusedName)}`)
  const restoredOnto = await save(owner, [upsert('vessels', 't4', { name: 'T4', capacityL: 10, cleanliness: 'clean' })])
  check("an archived tank isn't restored onto a name in use", restoredOnto.json?.code === '23P01', describe(restoredOnto))
  // Deleted again, so the checks below find the records they expect.
  const tidied = await save(
    owner,
    ['t4', 't5'].map((id) => ({ collection: 'vessels', id, op: 'delete', baseVersion: versions.get(`vessels/${id}`) })),
  )
  check('owners delete tanks', ok(tidied), describe(tidied))
  const secondBatch = await save(owner, [
    upsert('batches', 'b2', { number: 'B-2', status: 'active', vesselId: 't1', currentVolumeL: 10 }),
  ])
  check('one active batch per tank', secondBatch.json?.code === '23P01', describe(secondBatch))
  const negative = await save(owner, [
    upsert('batches', 'b1', { number: 'B-1', status: 'active', vesselId: 't1', currentVolumeL: -5 }),
  ])
  check("volumes can't go negative", negative.json?.code === '23514', describe(negative))
  const swap = await save(owner, [
    upsert('batches', 'b1', { number: 'B-1', status: 'active', vesselId: 't2', currentVolumeL: 400 }),
    upsert('batches', 'b3', { number: 'B-3', status: 'active', vesselId: 't1', currentVolumeL: 100 }),
  ])
  check('one save can move a batch out of a tank and another in', ok(swap), describe(swap))

  // Version conflicts and retries
  const stale = upsert('batches', 'b1', { number: 'B-1', status: 'active', vesselId: 't2', currentVolumeL: 300 })
  const first = await save(owner, [stale])
  const second = await save(owner, [stale])
  check(
    'a stale version is rejected, not overwritten',
    ok(first) && second.status === 409 && second.json?.code === 'PT409',
    describe(second),
  )
  const requestId = crypto.randomUUID()
  const retryChange = upsert('batches', 'b1', { number: 'B-1', status: 'active', vesselId: 't2', currentVolumeL: 250 })
  const once = await save(owner, [retryChange], requestId)
  const again = await save(owner, [retryChange], requestId)
  check(
    'retrying a save returns its first result',
    ok(once) && ok(again) && again.json.revision === once.json.revision,
    `revision ${once.json?.revision} then ${again.json?.revision}`,
  )

  // App versions (#7)
  check("the app's version meets the server's minimum", clientVersion >= minimumVersion, `app ${clientVersion}, minimum ${minimumVersion}`)
  const serverRevision = async () =>
    (await call(`/rest/v1/wineries?select=revision&id=eq.${wineryId}`, { token: owner.token })).json?.[0]?.revision
  const revisionBefore = await serverRevision()
  // Saved again as it is, so a save that's let through leaves the records as they were.
  const unversioned = await save(owner, [upsert('cellars', 'c1', { name: 'Main' })], undefined, null)
  const revisionAfter = await serverRevision()
  if (minimumVersion > 0) {
    check(
      'a save from an app older than the minimum is refused, and changes nothing',
      unversioned.status === 426 && unversioned.json?.code === 'PT426' && revisionAfter === revisionBefore,
      `${describe(unversioned)}; revision ${revisionBefore} then ${revisionAfter}`,
    )
  } else {
    check('apps from before versions still save while the minimum is 0', ok(unversioned), describe(unversioned))
  }
  const belowMinimum = minimumVersion > 0 ? await save(owner, [upsert('cellars', 'c1', { name: 'Main' })], undefined, minimumVersion - 1) : null
  if (belowMinimum) check('a version below the minimum is refused', belowMinimum.json?.code === 'PT426', describe(belowMinimum))

  // Invitations
  const workerToken = (await rpc(owner, 'create_winery_invitation', {
    p_winery_id: wineryId,
    p_role: 'cellar_worker',
    p_display_name: 'Wes Worker',
  })).json
  const viewerToken = (await rpc(owner, 'create_winery_invitation', {
    p_winery_id: wineryId,
    p_role: 'viewer',
    p_display_name: 'Vera Viewer',
  })).json
  check('owner creates invite links', typeof workerToken === 'string' && workerToken.length === 48)
  const sneaky = await rpc(outsider, 'create_winery_invitation', {
    p_winery_id: wineryId,
    p_role: 'owner',
    p_display_name: 'Sneaky',
  })
  check("non-members can't create invites", denied(sneaky), describe(sneaky))
  const preview = await rpc(worker, 'preview_winery_invitation', { p_token: workerToken })
  check(
    'invite preview shows the winery and role',
    preview.json?.wineryName === 'Backend Check Cellars' && preview.json?.role === 'cellar_worker' && preview.json?.status === 'open',
    describe(preview),
  )
  const accepted = await rpc(worker, 'accept_winery_invitation', { p_token: workerToken, p_display_name: '' })
  await rpc(viewer, 'accept_winery_invitation', { p_token: viewerToken, p_display_name: 'Vera V.' })
  check('accepting an invite joins the winery', accepted.json === wineryId, describe(accepted))
  const reused = await rpc(outsider, 'accept_winery_invitation', { p_token: workerToken, p_display_name: 'Thief' })
  check('an invite link works only once', /already used/.test(reused.json?.message ?? ''), describe(reused))
  const bogus = await rpc(outsider, 'preview_winery_invitation', { p_token: 'nope' })
  check('an invalid invite reveals nothing', ok(bogus) && bogus.json === null, describe(bogus))

  // Reading
  const snapshot = await rpc(worker, 'get_winery_snapshot', { p_winery_id: wineryId })
  check(
    'members load the winery snapshot',
    ok(snapshot) && snapshot.json.records.length === 5 && snapshot.json.role === 'cellar_worker',
    `${snapshot.json?.records?.length} records`,
  )
  check(
    'snapshot lists members by name',
    snapshot.json?.members?.map((member) => member.displayName).join(', ') === 'Olive Owner, Wes Worker, Vera V.',
    snapshot.json?.members?.map((member) => member.displayName).join(', '),
  )
  const outsiderRows = await call(`/rest/v1/winery_records?winery_id=eq.${wineryId}&select=id`, { token: outsider.token })
  check('outsiders see no records', ok(outsiderRows) && Array.isArray(outsiderRows.json) && outsiderRows.json.length === 0)
  const outsiderSnapshot = await rpc(outsider, 'get_winery_snapshot', { p_winery_id: wineryId })
  check("outsiders can't load the snapshot", denied(outsiderSnapshot), describe(outsiderSnapshot))
  const anonymous = await rpc(null, 'get_winery_snapshot', { p_winery_id: wineryId })
  check('signed-out requests are refused', denied(anonymous), describe(anonymous))
  const directWrite = await call('/rest/v1/winery_records', {
    method: 'POST',
    token: owner.token,
    body: { winery_id: wineryId, collection: 'cellars', id: 'x', data: {} },
  })
  check("tables can't be written directly", denied(directWrite), describe(directWrite))

  // Role rules
  for (const record of snapshot.json.records) versions.set(`${record.collection}/${record.id}`, record.version)
  const workerBatch = await save(worker, [
    upsert('batches', 'b1', { number: 'B-1', status: 'active', vesselId: 't2', currentVolumeL: 240 }),
  ])
  check('cellar workers record batch work', ok(workerBatch), describe(workerBatch))
  const workerCellar = await save(worker, [upsert('cellars', 'c2', { name: 'Annex' })])
  check("cellar workers can't change settings", denied(workerCellar), describe(workerCellar))
  const workerCapacity = await save(worker, [
    upsert('vessels', 't2', { name: 'T2', capacityL: 9999, cleanliness: 'clean' }),
  ])
  check("cellar workers can't edit tank details", denied(workerCapacity), describe(workerCapacity))
  const workerClean = await save(worker, [
    upsert('vessels', 't2', { name: 'T2', capacityL: 500, cleanliness: 'needs-cleaning' }),
  ])
  check('cellar workers can mark a tank for cleaning', ok(workerClean), describe(workerClean))
  const cleaning = { vesselId: 't2', at: '2026-12-07T08:00:00.000Z', by: 'Worker' }
  const workerCleaning = await save(worker, [upsert('sanitation-records', 's1', cleaning)])
  check('cellar workers add to the cleaning history', ok(workerCleaning), describe(workerCleaning))
  const rewrite = await save(worker, [upsert('sanitation-records', 's1', { ...cleaning, by: 'Someone else' })])
  check("cellar workers can't change the cleaning history", denied(rewrite) && /cleaning history/.test(rewrite.json?.message ?? ''), describe(rewrite))
  const ownerFix = await save(owner, [upsert('sanitation-records', 's1', { ...cleaning, by: 'Owner' })])
  check('owners can correct the cleaning history', ok(ownerFix), describe(ownerFix))
  const template = { name: 'Pump over', type: 'General', description: 'Pump over the cap.', active: true }
  const ownerTemplate = await save(owner, [upsert('work-order-templates', 'wot1', template)])
  check('owners keep work-order templates', ok(ownerTemplate), describe(ownerTemplate))
  const workerTemplate = await save(worker, [upsert('work-order-templates', 'wot2', template)])
  check("cellar workers can't change work-order templates", denied(workerTemplate), describe(workerTemplate))
  const workerDelete = await save(worker, [
    { collection: 'cellars', id: 'c1', op: 'delete', baseVersion: versions.get('cellars/c1') },
  ])
  check("cellar workers can't delete", denied(workerDelete), describe(workerDelete))
  const viewerWrite = await save(viewer, [
    upsert('batches', 'b1', { number: 'B-1', status: 'active', vesselId: 't2', currentVolumeL: 1 }),
  ])
  check("viewers can't change records", denied(viewerWrite), describe(viewerWrite))

  // Lists an owner opens to cellar workers
  const closedAdd = await save(worker, [upsert('treatment-products', 'p-new', { name: 'Tannin W' })])
  check("cellar workers can't add products until an owner allows it", denied(closedAdd), describe(closedAdd))
  const selfOpen = await save(worker, [upsert('settings', 'winery', { workerAdds: ['treatmentProducts'] })])
  check("cellar workers can't open lists themselves", denied(selfOpen), describe(selfOpen))
  const opened = await save(owner, [upsert('settings', 'winery', { currency: 'USD', workerAdds: ['treatmentProducts'] })])
  check('owners open a list to cellar workers', ok(opened), describe(opened))
  const workerAdd = await save(worker, [upsert('treatment-products', 'p-new', { name: 'Tannin W' })])
  check('cellar workers add to an opened list', ok(workerAdd), describe(workerAdd))
  const workerEdit = await save(worker, [upsert('treatment-products', 'p-new', { name: 'Tannin W2' })])
  check("cellar workers can't change items in an opened list", denied(workerEdit), describe(workerEdit))
  const stillClosed = await save(worker, [upsert('varieties', 'v-new', { name: 'Gamay' })])
  check('other lists stay closed to cellar workers', denied(stillClosed), describe(stillClosed))
  // Options in owners' own lists (#9), one record each.
  const option = { listId: 'growers', name: 'Müller', active: true }
  const closedOption = await save(worker, [upsert('list-items', 'o1', option)])
  check("cellar workers can't add options until an owner allows it", denied(closedOption), describe(closedOption))
  const optionsOpened = await save(owner, [upsert('settings', 'winery', { currency: 'USD', workerAdds: ['treatmentProducts', 'listItems'] })])
  check('owners open their lists of options to cellar workers', ok(optionsOpened), describe(optionsOpened))
  const workerOption = await save(worker, [upsert('list-items', 'o1', option)])
  check('cellar workers add options to them', ok(workerOption), describe(workerOption))
  const workerRename = await save(worker, [upsert('list-items', 'o1', { ...option, name: 'Mueller' })])
  check("cellar workers can't change options", denied(workerRename), describe(workerRename))
  const ownerRename = await save(owner, [upsert('list-items', 'o1', { ...option, name: 'Mueller' })])
  check('owners change options', ok(ownerRename), describe(ownerRename))
  const viewerAdd = await save(viewer, [upsert('treatment-products', 'p-viewer', { name: 'Tannin V' })])
  check("viewers can't add to an opened list", denied(viewerAdd), describe(viewerAdd))

  // Membership administration
  const promote = await rpc(worker, 'update_winery_member', {
    p_winery_id: wineryId,
    p_user_id: worker.id,
    p_role: 'owner',
    p_display_name: 'Wes',
  })
  check("members can't promote themselves", denied(promote), describe(promote))
  const rename = await rpc(worker, 'update_winery_member', {
    p_winery_id: wineryId,
    p_user_id: worker.id,
    p_role: 'cellar_worker',
    p_display_name: 'Wes W.',
  })
  check('members can rename themselves', ok(rename), describe(rename))
  const demoteLast = await rpc(owner, 'update_winery_member', {
    p_winery_id: wineryId,
    p_user_id: owner.id,
    p_role: 'viewer',
    p_display_name: 'Olive Owner',
  })
  check("the last owner can't be demoted", /at least one owner/.test(demoteLast.json?.message ?? ''), describe(demoteLast))
  const removeViewer = await rpc(owner, 'remove_winery_member', { p_winery_id: wineryId, p_user_id: viewer.id })
  const afterRemoval = await rpc(viewer, 'get_winery_snapshot', { p_winery_id: wineryId })
  check('a removed member loses access', ok(removeViewer) && denied(afterRemoval), describe(afterRemoval))

  // Beta feedback and error reports
  const feedback = await call('/rest/v1/beta_feedback', {
    method: 'POST',
    token: worker.token,
    body: { message: 'Backend check feedback', winery_id: wineryId },
  })
  check('signed-in users send feedback', feedback.status === 201, describe(feedback))
  const readFeedback = await call('/rest/v1/beta_feedback?select=message', { token: worker.token })
  check("feedback can't be read back by users", denied(readFeedback), describe(readFeedback))
  const spoofed = await call('/rest/v1/client_errors', {
    method: 'POST',
    token: worker.token,
    body: { message: 'x', user_id: owner.id },
  })
  check("error reports can't impersonate another user", denied(spoofed), describe(spoofed))

  const activity = await call(
    `/rest/v1/winery_activity?winery_id=eq.${wineryId}&select=actor_name,summary&order=id.asc`,
    { token: owner.token },
  )
  check(
    'every save is attributed to a member',
    ok(activity) && activity.json.every((row) => row.actor_name) && activity.json.some((row) => row.actor_name === 'Wes Worker'),
    `${activity.json?.length} saves`,
  )
  check('the winery revision advances with saves', revision > 0, `revision ${revision}`)

  // Deleting the winery: owners only, typing its name, which the server checks too (#19)
  const named = { p_winery_id: wineryId, p_name: 'Backend Check Cellars' }
  const workerDeletes = await rpc(worker, 'delete_winery', named)
  check("cellar workers can't delete the winery", denied(workerDeletes), describe(workerDeletes))
  const outsiderDeletes = await rpc(outsider, 'delete_winery', named)
  check("outsiders can't delete the winery", denied(outsiderDeletes), describe(outsiderDeletes))
  const misnamed = await rpc(owner, 'delete_winery', { ...named, p_name: 'backend check cellars' })
  check('owners must type its name exactly', !ok(misnamed) && describe(misnamed).includes('name exactly'), describe(misnamed))
  const deleted = await rpc(owner, 'delete_winery', named)
  const recordsLeft = await admin(`/rest/v1/winery_records?winery_id=eq.${wineryId}&select=id`)
  const membersLeft = await admin(`/rest/v1/winery_members?winery_id=eq.${wineryId}&select=user_id`)
  check(
    'owners delete the winery with its records and members',
    ok(deleted) && recordsLeft.json?.length === 0 && membersLeft.json?.length === 0,
    describe(deleted),
  )
  const workerList = await rpc(worker, 'list_my_wineries', {})
  check(
    "a deleted winery leaves members' lists",
    ok(workerList) && !workerList.json.some((row) => row.winery_id === wineryId),
    describe(workerList),
  )
} catch (error) {
  check('backend check ran to completion', false, error instanceof Error ? error.message : String(error))
} finally {
  for (const id of created.wineries) {
    await admin(`/rest/v1/wineries?id=eq.${id}`, { method: 'DELETE' })
  }
  for (const id of created.users) {
    await admin(`/auth/v1/admin/users/${id}`, { method: 'DELETE' })
  }
  const leftover = await admin('/rest/v1/wineries?select=id&name=eq.Backend%20Check%20Cellars')
  console.log(
    `cleanup: removed ${created.users.length} users and ${created.wineries.length} winery; ` +
      `${Array.isArray(leftover.json) ? leftover.json.length : '?'} check wineries remain`,
  )
}

const failed = results.filter((passed) => !passed).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exitCode = failed ? 1 : 0
