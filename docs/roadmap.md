# Roadmap

Features that aren't built yet, most important first. Tick an item off in
the commit that ships it, and add anything new that's found missing.

1. [x] Finishing a work order carries out its operation (rack, split, blend,
       treatment, analysis), and orders hold the planned details.
2. [x] A direct rack, split, blend, or treatment can be planned as a work
       order instead.
3. [x] Print work orders, one or many, with treatment procedures.
4. [x] Tank history: the batches a tank has held, and when.
5. [x] Table filters, sorting, column choice, bulk selection, and Excel
       export.
6. [x] Batch-number prefix and automatic numbering settings.
7. [x] Quality-grade administration.
8. [x] Stock adjustments, disposal, and closing lots.
9. [x] Reading corrections, deleting definitions, and allowed ranges.
10. [x] Editing treatment products and analysis definitions.
11. [x] Product type, packing, documents, procedures, and price.
12. [x] Picking destination tanks on the cellar map.
13. [x] Starting a blend from the receiving batch.
14. [x] Layout tools: resize, copy, multi-select, align, layers, drawn
        sections, and zoom.
15. [x] Tank prefix, and batch number or designation on tank cards.
16. [x] Chart hour windows, several lab series at once, and time of day.
17. [ ] Email or push alerts.
18. [x] A winery-wide audit screen.
19. [x] A web address for each screen, so links work and Back stays in the
        app on phones.
20. [ ] Languages, regional formats, and units. Dates can read day first
        with a 24-hour clock, and density in SG, °Oechsle, °Brix, or °KMW;
        decimal commas and other languages remain.
21. [ ] Reopening a finished batch, and correcting where its wine went.
        Finishing records its packaging and loss today (item 42).
22. [ ] Batch history that a cellar worker's save can't rewrite (enforced by
        the server).
23. [x] Barrel group members, sanitation history, and attachments. Barrels
        are tanks of their own, grouped by the section they stand in;
        attachments are web links.
24. [ ] Install checks on a real iPhone and Android phone.
25. [ ] Archiving cellars, per-user batch layouts, and saved views.
26. [ ] Catch a missed live update sooner. In one test run an owner didn't
        see a new member until the next one-minute refresh.
27. [ ] Upload product documents to a shared winery. Products link to
        documents on the web today; uploads would need file storage, with
        its own backups and clean-up.
28. [x] Work orders as a selectable table, so the chosen orders can be
        printed or exported, and one work order per selected tank from the
        tank list.
29. [x] Each cellar's shape on the map: width and length within set limits,
        a quarter turn, and which side is north, with feet or meters as a
        winery setting.
30. [ ] Password reset by email. It needs an email sender (SMTP) set up in
        Supabase first.
31. [x] Work orders for several batches at once, one order per batch, as
        VinPilot does. An analysis or treatment is one round instead (54).
32. [x] Recording the time worked on a work order, beside its estimate.
33. [x] Work-order templates, for jobs that repeat.
34. [x] Estimated sugar (g/L) in the chart's tooltip, worked out from
        density.
35. [x] Dose units chosen for each addition (g/hL, g/L, mg/L, mL/hL, mL/L),
        and products dosed by an ingredient at a strength, such as SO2 in a
        15% solution.
36. [x] Batches not in a tank: start one before it has a tank, then put it
        in an empty tank, add it to a full tank's batch, or make a new batch
        of both.
37. [ ] Harvest intake by weight: fruit received in kg before a batch has a
        volume.
38. [ ] Planning **Put in a tank** as a work order. Blend can be planned
        today; a planned new batch of both would need its own way to finish.
39. [x] Tank types chosen from pictures, with eggs and open-top fermenters,
        and small-lot tanks drawn as stackable boxes, each drawn as such on
        the map.
40. [x] Barrel care: sulfur burned in empty barrels and holding water kept
        in them, with when each was last done on the map and in Tanks, a
        notice when the next is due, and a rinse confirmed before a stored
        barrel is filled again.
41. [x] Snapping in the layout editor: tanks line up with other tanks, and
        sections with other sections and the walls, with guide lines. It
        can be turned off, and Alt (Option) places freely.
42. [x] Finishing a batch records where its wine went (bottles, kegs,
        bag-in-box, bulk, or other) and its bottling lot, the rest as lost;
        finished batches show their last tank, packaging, and lot, and
        search finds them by lot or tank.
