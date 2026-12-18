# WineryWatcher beta: tester guide

Thanks for testing WineryWatcher. It runs in the browser at
<https://app.winerywatcher.workers.dev> on computers, phones, and tablets, so
there's nothing to download.

## Before you start

- Use a current version of Chrome, Edge, Safari, or Firefox.
- This is a beta. Don't enter confidential information. Shared winery records
  are stored with Supabase in the United States (AWS Oregon).
- Everyone in a winery can see each member's name and email address.
- To keep your own copy of a winery, open **Settings** from the account menu
  (your initials, top right), then **Winery**, and choose **Download JSON
  backup**.

## Join your winery

1. Open the invite link you were sent. A link works once and expires after
   14 days.
2. Create an account with your name, email, and a password of at least
   8 characters. If you already have one, choose **Sign in**.
3. Check the name your team will see, then select **Join winery**.

## Start your own winery

1. Open the app and choose **Use with your team**. (**Try the demo** opens a
   sample winery instead; its changes stay in that browser.)
2. Create an account, name your winery, and choose what it starts with:
   - **Starter settings**: one cellar and standard varieties, grades,
     measurements, products, and fermentation plans, but no tanks or wine.
   - **A backup file**, such as one downloaded from the demo.
   - **Sample records** to practise with.
3. Follow the setup checklist: add your tanks, look over the settings, invite
   your team, start your first batch, plan work, and record your treatment
   stock. The arrow at its top right shrinks it to its heading, which names
   the next step, and opens it again. The **×** removes it; **Settings →
   Preferences** can bring it back.

Switch between the demo and your wineries from the account menu (your
initials, top right). The browser's Back button also steps back between the
welcome screen, the demo, and your winery.

## What each role can do

- **Owner**: everything, including settings, tanks, the cellar map,
  inviting or removing members, and deleting the winery. Owners also see
  every change anyone made under **Settings → Activity**.
- **Cellar worker**: start and finish batches, record readings, rack, split,
  blend, adjust volumes, apply treatments and fermentation plans, receive
  stock, clean tanks, and create, update, or complete work orders. Not
  settings, tank setup, or the map, though owners can let them add new
  treatment products, varieties, or analyses under **Settings → Team**.
- **Viewer**: see everything and print reports, but change nothing.

Everyone can change their own name and password under **Settings → Account**.
Members who aren't owners see the cellar setup and the winery preferences as
plain lists, with the owners' names to ask for changes.

## Things to try

- As an owner, add a numbered run of tanks, such as T01 to T12, with
  **Add several** on the cellar map.
- Invite someone from **Settings → Team**. After **Create link**,
  send the ready-made message with **Share…** (where your browser offers it)
  or **Copy message**.
- In a rack, split, blend, volume change, or treatment, choose **Plan as work
  order** to hand the job to the team. Whoever does it chooses **Finalize…**
  on the order to record it.
- For a sulfur solution or another product dosed by what's in it, tick
  **Dosed by an ingredient in it** on the product and enter the ingredient
  and its strength. Treatments then take the dose of the ingredient and work
  out how much product to add. The unit beside any dose can be switched.
- Start a batch before it has a tank with **+** on Batches, then **Start
  without a tank**. It waits under **Not in a tank** on Batches and the
  cellar map until **Put in a tank** moves it into an empty tank or combines
  it with a full one.
- When racking, splitting, or blending, pick the tanks with **Choose on
  map**. When splitting, **Choose several on map** fills many at once, such
  as a whole section of barrels with **All of B1**.
- Print one work order with **Print**, or every order the filter shows with
  **Print list**, including each treatment product's procedure. On a
  computer, tick some orders to print or export just those.
- In **Tanks**, tick some tanks and choose **New work orders for … tanks**
  to give each its own order, of any type. In **Batches**, ticked batches
  get one analysis order each with **New work orders for … batches**.
- As an owner, keep templates for jobs that repeat under **Settings →
  Cellar setup → Work orders**, then choose one under **Template** in a new
  work order.
- In the tank, batch, lot, and work order lists, sort and filter columns,
  choose **Columns**, select rows, and **Export to Excel**. On a phone, work
  orders stay as cards.
- As an owner, choose **Edit layout** on the cellar map to move, resize,
  copy, and line up tanks or draw sections such as rows, then **Save
  layout**. A tank belongs to the section it stands in, so **Add tank** and
  **Add several** ask which section to put new tanks in. For barrels, draw a
  section for the group (such as B1), then **Add several** with the type
  **Barrel**. Each type's card shows how it's drawn on the map: try an
  **Egg** or an **Open-top fermenter**, as in the sample's C04 and A03.
- On the map, switch **Cellar** to **Barrel room**: rack R1's rims show
  which barrels are sulfured (yellow) or in holding water (blue) and which
  are due (amber), as the key under the map says, and the bell says so too.
  Choose R1 4 to see how overdue its sulfur is, with **Burn sulfur** picked
  out.
