# Step 07: Offline and pantry

Read `AGENTS.md`, `docs/PLAN.md` and `docs/STATUS.md`. Branch: `step-07-pantry`.

Goal: the list works in a store with no signal, and a rough pantry (Have / Low / Out) keeps itself mostly up to date.

## Offline list

- Keep the last loaded week's list and its items in IndexedDB (a tiny wrapper; `idb-keyval` is fine).
- When offline, List and Shop mode read from it and check-offs go into a queue in IndexedDB.
- When back online, replay the queue in order, then reload. If a line was changed by someone else in the
  meantime, the latest check wins.
- A small banner: "Offline. 3 check-offs will sync when you're back."
- Tests for the queue (add, replay, replay after a failure).

## Pantry

New migration with RLS.

- `pantry`: item_id (unique per household), status (`have` / `low` / `out`), updated_by, updated_at.
- A trigger: when a `list_items` line with an item is checked, upsert that item's pantry row to `have`.
  The trigger is what keeps queued offline check-offs right too.

## Screens

- **Pantry:** staples first, then everything that has a pantry row, as chips grouped by category. Tap to cycle
  Have → Low → Out. A button "Add Low and Out to the list" writes `low` lines for this week (no duplicates).
- **Weekly check:** when someone builds next week's list, first show staples marked Have with
  "Still have these?" so stale ones get fixed in 30 seconds.

## Done when

Build and tests pass; in Chrome devtools offline mode, checking off 3 lines and going back online syncs them;
checking off a line flips its pantry chip to Have; STATUS and CHANGELOG updated; commits suggested.