43. [x] Open tabs and installed apps move to a new version by themselves
        when nothing would be lost, and the server refuses saves from app
        versions that would save values wrongly.
44. [x] Removing what was set up by mistake: delete a tank no wine has been
        in, archive any empty tank (listed under Tanks, restorable), **Edit
        tank** from the map, and delete cellars and setup items nothing uses.
45. [x] Reading sets (#8): measurements recorded together, such as a lab
        panel, filled in at once. Provided sets can be changed, copied,
        deleted, and restored, and a winery adds its own.
46. [x] Batch forms (#9): a winery chooses what New batch asks for, adds its
        own fields (text, number, choice, date, yes or no) with lists of
        options, and renames the app's. The batch page and Edit details show
        the values; cellar workers add options when an owner allows.
47. [x] Readings (#8): the reading dialog adds any other measurement on the
        spot, and reading sets hold the winery's own fields, such as where
        the sample was taken, kept on the reading's timeline entry.
48. [x] Filters by column kind (#13): tick among the values a column has,
        give a from and a to for numbers and dates (such as density in the
        winery's unit), or search. The batch list shows grade, density, and
        the winery's own fields; on Tanks they can be chosen.
49. [x] Racking or blending into several tanks (#10, #17): the batch number
        becomes the name of the whole wine, and each tank holds a numbered
        part of it (2026-PN-006-1, -2…), measured and treated on its own.
        Blending all the parts back into one tank makes it one batch again.
        A rack or blend can record a filtration with the winery's own
        fields (#16).
50. [x] Racking, Splitting, and Blending work orders plan their move in
        **New work order** itself, and need one, so finishing the order
        moves the wine.
51. [x] Safer winery deletion (#19): the owner sees what goes with it, can
        download a backup, types its name and their password, and waits 10
        seconds. The server checks the name, logs each deletion, and keeps a
        copy for 14 days, restored by hand.
52. [x] Lots received without a supplier number (#22), which go by the day
        they came wherever a lot is named.
53. [x] Setup lists in an owner's order (#24): products, varieties, wine
        types, grades, work-order templates, and the winery's own lists'
        options are dragged into place, and every menu offers them so.
54. [x] Rounds (#15): an analysis or treatment for several wines is one
        order, filled in as a table with a row for each wine. Readings are
        kept as typed and booked together; a treatment gives each ticked
        wine the dose for its volume from one lot. A round prints as its
        table, and its wines compare on one chart, by date or fermentation
        day, as batches ticked in the batch list do. A reading set's own
        fields are asked for each wine and booked with its readings.
55. [x] Work-order fields (#15): a template asks for the winery's own
        fields and checklist steps, each required or not, and can name a
        reading set to measure. Orders fill them in, are done once the
        required ones are, print them with boxes and lines, and show them as
        columns in the Work orders list. New wineries start with some on Pump
        over and Clean and sanitize tank. The app's own work-order fields can
        be renamed, as batch fields can.
56. [x] Filtration work orders (#16): a work type of its own, with a
        provided template, whose plan is a rack with Filtered ticked. It
        prints with lines for the filtration details, and finalizing records
        them on the wine.
57. [x] Steps under work orders (#15): added as an order is made or in
        its window, each in a window of its own over the order's, or brought
        by its template (Rack and filter brings a Filtration step), listed
        under their order with how many are done, printed with it, and
        cancelled with it. A Filtration step rides on its order's rack,
        split, or blend; splits record a loss and a filtration. Finishing
        an order asks whether its open steps are done too.
58. [x] Work orders from the map (#15): a box dragged with a mouse or pen,
        or Ctrl- or ⌘-clicks, choose tanks, and only then a bar offers New
        work orders for them. A click or tap on a section asks whether to
        make work orders for its tanks.
59. [x] Orders over several tanks (#15): a General or Cleaning template
        can make one order with a row per tank and its fields as columns.
        A tank can be left out; the order is done once each tank ticked is
        filled in, and a cleaning records each empty tank as cleaned.
60. [x] Template editor (#15): a work-order template is edited under its
        list, where new ones are made, beside a preview of the window an
        order from it opens in, drawn by that window itself.
