# WineryWatcher

A browser-first app for running a winery cellar: tanks and barrels on a
cellar map, each batch's history, readings and fermentation plans, treatments
and stock, and work orders for the team. It runs on computers and phones
from one web codebase and installs like an app. Records are entered by hand;
sensors and hardware are out of scope.

Use it at <https://app.winerywatcher.workers.dev>. The demo keeps its
records in your browser; shared wineries sync between members.

## Features

- **Cellar map**: tanks and barrels to scale, their state at a glance, and a
  layout editor.
- **Batches**: start, rack, split, blend, adjust, and finish, with history
  and lineage for tracing.
- **Readings and plans**: measurements in the winery's units, a chart for
  each batch, and fermentation plans that create work stage by stage.
- **Treatments and stock**: products, supplier lots, dose calculation, and
  recall tracing.
- **Work orders**: assign, plan operations, print, and finish.
- **Shared wineries**: owners, cellar workers, and viewers; invites, live
  updates, an activity log, and nightly backups.
- **Exports**: Excel registers, printable reports, and a JSON backup.

See the [tester guide](docs/beta-testers.md) and the
[roadmap](docs/roadmap.md).

## Develop

```bash
npm install
npm run dev
```

`.env` holds the Supabase URL and publishable key. Both are public: data is
reached only through row-level security. Without them the app runs as the
demo only.

Before pushing:

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

Code layout and rules: [docs/architecture.md](docs/architecture.md).
Backend, migrations, and backups: [supabase/README.md](supabase/README.md).

## Deploy

CI (`.github/workflows/ci.yml`) runs the checks on every pull request and
push to `main`, and deploys `main` to Cloudflare (`wrangler.jsonc`) when they
pass. It uses the `CLOUDFLARE_API_TOKEN` repository secret: an Edit
Cloudflare Workers token limited to the WineryWatcher account. To redeploy
without a commit, run the workflow from **Actions**.

Releases go out in the morning. Each commit that changes what people see
adds a line to [CHANGELOG.md](CHANGELOG.md) under Unreleased, below the day it
was made. When a release goes out, and not before, it renames Unreleased to its
version, YYMMDD.Major.Minor.Patch:
the day it goes live (UTC), then the next number by semantic versioning, as npm
packages do. A release that raises the app version the server requires (older
copies can no longer save) is a new major, one with new features a new minor,
and one with fixes alone a new patch. It keeps one to five lines, and starts a
new, empty Unreleased above it. The app shows the new version's changes to people
coming back, and the deploy stops while Unreleased still lists changes.
