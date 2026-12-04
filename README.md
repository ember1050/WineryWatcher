# WineryWatcher

WineryWatcher is a browser-first winery operations and traceability application
inspired by publicly observable cellar-management workflows. It is designed for
manual data entry and a single maintainable web codebase.

Sensors, live telemetry, device integrations, and hardware control are
deliberately outside the product scope.

## Current capabilities

- Two ways to use it:
  - **Demo**: no account; records are saved in the browser.
  - **Shared wineries** (beta): sign in with email and password, create a
    winery or join one from an invite link, and see every member's changes
    live. Owners invite people as owners, cellar workers, or viewers, and
    the interface follows each role.
- Work orders and fermentation plans can be assigned to winery members, with
  an **Assigned to me** filter and a notification for new assignments.
- Search across tanks, batches, work orders, and supplier lots (Ctrl or
  Cmd+K).
- Coordinate-based cellar map with sections, operational status, pointer and
  keyboard tank positioning, and saved layouts. Barrel groups appear as racks
  of barrels filled in proportion to their contents.
- Cellar creation plus tank administration, including capacity, sanitation
  state, tank type, create/edit/delete, and occupancy-aware validation.
- Batch lifecycle operations:
  - Start and finish batches.
  - Rack while preserving batch identity.
  - Split into child batches with lineage.
  - Blend into a new or existing batch with contribution lineage.
  - Adjust volume with a recorded reason.
- Dynamic manual measurements and analyses with timestamped immutable readings,
  latest-result cards, history, and CSV export.
- Measurement chart for every batch:
  - Time windows (1–30 days or all), date range, pan, zoom, and jump to
    start or latest.
  - Toggle chips for temperature, target, any recorded measurement, the
    plan's expected curve, additions, and operations.
  - Separate °C and measurement axes, with addition labels on the curve.
  - Event lanes for additions and operations, a hover or keyboard readout,
    and a fermentation-day summary.
  - A batch created by a split also shows its parent's readings from before
    the split.
- Fermentation plans:
  - Templates in Administration, with stages keyed to density: target
    temperature, planned additions, instructions, and planned days.
  - Applied per batch. Each density reading moves the plan forward and
    creates the next stage's work orders, with the dosage calculation in
    each order.
  - A batch whose density lags the expected curve is flagged as behind plan
    on the cellar map and in notifications.
- In-app notifications for fermentation behind plan, temperature above
  target, overdue or newly assigned work, low stock, and expiring lots.
- Treatment-product and supplier-lot inventory, dosage calculation, stock
  movements, batch applications, and recall traceability.
- Work orders with due-today and overdue status derived from the schedule.
- Reports:
  - A printable batch report with the curve, plan, treatments, blend and
    split sources, analyses, work orders, and activity.
  - A cellar stock report by tank, variety, vintage, category, or cellar,
    with CSV export.
- CSV exports for operational registers and traceability, and a complete
  JSON backup.
- Responsive desktop/mobile UI with six bottom tabs on phones, a chart-first
  batch screen, and an install option in the account menu.
- Beta feedback from the account menu, error reports from signed-in members,
  and a recovery screen instead of a blank page after an unexpected error.

## Data and sync

The demo and shared wineries use the same screens and domain logic; only
where records are kept differs (`src/wineryData.ts`).

- The demo keeps versioned records under `winerywatcher.v3.*` localStorage
  keys (`src/useLocalWinery.ts`). Version 3 replaced untimed chart arrays
  with timestamped readings, so data saved under the older `v2` keys isn't
  loaded.
- Shared wineries keep each record as a row in Supabase Postgres
  (`supabase/README.md`). Edits show at once and are saved in the background
  (`src/cloud/useCloudWinery.ts`). The database checks each member's role
  and each record's version, so a change made from an out-of-date copy is
  rejected, explained, and replaced with the latest records instead of
  overwriting someone's work. Other members' saves arrive live, with
  refreshes on focus, reconnect, and every minute as fallbacks. Offline edits
  are retried while the app stays open.
- `src/domain.ts` contains pure, validated operational commands.
- `src/fermentation.ts` contains plan logic: the expected curve, stage
  progress, and work-order creation.
- `src/chart.ts`, `src/stock.ts`, and `src/notifications.ts` derive chart
  series, stock totals, and notifications from the stored records.
- `src/types.ts` is the authoritative domain contract.
- `src/data.ts` supplies the resettable demo fixtures. Their dates move with
  the current day, so the demo always shows recent activity.
- `src/export.ts` provides CSV and JSON downloads.

Use **Administration → Reset demo data** to restore the original fixtures.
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

The demo is hosted free on GitHub Pages at
<https://ember1050.github.io/WineryWatcher/>. After the checks pass, every push
to `main` deploys automatically. To redeploy without a new commit, run the CI
workflow manually from the repository's **Actions** tab.

One-time setup: in the repository, open **Settings → Pages**, and under
**Build and deployment** set **Source** to **GitHub Actions**.

The build uses a relative base path (`vite.config.ts`), so the same files work
in the `/WineryWatcher/` subfolder and at a domain root.

The service worker (`src/service-worker.js`) is generated at build time with a
version derived from the build output. GitHub Pages lets browsers reuse files
for 10 minutes, so the worker rechecks the page with the server each time the
app opens and caches each new version directly from the server. A new deploy
appears the next time the app is opened, and the last version stays available
offline.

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
   under **Administration**.
8. Open **Tanks → Stock report**, and a batch's **Report**, to print or save
   them as PDF.
9. Add cellar definitions, analysis fields, treatment products, or tanks from
   Administration, or download a JSON backup.
10. To try a shared winery, select **Sign in** in the demo banner, create an
    account and a winery, then invite a second account from **Settings** and
    open the link in another browser. Assign a work order to that member and
    complete it from the other browser.

Beta testers can start with [docs/beta-testers.md](docs/beta-testers.md).
