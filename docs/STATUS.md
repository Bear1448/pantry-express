# Status

Steps 03, 04, 05 and 06 are built locally. Step 06 is blocked on Jake writing
`src/lib/mergeList.ts` (see its handoff below). Next up is step 04 UI review, step 05
review, step 06 review, then migrations 02 through 06 in order.

| Step | What | Status |
| --- | --- | --- |
| 01 | Setup: app shell, PWA, Supabase, PIN sign-in, deploy | **Done** |
| 01b | Design pass: Market Fresh look, fonts, base components, `npm run shots` | **Done** |
| 01c | Pop pass: tab colors, backgrounds, friendlier copy | **Done** |
| 02 | Items and stores | Reviewed, pending migration |
| 03 | Recipe box, ingredient parsing, item matching and scaling | Built, pending migration |
| 04 | JSON-LD link import, paste fallback, review and new item categories | Pending UI review and migration |
| 05 | Weekly plan | Built, pending review and migration |
| 06 | Shopping list and item merging | Built, blocked on `mergeList.ts`, pending review and migration |
| 07 | Offline and pantry | To do |
| 07b | The hidden card | To do |
| 08 | Free helpers: suggestions and copy-paste AI | To do |
| 09 | Launch and two-week trial | To do |

## Applied migrations

- `20261215000000_households_members.sql`: households, members, RLS, `sign_in_roster()`.
  Applied, RLS test passed, and the family has been added with `scripts/members.mjs`.

## Step 06 handoff

- [ ] **Blocked on Jake:** `src/lib/mergeList.ts` is written (types, the `mergeList()` signature with
  a TODO, and its test cases in a `describe.skip` block per your note) but the merge itself just
  throws. Building the list calls it and will fail until it's implemented; everything else is
  wired up and ready around it.
- [x] Build list (This Week and List) scales each still-to-cook recipe night's ingredients to its
  headcount, hands them to `mergeList`, and replaces the week's `recipe` lines in one transaction
  (`rebuild_recipe_list`). Leftovers, eat out, skip and unplanned nights are skipped, and so is a
  night already marked cooked, per your note.
- [x] List screen: add-an-extra box that matches existing items as you type, a progress bar and
  count, store sections then aisle subheads (color from `categories.color`), a quantity pill,
  who-added-it and who-checked-it avatars, "Have it already" (hides the line from Shop mode
  without buying it), and Build list. Realtime reloads the whole list on any change rather than
  patching one row in -- simpler, and it can't drift from the database.
- [x] Shop mode: one store, unchecked and not-have-it lines only, big tap targets, a Wake Lock
  while it's open (falls back to nothing where the API doesn't exist), an "All in the cart!" card
  when done.
- [x] Staples get a line every week automatically (`ensure_staples`, called whenever List opens);
  removing one for the week is just deleting its line, same as removing an extra.
- [x] Claude Code review and local screenshot checks at both phone sizes (`npm run shots`),
  including a checked line and Shop mode.
- [ ] Codex review
- [ ] After 05, apply `supabase/migrations/20261217000000_shopping_list.sql`. Adds `list_items`
  with RLS (open to every household member, no cook/admin gate -- the list's for whoever's in the
  store), `ensure_staples()` and `rebuild_recipe_list()`, and turns on realtime for the table
  (`replica identity full`, added to `supabase_realtime`). No RLS test yet -- add one alongside the
  mergeList fix, since right now there's no way to build a real list to test against.
- Picked: everyone in the household can build the list, check lines off, mark "have it" and add or
  remove a line -- no cook/admin gate, since the list is for whoever's actually in the store
  (same reasoning as the plan's open blank-skeleton insert). Tapping to check a line, not swiping:
  simpler, and there's no swipe gesture anywhere else in the app yet. Shop mode lives inside the
  List screen (no separate route): one less thing to wire up, and leaving it is just a button.
- No live changes.

## Step 05 handoff

- [x] This Week fills a week's rows on open (one blank row per day, or the set meal's rotation
  pick), lets a cook or admin plan each day (recipe/leftovers/eat out/skip, cook, headcount,
  try-it night with a backup cook), and lets the night's own cook mark it cooked even if they're
  a helper. Marking tonight cooked offers to turn tomorrow into leftovers if the recipe makes
  them and tomorrow's still unplanned.
