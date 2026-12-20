# WineryWatcher

WineryWatcher is a browser-first winery operations and traceability application
inspired by publicly observable cellar-management workflows. It is designed for
manual data entry and a single maintainable web codebase.

Sensors, live telemetry, device integrations, and hardware control are
deliberately outside the product scope.

## Current capabilities

- Every screen has its own web address, so a link or a reload opens the same
  screen, and the browser's or phone's Back button moves between screens.
- Two ways to use it, chosen on the welcome screen and switched from the
  account menu, the demo banner, or the browser's Back button:
  - **Demo**: no account; records are saved in the browser.
  - **Shared wineries** (beta): sign in with email and password, create a
    winery or join one from an invite link, and see every member's changes
    live. Owners invite people as owners, cellar workers, or viewers, and
    the interface follows each role.
- Setting up a shared winery:
  - New wineries start from starter settings (no tanks or wine), a backup,
    or sample records.
  - Owners get a setup checklist they can collapse or dismiss, and empty screens point to the next step.
  - Invites come with a ready-made message to share or copy.
  - Owners can delete a winery and everything in it.
- **Settings**, from the cog or the account menu, in three groups. **You**:
  your account (the name on your records, your email, role, and password).
  **This winery**: the team (members, roles, and invites), activity (every
  save, with who made it, when, and the batches, tanks, orders, and lots it
  changed, filtered by person, records, and dates; owners only), preferences
  (the winery's name, batch numbers, currency, feet or meters, and dates
  month first with a 12-hour clock or day first with a 24-hour one), and data and
  backup (download a backup, or delete the winery). **Cellar setup**:
  cellars, wine, grades, analyses, products, plans, and work-order
  templates. On a phone, Settings
  lists the sections and opens one at a time. Members who aren't owners see
  the setup and preferences read-only, with the owners to ask; owners can let
  cellar workers add new treatment products, varieties, or analyses.
- Work orders and fermentation plans can be assigned to winery members, with
  an **Assigned to me** filter and a notification for new assignments.
- Search across tanks, batches, work orders, and supplier lots (Ctrl or
  Cmd+K).
- Coordinate-based cellar map with operational status. It opens showing the
  whole room, which is 100%, and zooms in from there or to a section; tanks
  too small to read show as tiles (name, fill, and state colour), and the map
  can fill the screen. Each tank type has its own outline: a standard tank,
  a small-lot tank as a long box on feet like the rectangular ones that
  stack, an open-top fermenter with its open rim, and a concrete egg. Each
  barrel is a tank of its own, drawn as a numbered round top, and a barrel
  group is the section the barrels stand in: draw a section such as B1,
  then **Add several** barrels (B1 1, B1 2, and so on) into it.
  Barrel racks from before, one record for a whole rack, still show as racks
  filled in proportion to their contents.
- Barrel care: choose an empty barrel on the map, or several in **Tanks**, to
  **Burn sulfur** or **Fill with holding water**, and later **Top up holding
  water**. An empty barrel's rim says how it's kept, as the key under the
  map explains: yellow for sulfur, blue for holding water, and amber once the
  next burn or top-up is due, with a flame or waves on the barrel too.
  Choosing it says how long ago its care was done and when the next falls,
  or how overdue it is, and picks out the care that's due. The **Storage**
  column says the same, and the bell gives one notice for each section. The
  default intervals are 4 and 3 weeks, set under **Settings → Preferences →
  Barrel care**. Before wine goes back in, the app asks you to confirm the
  barrel was drained and rinsed. The sample winery's **Barrel room** has a
  rack, R1, with barrels in each kind of storage and two due.
- Layout editor, with changes kept as a draft until saved:
  - Move tanks by pointer or keyboard, resize them, and copy and paste them
    with the next free number.
  - Shift-click several tanks to move, size, line up, or space them
    together; **Arrange in rows** tidies a whole cellar, keeping each tank
    in its section.
  - With **Snap** on, as it is at first, a dragged tank lines up with other
    tanks' columns and rows, and a section with other sections' edges and
    the walls, with a guide line while it does. Hold Alt (Option on a Mac)
    to place one freely, or turn **Snap** off; each device keeps the choice.
  - Tanks drawn over each other get a dashed red outline, and a note names
    them until they're moved apart. Outside the editor, a click or tap where
    tanks overlap asks which one you meant.
  - Draw named sections, such as rows and bays, under the tanks; move,
    resize, and layer them. The sample cellar's floor plan is sections. A
    tank's section is the one it stands in: the rail beside the map filters
    by it, the tank list shows and searches it, and **Add tank** and **Add
    several** place new tanks inside the section you choose.
  - Enter a cellar's width and length, in meters or feet, to draw its room
    to scale with one grid square per unit, or drag the room's far corner
    (arrow keys work on it too). Resizing keeps tanks where they stand and
    won't leave any outside the walls; the room can be turned a quarter
    turn, and its north side chosen.
