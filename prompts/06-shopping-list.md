# Step 06: Shopping list

Read `AGENTS.md`, `docs/PLAN.md` (Hard problems) and `docs/STATUS.md`. Branch: `step-06-list`.

Goal: one live list per week, built from the plan, grouped by store and aisle, checked off together.

## Database

New migration with RLS. Add `list_items` to the Supabase realtime publication.

- `list_items`: week_start, item_id (nullable for free-text extras), text (what shows), qty, unit, store_id
  (nullable: use the item's usual store), source (`recipe` / `staple` / `extra` / `low`), from_recipe_ids `uuid[]`,
  have_it boolean, added_by, checked_by, checked_at.

## Hand-written piece: `src/lib/mergeList.ts` (Jake)

Don't implement it. Write the types, the signature, the stub and skipped tests for:

- same item, same unit: add them (2 onion + 1 onion = 3 onion)
- same item, units that don't convert (1 onion + 2 cup onion): one line showing both
- unmatched lines (no item_id) stay separate, untouched
- quantities already scaled per night before merging
- counted things round up at the end (2.5 eggs → 3)
- the result remembers which recipes each line came from

## Behavior

- **Build list** (button on This Week and List): take the week's recipe nights, scale each recipe's ingredients
  to that night's headcount (`scale.ts`), merge (`mergeList`), and write `recipe` lines. Rebuilding replaces
  only `recipe` lines; extras, staples and anything checked stay put.
- Staples: every item with `is_staple` gets a `staple` line each week unless someone removes it.
- Have it: marks a line as covered without buying it (hidden in shop mode).
- Grouping: by store (line's store, else the item's usual store, else "Anywhere"), then by that store's aisle
  order, then name.
- Realtime: subscribe to this week's `list_items`; show the checker's avatar on checked lines.

## Screens

- **List:** store sections, aisle subheads, add-an-extra box at the top (matches items as you type), swipe or
  tap to check, who-added-it shown small.
- **Shop mode:** one store at a time, big text, unchecked lines only, the screen stays awake while it's open
  (Wake Lock API where supported).

## Done when

Build and tests pass; two browser windows signed in as different made-up members see each other's check-offs
live; rebuilding after a plan change keeps extras and checks; STATUS and CHANGELOG updated; commits suggested;
the step says it waits on Jake's merge.