- [x] Settings → Set meals (cooks and admins) and Settings → Members (admins only, the
  `tries_cooking` switch).
- [x] Claude Code review and local screenshot checks at both phone sizes (`npm run shots`)
- [x] Claude Code review-fix round: see the changelog. No live changes.
- [ ] Codex review
- [ ] After 04, apply `supabase/migrations/20261216000000_weekly_plan.sql` and run
  `supabase/tests/weekly_plan_rls_test.sql`. Adds `members.tries_cooking`, `set_meals` and
  `plan_entries`. Creating a day's row is open to anyone in the household, but only a genuinely
  blank one (no cook, no try-it, not cooked) -- a cook or admin can insert anything. Changing a
  planned day is gated to cooks and admins, except a narrow exception that lets the night's own
  cook (including a try-it helper) set `cooked_at` on their own row. Neither migration nor test
  has been run anywhere yet (no local Postgres/PGlite in this environment) -- read it over once
  more before running it live.
- Picked: "My nights" is a toggle on the same screen, not a separate route. The day's edit form is
  an inline expanding card, not a modal, since there's no modal component yet and this is simpler
  for the family. Try-it rows reuse `bg-tint-ask` (lilac) since DESIGN.md names the tint but no
  token exists for it outside the Ask tab.
- No live changes.

## Step 04 handoff

- [x] Recipes → Import link uses the same handler in Vite dev and Vercel. The reader handles graphs,
  sections, entities, yields, images and ISO times. Paste text splits ingredients from directions.
- [x] The phone checks send the soup fixture through the Vite route, review, save and scaling.
  Membership, the remote page, photo and database are faked. Screenshots 21–24 cover both sizes.
- [x] Claude Code review and follow-up fixes
- [ ] UI review
- [ ] After 03, apply `supabase/migrations/20261215030000_recipe_import.sql` and run
  `supabase/tests/recipe_import_test.sql`. The new RPC saves source, image and total time in the same
  transaction as the recipe. Edits keep them. The test passed locally in PGlite.
- No live changes. The step 04 migration is required for manual saves as well as imports.

## Step 03 handoff

- [x] Claude Code review and local screenshot checks at both phone sizes
- [x] Codex review and local PGlite run of migrations 01 through 03 and the recipe RLS test
- [ ] Apply `supabase/migrations/20261215020000_recipes.sql` in the SQL editor (after step 02's migration)
- [ ] Run `supabase/tests/recipes_rls_test.sql` there. It rolls back its test data.
- `households.default_headcount` already existed (default 8, from step 01), so no change was needed there.
- Add, edit and import review parse new lines and keep raw text. Existing lines keep their
  stored amounts and matches. Names, aliases and plurals use `findItem`. Cooks and admins choose
  a category once per new item or keep it unmatched. Helpers can match existing items and save
  unmatched lines. Only matched quantities scale.
- Picked: recipes and their ingredient lines can be added and edited by anyone in the household (no
  cook/admin gate, since the plan has everyone contributing recipe ideas); only ratings are gated to
  the member they belong to.
- The recipe form now calls `save_recipe_with_items()`, which wraps `save_recipe()` (recipe fields plus ingredient lines, in a
  single transaction). The RPC derives the household from the session. A trigger sets the author
  on insert and preserves it on edit. Members credited on recipes must stay in the members table.

## Step 02 handoff

- [ ] Apply `supabase/migrations/20261215010000_items_and_stores.sql` in the SQL editor
- [ ] Run `supabase/tests/items_rls_test.sql` there. It rolls back its test data.
- [ ] Run `node --env-file=.env.local scripts/seed-items.mjs` for the single household.
  Reruns skip existing names, including case differences, and keep edits.

Phone screenshots use a fake API. The live project is unchanged.

## Setup checklist

- [x] Run `20261215000000_households_members.sql` and `supabase/tests/rls_test.sql` (`docs/RUNBOOK.md`)
- [x] Fill in `.env.local` and add the family with `scripts/members.mjs`
- [x] Turn off public sign-ups in Supabase Auth settings (done December 14)
- [ ] First deploy to Vercel (`docs/DEPLOY.md`)
- [ ] Turn on GitHub secret scanning for the repo

## Notes

- Live site: not deployed yet.