- Quality grades the winery maintains, offered when batches start, blend, or
  have their details edited.
- Batch numbering set by the winery, such as `{YYYY}-WW-{NNN}`, filled in
  automatically or left for people to enter.
- Cellar creation and editing, plus tank administration: prefix and name,
  capacity, tank type (chosen from pictures that match the map), whether
  the card shows the batch number or designation, create/edit/delete, a
  numbered run of up to 100 tanks at once, occupancy-aware validation, and
  each tank's history of the batches it held.
- Tank cleaning: mark an empty tank as cleaned, or create cleaning work orders
  for dirty tanks that mark each tank clean when done. Starting a batch in a
  dirty tank asks you to clean it first or record why not. Each tank's
  history lists who cleaned it and when.
- Batch lifecycle operations:
  - Start (with its start date and, if measured, its starting sugar) and
    finish batches, and see how long each batch has been in its tank.
  - Finishing asks where the wine went: bottles, kegs, or bag-in-box by size
    and count, or a volume sold in bulk or otherwise, with an optional
    bottling lot. What wasn't packaged is recorded as lost. To keep part of a
    batch, split it first.
  - **Batches → Finished** lists each finished batch's last tank, finish
    date, packaging, and bottling lot, to sort and filter by; search finds a
    finished batch by its lot or the tank it was last in.
  - Start a batch without a tank, such as fruit waiting to be crushed, and
    put it in one later. Batches and the cellar map list the batches not in
    a tank. Choosing an empty tank while some wait offers them, and
    **Put in a tank** moves one into an empty tank, adds it to a full tank's
    batch, or makes a new batch of both.
  - Rack while preserving batch identity, with a summary of what arrives.
  - Split into child batches with lineage; volumes are proposed by tank
    capacity. **Choose several on map** picks many destinations at once,
    such as a whole section of barrels, and fills them in order, each up to
    its capacity.
  - Blend into a new or existing batch, including the open one, with
    contribution lineage and a composition breakdown.
  - Choose destination tanks on the cellar map; tanks that can't be used are
    dimmed.
  - Adjust volume with a recorded reason, such as evaporation, spillage, or
    processing loss.
  - Each batch's activity timeline links the batches, tanks, and product lots
    an entry names, such as both tanks of a rack or the lot of a treatment,
    for tracing a recall. Entries recorded before this stay plain text.
- Dynamic manual measurements and analyses with timestamped readings,
  allowed ranges, owner corrections with a visible trail, latest-result
  cards, history, and Excel export.
- Density read in SG, °Oechsle, °Brix, or °KMW, chosen in Settings →
  Analyses. Readings and plans convert when it changes; history entries
  keep the unit they were written in.
- Measurement chart for every batch:
  - Time windows (1 hour to 30 days, or all), date and time range, pan,
    zoom, and jump to start or latest.
  - Several lab series at once, each on its own scale.
  - Toggle chips for temperature, target, any recorded measurement, the
    plan's expected curve, additions, and operations.
  - Separate °C and measurement axes, with addition labels on the curve.
  - Event lanes for additions and operations, a hover or keyboard readout,
    and a fermentation-day summary.
  - Under each density, the readout estimates the sugar left in g/L, from
    the batch's starting sugar, when it has one, and how far the density
    has fallen towards dry (0.993 SG).
  - Choose the **Target** under the chart to set or clear a batch's target
    temperature, with or without a plan. The target line steps through each
    one from when it was set, with a gap while there was none, and the
    batch's history records every change.
  - A batch created by a split also shows its parent's readings from before
    the split.
- Fermentation plans:
  - Templates in Settings → Plans, with stages keyed to density: target
    temperature, planned additions, instructions, and planned days.
  - Applied per batch. Each density reading moves the plan forward and
    creates the next stage's work orders, with the dosage calculation in
    each order.
  - A batch whose density lags the expected curve is flagged as behind plan
    on the cellar map and in notifications.
- In-app notifications for fermentation behind plan, temperature above
  target, overdue or newly assigned work, low stock, and expiring lots.
