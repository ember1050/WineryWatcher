# WineryWatcher

WineryWatcher is a browser-first winery operations and traceability application
inspired by publicly observable cellar-management workflows. It is designed for
manual data entry and a single maintainable web codebase.

Sensors, live telemetry, device integrations, and hardware control are
deliberately outside the product scope.

## Current capabilities

- Persistent cellar, tank, batch, work-order, treatment, and administration
  data stored in the browser.
- Coordinate-based cellar map with sections, operational status, pointer and
  keyboard tank positioning, and saved layouts.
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
- Treatment-product and supplier-lot inventory, dosage calculation, stock
  movements, batch applications, and recall traceability.
- Work-order creation and status management.
- CSV exports for operational registers and traceability, printable batch
  records, and a complete JSON backup.
- Responsive desktop/mobile UI and installable PWA metadata.

## Local data model

The current product is a functional local-first build rather than a hosted
multi-user service:

- Versioned records are stored under `winerywatcher.v2.*` localStorage keys.
- `src/domain.ts` contains pure, validated operational commands.
- `src/types.ts` is the authoritative domain contract.
- `src/data.ts` supplies the resettable demo fixtures.
- `src/export.ts` provides CSV and JSON downloads.

Use **Administration → Reset demo data** to restore the original fixtures.
Browser data is not synchronized between devices, and the JSON backup is
download-only at this stage. A banner in the app reminds visitors that it's a
demo and not to enter real winery records.

The planned hosted phase moves these same domain commands to transactional
Postgres functions through Supabase, with authentication, row-level security,
multi-user attribution, and durable cloud storage.

## Run locally

```bash
npm install
npm run dev
```

## Validate

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

GitHub Actions runs the same checks on every pull request and every push to
`main` (`.github/workflows/ci.yml`). Pushes to `main` that pass are deployed.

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

1. Open an occupied tank from the cellar map and record a manual reading.
2. Rack the batch to a clean destination, or acknowledge sanitation for a dirty
   destination.
3. Split or blend batches and follow the resulting lineage links.
4. Apply a treatment from a supplier lot and review the inventory movement and
   recall record.
5. Create and complete a work order.
6. Add cellar definitions, analysis fields, treatment products, or tanks from
   Administration.
7. Export a register, print a batch record, or download a JSON backup.
