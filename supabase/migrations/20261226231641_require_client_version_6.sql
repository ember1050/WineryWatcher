-- From now, saves from apps before version 6 are refused. Work-order templates and orders carry
-- fields and checklist steps (#15), Filtration orders plan a filtered rack, and orders have steps
-- under them. Older code dropped a template's fields, reading set, steps, and "for several tanks"
-- when it saved the template, marked orders done without their fields, made Filtration orders with
-- no plan, let a Filtration step be marked done apart from its move, and showed an order over
-- several tanks as a treatment table it couldn't book. The app that sends version 6 is live; older
-- tabs must reload to save.
update private.app_requirements set min_client_version = 6;