- Treatment-product and supplier-lot inventory with dosage calculation. Stock
  is added when a lot is received and deducted by each batch application.
  Recall traceability lists every batch a lot went into, with links to each
  batch.
  - Products have a type, pack size, procedure, and links to documents.
  - Doses are by weight (g/hL, g/L, mg/L), or by volume (mL/hL, mL/L) for a
    liquid dosed as itself. A product has a standard unit, and each
    treatment or plan addition can switch to another, converting the number.
  - A product can be dosed by an ingredient in it at a strength, such as SO2
    in a 15% sulfur solution (grams per 100 mL for a liquid, percent by
    weight otherwise). The treatment form works out the product from the
    dose, such as 536 mL adding 80.4 g of SO2.
  - Changing a product's unit or how it's dosed keeps what existing plans
    and planned orders dose.
  - Lots have a price in the winery's currency; they can be counted, written
    off, and closed.
- Work orders:
  - Statuses: open, done, cannot proceed (with a required reason), and
    cancelled, plus due-today and overdue derived from the schedule.
  - Edit details with a change history, estimated minutes, and an assignee.
    Whoever does the work records the minutes worked, even as they mark it
    done.
  - Orders created from a batch appear in that batch's **Planned work**, and
    search and notifications open the order itself.
  - A rack, split, blend, volume change, or treatment can be planned as an
    order; **Finalize** carries the work out. Fermentation plan additions
    finalize as treatments.
  - Print one order or the whole list, with each treatment product's
    procedure and documents.
  - Tick tanks in **Tanks**, or batches in **Batches**, to give each its own
    order; from batches the orders start as analyses, finished by recording
    the batch's reading.
  - Templates for jobs that repeat, kept under **Settings → Cellar setup →
    Work orders**: choose one as a new order's **Template**, and it fills in
    the order's type, name, estimate, and description.
- Links to documents on the web, such as a calibration chart, lab report, or
  procedure, on tanks, batches, and work orders, as products have.
- Reports:
  - A printable batch report with the curve, plan, treatments, blend and
    split sources, analyses, work orders, and activity.
  - A cellar stock report by tank, variety, vintage, category, or cellar,
    with Excel export.
- Tank, batch, and lot lists sort, filter by column, choose columns (kept
  on the device), select rows, and export what's selected or shown to Excel.
- Excel exports for operational registers and traceability, and a complete
  JSON backup.
- Responsive desktop/mobile UI with six bottom tabs on phones, a batch screen
  that opens on its commands, and an install option in the account menu. On
  a computer, everything you can click is at least 24 px and dialogs open in
  their first field; phone fields are 16 px, so Safari doesn't zoom into them.
- Beta feedback from the account menu, error reports from signed-in members,
  and a recovery screen instead of a blank page after an unexpected error.

## Data and sync

The demo and shared wineries use the same screens and domain logic; only
where records are kept differs (`src/storage/wineryData.ts`).

- The demo keeps versioned records under `winerywatcher.v3.*` localStorage
  keys (`src/storage/useLocalWinery.ts`). Version 3 replaced untimed chart arrays
  with timestamped readings, so data saved under the older `v2` keys isn't
  loaded.
- Shared wineries keep each record as a row in Supabase Postgres
  (`supabase/README.md`). Edits show at once and are saved in the background
  (`src/storage/cloud/useCloudWinery.ts`). The database checks each member's role
  and each record's version, so a change made from an out-of-date copy is
  rejected, explained, and replaced with the latest records instead of
  overwriting someone's work. Other members' saves arrive live, with
  refreshes on focus, reconnect, and every minute as fallbacks. Offline edits
  are retried while the app stays open. Each save carries the app's version,
  and the database refuses saves from versions older than a minimum it keeps,
  so a tab still running older code can't save values that now mean
  something else. A nightly backup copies every winery's records
  (`supabase/README.md`).
- `src/domain/domain.ts` contains pure, validated operational commands.
- `src/domain/fermentation.ts` contains plan logic: the expected curve, stage
  progress, and work-order creation.
- `src/domain/chart.ts`, `stock.ts`, and `notifications.ts` derive chart
  series, stock totals, and notifications from the stored records.
- `src/domain/types.ts` is the authoritative domain contract.
- `src/storage/sampleData.ts` supplies the resettable demo fixtures. Their dates move with
  the current day, so the demo always shows recent activity.
- `src/lib/download.ts` and `src/lib/xlsx.ts` provide Excel and JSON downloads.

