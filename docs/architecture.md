# Architecture

How the code is organised, and the rules that keep it small enough for one
person to maintain. Settings (with its Cellar setup sections) and Members are
the reference screens; other screens move over to these rules as they are
next changed.

## Folders

| Folder | Holds | Imports from |
|---|---|---|
| `src/domain` | Types and pure rules, with no React | nothing else in `src`; its tests use the sample data |
| `src/storage` | The demo and shared-winery stores, which both provide `WineryData` | domain |
| `src/systems` | Commands that change a winery, and the context screens read it from | domain, storage, strings |
| `src/strings` | Every piece of text the app shows | nothing |
| `src/lib` | General tools that know nothing of wineries: file downloads, the Excel writer, and settings kept on this device | nothing |
| `src/ui` | Design tokens and shared components | domain, strings, lib |
| `src/features/<area>` | A screen and its dialogs | any of the above |
| `src/app` | The workspace shell, which provides the open winery to every screen | any of the above |

## Changing data: commands

A command is a pure function in `src/systems`:
`(state, input) => { changes, notice? }`. It returns only the collections
it changes, and throws a `CommandError` worded for the person using the app
when the input can't be saved. Commands are unit-tested without React
(`src/systems/definitions.test.ts`).

Screens read the open winery with `useWinery()` (its data, the user's
permissions in `can`, the current user, demo or shared mode, and `notify`)
and run commands with `useCommand`, which saves the changes to whichever
store is open and keeps the last refusal to show beside the form:

```tsx
const save = useCommand(saveCellar)
// ...
<InlineForm error={save.error} onSubmit={() => save.run(draft) && onDone()} submitLabel={c.save}>
```

Cleaning history keeps itself: any change that leaves a tank clean with a
new last-cleaned time adds a sanitation record, by `cleaningsBetween` in
`useCommand` and in the workspace's `setVessels`. On a shared winery,
cellar workers can add records but only owners can change them.

## Removing things: delete what nothing uses, archive what history needs

Records refer to each other by id, so nothing is deleted while a record
names it. The rules are in `src/domain/removal.ts`.

- A tank no wine has been in can be deleted, with its map place and
  cleanings. Any empty tank can be archived (`archivedAt`), for good or for
  part of a season; one that has held wine can only be archived. Both need the tank
  empty, with no open work orders for it.
- Archived tanks stay in `state.vessels`: commands write that whole list back,
  and on a shared winery a tank missing from it is deleted. Screens and
  choices use tanks in use (`inUse`), which the workspace passes as `tanks`.
  Operations refuse to put wine in an archived tank, and its name is free for a
  tank in use.
- A cellar is deleted, with its sections, once no tank in use stands in it.
  Setup items that records use can only be hidden; templates can always be
  deleted, since what was made from them keeps its own copy.

## Forms: provided until changed

