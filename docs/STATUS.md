# Status

Step 01 is built. **Next: step 02, items and stores** — but first Jake needs to run the
migration and add the family (`docs/RUNBOOK.md`) and deploy (`docs/DEPLOY.md`).

| Step | What | Status |
| --- | --- | --- |
| 01 | Setup: app shell, PWA, Supabase, PIN sign-in, deploy | **Done** |
| 01b | Design pass: Market Fresh look, fonts, base components, `npm run shots` | Next, after the step 01 fixes |
| 02 | Items and stores | To do |
| 03 | Recipe box (Jake: ingredient line parser) | To do |
| 04 | Import from a link (Jake: JSON-LD reader) | To do |
| 05 | Weekly plan | To do |
| 06 | Shopping list (Jake: list merge) | To do |
| 07 | Offline and pantry | To do |
| 08 | Free helpers: suggestions and copy-paste AI | To do |
| 09 | Launch and two-week trial | To do |

## Applied migrations

None yet. `20261215000000_households_members.sql` is written (households, members, RLS,
`sign_in_roster()`) and waiting for Jake to run it — see `docs/RUNBOOK.md`. Move it here once
it's actually been run against the live database.

## Before step 02

- [ ] Run `20261215000000_households_members.sql` and `supabase/tests/rls_test.sql` (`docs/RUNBOOK.md`)
- [ ] Fill in `.env.local` and add the family with `scripts/members.mjs`
- [x] Turn off public sign-ups in Supabase Auth settings (done December 14)
- [ ] First deploy to Vercel (`docs/DEPLOY.md`)
- [ ] Turn on GitHub secret scanning for the repo

## Notes

- Live site: not deployed yet.
- Hand-written pieces still outstanding: none yet (the first one, `src/lib/ingredientLine.ts`,
  is step 03).