- Choose an empty barrel to **Burn sulfur** or **Fill with holding water**,
  or select several barrels in **Tanks** to do a whole rack at once. Set
  **When** to a few weeks ago: the barrel's rim turns amber and the bell
  says its care is due. Then start a batch in it, and check that it asks you
  to confirm the barrel was drained and rinsed.
- In **Edit layout**, drag a tank close to another tank's column or row: it
  snaps into line, and a guide shows where. Do the same with a section's
  edge. Hold Alt (Option on a Mac) to place it freely, or turn off **Snap**.
- Still in **Edit layout**, hold Alt and drop one barrel on another: both
  get a dashed red outline and a note names them. Save, then click where
  they overlap: the app asks which barrel you meant.
- In **Edit layout**, enter the cellar's width and length under **Room** to
  draw it to scale, then drag the room's far corner to resize it, and try
  **Rotate 90°** and **North side**. Choose feet or meters under
  **Settings → Preferences**.
- Give a room a big size, say 50 × 50 m: the map still opens showing all of
  it at 100%, with tanks as tiles until you zoom in. The corners button by
  the zoom fills the screen with the map; Esc or the button leaves.
- Outside the US? Owners can set dates to read day first with a 24-hour
  clock under **Settings → Preferences → Dates and times**.
- Record a density reading on a fermenting tank and watch the chart and the
  fermentation plan update. Hover over a density on the chart to see the
  estimated sugar left; it needs the batch's starting sugar, which is
  optional when you start a batch.
- Read density in °Oechsle, °Brix, or °KMW instead of SG: **Settings →
  Analyses**, edit Density, and choose its unit. Readings, plans, and
  starting sugar then read in that unit; activity already recorded keeps
  the unit it was written in.
- On a batch without a plan, choose **Target** under the chart and set a
  target temperature; the chart's target line steps to it from now on.
- Rack, treat, or split a batch, then use the underlined tank, lot, or batch
  in its activity timeline to open it.
- Assign a work order to a teammate. They get a notification, and
  **Assigned to me** under **Work orders** shows their list.
- Open a work order, enter **Minutes worked**, and choose **Mark done**; the
  time stays with the order, its printout, and the Excel export.
- Open a work order and mark it **Cannot proceed** with a reason. The team
  sees why, and it can be returned to open, cancelled, or marked done later.
- Add **Links** to documents on the web: a tank's in its details (owners),
  a batch's under **Details**, and a work order's in the order. They show on
  the tank's **History**, the batch page, and the order and its printout.
- Finish a batch: say where its wine went (try bottles and a few kegs), add
  a bottling lot, and check what's counted as lost. Then find it under
  **Batches → Finished**, with its last tank, packaging, and lot, or search
  for its lot.
- Clean an empty tank from **Tanks**, or create a cleaning work order for
  several dirty tanks; finishing it marks each tank clean. The tank's
  **History** shows who cleaned it and when.
- Open the same winery on two devices, or alongside a teammate. Changes
  appear on the other screen within a few seconds.
- Install the app from the account menu (your initials, top right) when your
  browser offers it. On an iPhone or iPad, open the site in Safari, tap
  **Share**, then **Add to Home Screen**.
- When there's a new version, the app reloads itself the next time you come
  back to it, unless you're in the middle of something; then it shows **A new
  version of WineryWatcher is ready** with **Reload**. If it ever says your
  last change wasn't saved because WineryWatcher was updated, reload and
  enter that change again.
- Search for a tank, batch, work order, or lot with the magnifier, or press
  Ctrl+K (Cmd+K on a Mac).

## Good to know

- Each screen has its own web address. Send a teammate the address of a
  batch to take them straight to it, and use Back to return to the previous
  screen. On Android, Back closes an open form first; on a computer, so
  does Escape.
- The banner shows whether your changes are saved: **All changes saved**,
  **Saving…**, or **Offline · will retry**.
- Changes made while you're offline are saved when the connection returns, as
  long as the app stays open. The browser warns you before closing with
  unsaved changes.
- If two people change the same record at once, only the first change is kept.
  The other person sees a message and the latest records, and can make their
  change again.
- Change your password, or the name on your records, under **Settings →
  Account**. Forgot your password? Email resets aren't switched on during the
  beta, so contact whoever runs your beta.
- Each account can create up to 5 wineries during the beta. Owners can delete
  a winery under **Settings → Data and backup**; this frees its place but removes
  every record for all members and can't be undone, so download a backup
  first.

## Send feedback

Open the account menu and select **Send feedback**. Your note includes the
screen you were on and your browser type. Unexpected errors are reported
automatically with the page, browser, and winery where they happened.
