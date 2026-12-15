# Status

Step 03 review fixes passed local checks. **Next up is applying steps 02 and 03 in order.**

| Step | What | Status |
| --- | --- | --- |
| 01 | Setup: app shell, PWA, Supabase, PIN sign-in, deploy | **Done** |
| 01b | Design pass: Market Fresh look, fonts, base components, `npm run shots` | **Done** |
| 01c | Pop pass: tab colors, backgrounds, friendlier copy | **Done** |
| 02 | Items and stores | Reviewed, pending migration |
| 03 | Recipe box (Jake: ingredient line parser) | Reviewed, pending migration and parser |
| 04 | Import from a link (Jake: JSON-LD reader) | To do |
| 05 | Weekly plan | To do |
| 06 | Shopping list (Jake: list merge) | To do |
| 07 | Offline and pantry | To do |
| 07b | The hidden card | To do |
| 08 | Free helpers: suggestions and copy-paste AI | To do |
| 09 | Launch and two-week trial | To do |

## Applied migrations

- `20261215000000_households_members.sql`: households, members, RLS, `sign_in_roster()`.
  Applied, RLS test passed, and the family has been added with `scripts/members.mjs`.

## Step 03 handoff

- [x] Claude Code review and local screenshot checks at both phone sizes
- [x] Codex review and local PGlite run of migrations 01 through 03 and the recipe RLS test
- [ ] Apply `supabase/migrations/20261215020000_recipes.sql` in the SQL editor (after step 02's migration)
- [ ] Run `supabase/tests/recipes_rls_test.sql` there. It rolls back its test data.
- `households.default_headcount` already existed (default 8, from step 01), so no change was needed there.
- Waiting on Jake: `src/lib/ingredientLine.ts` is a stub (throws); its test file's cases are in a
  `describe.skip` block. Until it lands, the Add/edit form saves pasted ingredient lines as `raw_text`
  only (qty and unit null) and lets you match an existing item by hand per line; matching a brand-new
  item isn't built yet (it needs the parser's "ask for a category" step).
- Picked: recipes and their ingredient lines can be added and edited by anyone in the household (no
  cook/admin gate, since the plan has everyone contributing recipe ideas); only ratings are gated to
  the member they belong to.
- The recipe form saves through one `save_recipe()` RPC (recipe fields plus ingredient lines, in a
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
- Hand-written pieces outstanding: `src/lib/ingredientLine.ts` (step 03's ingredient line parser),
  stubbed and waiting on Jake.
