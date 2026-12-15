# Status

Step 02 review fixes are built locally. **Next up is database setup, then step 03.**

| Step | What | Status |
| --- | --- | --- |
| 01 | Setup: app shell, PWA, Supabase, PIN sign-in, deploy | **Done** |
| 01b | Design pass: Market Fresh look, fonts, base components, `npm run shots` | **Done** |
| 01c | Pop pass: tab colors, backgrounds, friendlier copy | **Done** |
| 02 | Items and stores | Reviewed, pending migration |
| 03 | Recipe box (Jake: ingredient line parser) | To do |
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

## Step 02 handoff

- [x] Claude Code review and local screenshot checks at both phone sizes
- [ ] Apply `supabase/migrations/20261215010000_items_and_stores.sql` in the SQL editor
- [ ] Run `supabase/tests/items_rls_test.sql` there. It rolls back its test data.
- [ ] Run `node --env-file=.env.local scripts/seed-items.mjs` for the single household.
  Reruns skip existing names, including case differences, and keep edits.

Local checks used PGlite with simulated auth roles and a fake API. The live project is unchanged.

## Setup checklist

- [x] Run `20261215000000_households_members.sql` and `supabase/tests/rls_test.sql` (`docs/RUNBOOK.md`)
- [x] Fill in `.env.local` and add the family with `scripts/members.mjs`
- [x] Turn off public sign-ups in Supabase Auth settings (done December 14)
- [ ] First deploy to Vercel (`docs/DEPLOY.md`)
- [ ] Turn on GitHub secret scanning for the repo

## Notes

- Live site: not deployed yet.
- Hand-written pieces still outstanding: none yet (the first one, `src/lib/ingredientLine.ts`,
  is step 03).
