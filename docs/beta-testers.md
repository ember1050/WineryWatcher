# WineryWatcher beta: tester guide

Thanks for testing WineryWatcher. It runs in the browser at
<https://app.winerywatcher.workers.dev> on computers, phones, and tablets.

## Before you start

- Use a current Chrome, Edge, Safari, or Firefox.
- It's a beta: don't enter confidential information. Shared records are
  stored with Supabase in the United States (AWS Oregon), and everyone in a
  winery sees each member's name and email.
- Keep your own copy any time: **Settings → Data and backup → Download JSON
  backup**.

## Join or start a winery

- **Join**: open the invite link (it works once and expires after 14 days),
  create an account or sign in, and choose **Join winery**.
- **Start your own**: choose **Use with your team**, create an account, name
  the winery, and start from starter settings, a backup file, or sample
  records. A checklist walks you through the first steps.
- **Try the demo** opens a sample winery whose changes stay in that browser.
  Switch between the demo and your wineries from the account menu (your
  initials, top right).

## Roles

- **Owner**: everything, including settings, tanks, the map, members, and
  deleting the winery. Sees every change under **Settings → Activity**.
- **Cellar worker**: batch work, readings, treatments, stock, cleaning, and
  work orders; not settings or tank setup. Owners can let workers add
  products, varieties, or measurements.
- **Viewer**: sees everything and changes nothing.

## Things to try

- Add a run of tanks (T01 to T12) with **Add several** on the cellar map,
  then arrange them with **Edit layout**. There, Undo and Redo (Ctrl or ⌘
  and Z) step through your changes, several chosen tanks can be copied,
  pasted, or deleted at once, and a section moves with the tanks in it.
- Click an empty tank on the map and choose **Edit tank** to fix, delete, or
  archive it. Archived tanks are listed under **Tanks**, where **Restore tank**
  brings one back.
- Start a batch, record readings, and watch the chart and fermentation plan.
  Density's unit is set under **Settings → Measurements**; reading sets, for
  several readings at once, under **Settings → Forms**. Add a comment, such
  as where the sample was taken, and it shows with the readings.
- Choose what **New batch** asks for under **Settings → Forms**: add your own
  fields, such as the grower, with lists of options, and rename the app's.
- Rack, split, or blend, choosing tanks on the map, or choose **Plan as work
  order** and record it later with **Finalize…**. A Racking, Splitting, or
  Blending order made in **New work order** plans its move there too.
- Rack or blend into several tanks: each tank gets a numbered part of the
  wine, such as 2026-PN-006-1, and the wine's page lists them. Tick
  **Filtered** to record a filtration, with the details your winery asks for
  under **Settings → Forms**: new wineries pick the grade and the sheets from
  lists they can add to. Or plan one as a **Filtration** work order.
- Apply a treatment from a stock lot, then trace the lot under
  **Treatments**. A lot can be received without its supplier number; it goes
  by the day it came.
- In **Settings**, drag products, varieties, grades, and your own lists'
  options into the order you want; every menu offers them in that order.
- As an owner, copy products, measurements, plans, templates, forms, and
  lists from another winery you're in under **Settings → Data and backup**, or
  start a new winery from one's setup. Names already there are skipped.
- For empty barrels, **Burn sulfur** or **Fill with holding water**; their
  rims on the map show what's due.
- Click a tank marked **Needs cleaning**: **Mark cleaned**, **Order
  cleaning**, or **Start a batch anyway**. The Tanks list has both under the
  tank's status. On the map, a barrel in storage offers **Mark drained and
  rinsed** and **Order rinsing**.
- Wines still fermenting are due a fermentation check once their last density
  reading is a day old. The home page lists them with **Make the order**, the
  map flags their tanks, and the Tanks list has a column for it. Change the
  interval, and the density counted as dry, under **Settings → Preferences**.
- Assign, print, and finish work orders. In **New work order**, **Work type**
  lists each kind of work with its templates under it, and **Target** picks
  tanks and wines from a list, or none for a general job. Tick tanks or
  batches first to give each its own order. An analysis is one order with a
  row of readings for each wine, typed in and saved with **Save readings**,
  with a comment for each. On a phone, it's a card for each tank, and Next
  goes from one reading to the next.
- A **Treatment** order lists its planned treatments: **Add a treatment**
  plans one in a wine's treatment window and gives it to each wine chosen, by
  its volume; ✏ changes one and ✕ removes it. In the order, tick a line as it
  goes in, which adds it at once; unticking takes it back. **Plan as work
  order** in a wine's treatment makes one too.
- Add work-order fields under **Settings → Forms**, where the app's own, such
  as **Assigned to**, can be renamed too. Choose which a template asks for
  under **Settings → Work orders**, where a checklist step can also be typed
  straight in. The order asks for them, can't be marked done until the
  required ones are, and prints them with boxes to tick.
- Under **Settings → Work orders**, the pencil opens a template under the
  list, beside a preview of the window an order made from it opens in, which
  follows each change before it's saved.
- A **Treatment** template can list products at their doses: an order from it
  plans them for each wine chosen. New wineries start with **Fermentation
  check** and **Add nutrients** templates.
- Tick **One order for several tanks, a row each** on a General or Cleaning
  template: ticking several tanks then makes one order with a row for each.
  Untick a tank to leave it out; a cleaning records each empty tank as cleaned.
- Choose **Add a step** in a new work order, with or without a template, or
  in one already made, such as cleaning the tank a rack empties, or a
  filtration during the rack. The step opens in its own window over the
  order, with the order's form: its own tanks or wines, person, and date, or
  the order's. Steps show under their order and print with it; **Rack and
  filter** brings its Filtration step itself. Marking the order done asks
  whether its open steps are done too.
- On the map, drag a box over tanks, or Ctrl- or ⌘-click them, then choose
  **New work orders** or **Compare on a chart**. Click or tap a section for
  the same, for all its tanks.
- Tick batches or tanks and choose **Compare on a chart** to see their
  readings together, by date or by fermentation day. A wine kept in several
  tanks compares as its parts, a line each.
- Finish a batch, saying where the wine went, then find it under **Batches →
  Finished**.
- Open the winery on two devices: changes appear on both within seconds.
- Install the app from the account menu, or on an iPhone with Safari's
  **Share → Add to Home Screen**.

## Good to know

- The banner shows whether your changes are saved. Changes made offline are
  saved when the connection returns, as long as the app stays open.
- If two people change the same record at once, the first change is kept and
  the other person is told.
- New versions load by themselves when you come back to the app. If a save is
  refused because of an update, reload: the app lists what wasn't saved, under
  **Changes not saved**, with **Save them**.
- Password resets by email aren't on during the beta; ask whoever runs it.
- Each account can create up to 5 wineries. Deleting one (**Settings → Data
  and backup**) removes every record for all members and can't be undone.

## Send feedback

Choose **Send feedback** in the account menu. It includes the screen you were
on and your browser; unexpected errors are reported automatically.