Reading sets (#8), the measurements recorded together, are the first
customizable forms. `src/domain/forms.ts` provides some; the winery's settings
record keeps only its changes: `forms`, its own sets and its copies of
provided ones under the same id, and `removedForms`, the provided ones it
deleted. A winery stores nothing until an owner changes a set.

Batch forms (#9) are kept the same way, as what New batch asks for. Their rows
are the app's batch fields, which a winery can rename (`batchLabels`), and its
own fields (`fields`). Values live on the batch as `fields`, by field id; a
choice stores option ids, so renaming an option renames it everywhere. Once a
batch has a value, the field keeps its type and options and can only be turned
off. Owners' own lists of options (`lists`) are in the settings record, and
their options are `list-items` records, a record kind of their own so cellar
workers can add options when an owner allows.

Reading sets hold measurements only. A comment given with readings follows
what was measured in the text of their timeline entry, as an operation's
comment does. A table for several wines keeps each wine's comment as typed
(`comments` on the round) and books it with that wine's readings; a comment
with no reading to go with it stops the booking rather than being lost.
Reading fields, which an older version let sets hold, are gone: values
recorded with them stay on their timeline entries (`fields` on the entry, as
a filtered move's are), and a set's rows for them are dropped when it's next
saved.

Work-order templates (#15) ask for the winery's work-order fields the same
way: `items` lists each field id and whether it's required, and a checklist
step (type `step`, on work orders only) is a field ticked once done. A step
can be typed into a template (`NewStepItem`): `saveWorkOrderTemplate` makes
it a step field when the template is saved, or uses the step of that name. A
template can also name a reading set (`readingSetId`): an Analysis order
measures it in its own table (below), and an order of another kind for one
wine is finalized in the readings form with it chosen. A new order copies
both, so changing the
template later leaves it as it was. Values live on the order as `fields`, and
it can't be marked done until its required fields and steps are. New wineries
and the demo start with some, and with filtration fields (the grade and the
sheets drawn from lists), in their settings record
(`src/storage/sampleData.ts`); unlike provided forms they're stored, so
wineries made before them don't get them, nor the Fermentation check and Add
nutrients templates. A Filtration order's plan is a rack
with a filtration (`planSuits`), so its fields are the filtration fields.
The app's own work-order fields can be renamed as batch fields are
(`workOrderLabels`); `workOrderLabel` gives the winery's name, or until then
each place's own word, such as Type for the list's column.
A template for several tanks (`severalTanks`, General and Cleaning only)
makes one order whose round is of kind `tanks`: its `vesselIds`, the wines in
them when it was made (`batchIds`, so wine pages list it and older copies
reading `round.batchIds` don't break), the tanks left out (`skipped`), and
`values` by tank and field. `stillToDoOf` names what each tank ticked still
lacks; it's finished with Mark done, and a cleaning records each empty tank
as cleaned. Settings edits a template under its list (`EditableList`'s
`editBelow`), beside `TemplatePreview`: an order from it in the order
window's own body (`WorkOrderWindow`), inert, so the preview is what's shown.
An analysis or treatment is shown for the wine in the first tank that has one.

A new order's Target is chosen, not typed (`TargetField`,
`src/domain/targets.ts`): tanks and wines, keyed `tank:<id>` and `wine:<id>`.
Each makes its own order, with its `vesselId`, `batchId`, and `target` as text
for lists, print, and search, and a general job may have none (`target` is
empty). An analysis, a treatment, or a template for several tanks makes one
order for all of them. An Analysis
order for wines is always a round of kind `analysis`, even for one wine, typed
into and finished by saving its table (`awaitsBooking`) rather than marked
done.

An order with a `parentId` is a step of that order (#15), one level only
(`src/domain/workOrderSteps.ts`). No step moves wine itself: a Filtration step
rides on its order's rack, split, or blend, ticking Filtered in that plan and
keeping its details there, and finalizing the move marks it done. A template
lists the templates whose orders become each new order's steps
(`stepTemplateIds`); the new-order window lists those with any added there,
and may offer a Filtration before the move is planned (`draftStepTypes`). A
step is added in `StepDialog`, over its order's window and on the page body,
so the order's form, if it's in one, doesn't take its Enter or its submit.
It has the order's form: what its window changed the step keeps
(`StepChoice`), and the rest it has from its order when made (`newStep`).
Tables put rows under their parent with `DataTable`'s `parentKey`. Once an
order is done, by any route, Workspace asks whether to mark its open steps
done too (`openStepsOf`); a step that's blocked, has fields to fill in, or
has its own plan, readings, or table to finish stays open and is named.

A Treatment order lists its additions (`additions`, `src/domain/additions.ts`):
a line for each wine and product, with its lot, dose, and amount in the lot's
unit, worked out from the wine's volume or typed when planned. A new order
plans them in a list (`PlannedTreatments`, `additionsDraft.ts`), each in its
wine's Treatment dialog and given to every wine chosen by its volume
(`sameFor`). A Treatment template's `products` are planned for each wine
chosen (`templateTreatments`, from the oldest lot in stock), marked `brought`
so they go when the template does unless changed, and a product a template
adds counts as in use (`productInUse`). Ticking a line
adds it at once (`bookAddition`, through `applyTreatment`), from its lot or
another of the same product, and keeps who, when, and the treatment it made
(`done`). Unticking takes it back (`takeBackAddition`): the treatment stays on
record marked `takenBack`, since cellar workers can't delete records, and lists,
totals, and charts skip it (`appliedTreatments` in `Workspace.tsx`); the amount
goes back to the lot as an adjustment, and the wine's history says so. A line
can be left out (`skipped`). `stillToDoOf` counts lines neither done nor left
out, so Mark done waits for them; the last tick doesn't mark the order done
itself. Orders made before, with a planned treatment (`operation`) or a
treatment round, finish as they did.

## Addresses and Back

Every screen has an address after the `#`, such as `#/demo/batches/<id>` or
`#/wineries/<id>/settings/team`, so links and reloads open the same screen
and the browser's Back button moves between screens. `src/app/places.ts`
turns addresses into screens and back; `src/lib/hashRoute.ts` reads and
changes the address. Screens move with `screens.show(screen)`, which adds a
Back step; tabs and other choices within a screen pass `{ replace: true }`,
so Back leaves the screen. `screens.back(fallback)` steps back within the
app, or shows `fallback` when the app was opened at that screen.

Dialogs are the browser's own modal dialogs (`Dialog`, and `ModalFrame` for
operation forms), so Escape, or Back on Android, closes the top one before
Back changes the screen. They sit above the page, so the toast is a popover
to stay above them.

## Text: one strings file

`src/strings/en.ts` holds the text, grouped by feature. Text with values is
a function, and sentences stay whole so another language can reorder them.
Records store codes (roles, statuses, units); their labels come from
strings. Another language would be a second file of the same shape.

In migrated folders and files, lint (`react/jsx-no-literals` in
`.oxlintrc.json`) rejects literal text and literal labels, titles, and
placeholders. Add a folder or file to that list when it moves over. Older
screens and some domain rules still hold English text until then.

## Density: kept as SG

A winery reads density in SG, °Oechsle, °Brix, or °KMW, chosen as the
Density analysis's unit. Readings, plans, plan templates, and their
tolerances are always kept as specific gravity, so changing the unit changes
only what's typed and shown. The Density analysis's default and allowed
range are in its unit. Starting sugar is kept in °Brix and shown in °Brix
for an SG winery, otherwise in its density unit.

`src/domain/density.ts` holds the conversions, and `useDensityScale()` gives
a screen the winery's unit. A form keeps the unit it opened with, and reads
back a field left as it was without converting it, since °Brix and °KMW
don't survive one decimal exactly. History entries are written in the unit
of the day and keep it.

## New versions and old tabs

A tab keeps the code it loaded until it's reloaded. `src/lib/appUpdate.ts`
checks for a newer deploy when someone comes back to the tab, and every ten
minutes while it's on screen. Coming back after a while, the tab reloads
itself if that would lose nothing: no dialog open, no form edited, no field
in use, no layout being edited (marked `data-editing`), and no shared-winery
change still saving. Otherwise a banner offers the reload.

A change that alters what saved values mean, as density units did, must also
stop older tabs from saving:

1. Raise `CLIENT_VERSION` in `src/storage/cloud/api.ts` in that change; every
   save sends it. The release is a new major version in the changelog.
2. Deploy, and check that the live app is the new one.
3. Wait until every member's latest save comes from the new version, or is more
   than a week old (`private.member_app_versions`; `supabase/README.md` has
   the query). Old tabs move over when people come back to them.
4. Then apply a migration raising the server's minimum to the same number:
   `update private.app_requirements set min_client_version = N;`. Raised
   before the new app is live, it would refuse everyone's saves; raised while
   someone is still saving from an old tab, it would refuse theirs.

From then on the server refuses saves from older tabs (`PT426`), stores
nothing of them, and the app asks for a reload. `scripts/check-backend.mjs`
checks that the app's version meets the minimum the migrations give.

From version 6.0.0 a refused tab keeps what wasn't saved in that browser
(`<storage prefix>.kept-changes`, `src/storage/cloud/keptChanges.ts`), with
the app version that made it. Once a newer version opens the winery, it lists
those changes and offers to save them on the latest records: values the
person changed win, and everything else stays as it is, including fields
their version didn't know. Changes to records deleted since are left out and
counted. Before raising the minimum, check that changes from the older
version still make sense merged that way.

Such a change never reinterprets records already saved. If they need
converting, a migration converts them, rehearsed first in a transaction that
rolls back.

## Styling: tokens and shared components

- `src/ui/tokens.css` is the only place with raw colours, font sizes, and
  spacing. Palette tokens (`--ink-700`) feed semantic ones
  (`--color-text`), which components use. `[data-surface='dark']`
  redefines the semantic tokens, so the same component suits dark surfaces.
- Each shared component in `src/ui` (Button, Field, Input, Select, Panel,
  List, EditableList, InlineForm, FormGrid, Note, LinkList, Avatar, Dialog,
  DataTable, ScreenCard, ChoiceList, StepMark) owns its look in a CSS module beside it. Module class names
  read as `File_class`, such as `Button_primary`, so the browser
  inspector shows where a style comes from.
- A screen's CSS module only arranges components (grid, gaps, padding).
- A button that can't be used yet takes `unavailable`, the reason, instead
  of `disabled`. It's greyed out, and hovering, clicking, tapping, or
  focusing it shows why, so phones get the reason too.
- Lists of records use `DataTable`: header sorting, a filter under each
  column, a Columns menu kept on the device, row selection, and Excel export
  of the selected or shown rows. Its `tools` add buttons that act on the same
  rows, such as printing work orders. Work orders are a table on a computer
  and cards on a phone (`useMediaQuery(phoneLayout)`), where people mostly
  check and finish their own.
- Web links (`WebLink`: a name and an https address) are edited with
  `LinkEditor`, shown with `LinkList`, and checked by `cleanLinks`, for
  product documents and the links on tanks, batches, and work orders.
- Dialogs print as plain content. Their header, and anything marked
  `data-print="hide"`, is left off, and dark surfaces print light.
- `npm run lint` runs `scripts/check-styles.mjs`, which fails on raw
  colours or font sizes outside `tokens.css`, undefined variables, and two
  module files with the same name.

## Accessible names

Panels are named by their title, list rows' buttons by their item
(`Edit North Hall`), and every field has a label. Screen readers rely on
this, and so do browser checks, which select by what people see rather than
by class names.

Where a shape says it as precisely as a word, a button shows only its icon:
a pencil edits (a cog only ever opens Settings), and an open eye means in
use, a struck one not. It keeps its words for those who need them: give it
an `aria-label` and a `title`, which shows on hover.