Source files are grouped by role: `src/app` is the workspace shell,
`src/features/<area>` holds each screen and its dialogs, `src/domain` the
pure rules and types, `src/storage` the demo and shared-winery data stores,
`src/systems` the commands that change a winery, `src/strings` the text,
`src/lib` general tools such as file downloads, and `src/ui` design tokens and
shared components. See
[docs/architecture.md](docs/architecture.md) for the rules each follows.

Use **Settings → Data and backup → Reset demo data** to restore the original
fixtures. When a new version changes the sample winery, a browser's demo
starts again from the new sample by itself, with a note saying so, so new
sample tanks and records always show; changes made in the demo are lost
then.
Demo data is not synchronized between devices; a banner reminds visitors not
to enter real winery records. A JSON backup downloaded from the demo can be
imported when creating a shared winery.

## Run locally

```bash
npm install
npm run dev
```

`.env` holds the Supabase project URL and publishable key. Both are public:
the key only reaches data through row-level security. Without them the app
runs as the demo only.

## Validate

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

GitHub Actions runs the same checks on every pull request and every push to
`main` (`.github/workflows/ci.yml`). Pushes to `main` that pass are deployed.

`scripts/check-backend.mjs` checks the database rules against the real
Supabase project with temporary accounts; see `supabase/README.md`.

## Deploy

The app is hosted free on Cloudflare at <https://app.winerywatcher.workers.dev>:
the demo and shared wineries are the same site. After the checks pass, every
push to `main` deploys automatically (`.github/workflows/ci.yml`), and the
files deployed are exactly the ones the checks built. To redeploy without a new
commit, run the CI workflow manually from the repository's **Actions** tab.

`wrangler.jsonc` names the Cloudflare account and the Worker (`app`); the
address is the Worker name followed by the account's `workers.dev`
subdomain. Cloudflare's docs describe `workers.dev` addresses as meant for
personal or hobby projects, so give the app its own domain before wineries
rely on it.

One-time setup: create a Cloudflare API token from the **Edit Cloudflare
Workers** template on your Cloudflare profile's **API Tokens** page, limited to
the WineryWatcher account, and save it as the `CLOUDFLARE_API_TOKEN` secret
under the repository's **Settings → Secrets and variables → Actions**.

The demo used to live on GitHub Pages; that site is unpublished, and CI deploys
only to Cloudflare.

Every build limits the page to its own files and the Supabase project with a
content security policy. The build also writes a `_headers` file, which
Cloudflare sends with every file: the same policy, a ban on framing the app,
and other security headers.

The build uses a relative base path (`vite.config.ts`), so the same files work
at a domain root or in a subfolder.

The service worker (`src/service-worker.js`) is generated at build time with a
version derived from the build output. Some hosts let browsers reuse a page
for minutes, so the worker rechecks the page with the server each time the app
opens and caches each new version directly from the server, and the last
version stays available offline. A tab already open notices a new deploy when
someone comes back to it, or within ten minutes on screen, and reloads itself
when that would lose nothing; otherwise it offers a reload
(`src/lib/appUpdate.ts`).

The project `.npmrc` keeps registry URLs out of `package-lock.json`, so the
same lockfile installs from your configured npm registry locally and from the
public registry in CI.

## Suggested walkthrough

1. Open tank A03 from the cellar map. Its Pinot Noir is behind plan: compare
   the readings with the dashed plan curve, hover over the chart, and try the
   time windows.
2. Record a density reading at or below 1.020 SG to reach the plan's next
   stage, then find its new work order under **Work orders**.
3. Open the bell to review notifications and jump to the record behind each
   one.
4. Rack the batch to a clean destination, or acknowledge sanitation for a dirty
   destination.
5. Split or blend batches and follow the resulting lineage links.
6. Apply a treatment from a supplier lot and review the inventory movement,
   the recall record, and the new label on the chart.
7. Apply a fermentation plan to another batch, or edit the plan templates
   under **Settings → Plans**.
8. Open **Tanks → Stock report**, and a batch's **Report**, to print or save
   them as PDF.
9. Add cellar definitions, analysis fields, or treatment products under
   **Settings → Cellar setup**, or download a JSON backup from
   **Settings → Data and backup**.
10. To try a shared winery, choose **Use with your team** on the welcome
    screen or in the demo banner. Create an account and a winery, then
    invite a second account from **Settings → Team** and open the
    link in another browser. Assign a work order to that member and complete
    it from the other browser.

Beta testers can start with [docs/beta-testers.md](docs/beta-testers.md).

Features that aren't built yet are listed in [docs/roadmap.md](docs/roadmap.md).
