# Runbook

Day-to-day operations on the live Supabase project. Nothing here runs itself — Claude Code and
Codex write migrations and scripts but don't run them against the live database.

## Create the Supabase project

1. [supabase.com](https://supabase.com) → New project, free plan.
2. Turn off "Grant API access to new tables automatically" if asked (every migration in this repo
   writes its own `grant` statements instead).
3. Project Settings → API Keys: copy the Project URL, the `anon`/publishable key, and the
   service role/secret key.
4. Project Settings → Data API: confirm the URL matches what you copied above.

## Fill in `.env.local`

```powershell
copy .env.example .env.local
```

Fill in:

- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — from step 3 above.
- `VITE_LOGIN_EMAIL` — a Gmail (or similar) address that accepts plus-addressing. Every member's
  login is `you+slug@gmail.com` on this one inbox; it never sends real mail since members.mjs
  creates each auth user already confirmed.
- `VITE_PIN_SUFFIX` — pick any words and keep them. Changing this later breaks every PIN, since
  it's part of how a PIN gets stretched into a password.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — same project, the secret key. Scripts only; never
  used by the app.

Never commit `.env.local` (it's gitignored already — double check with `git status` anyway).

## Run a migration

Migrations are plain SQL in `supabase/migrations/`, in filename order. For a new one:

1. Open the Supabase dashboard → SQL Editor.
2. Paste the whole migration file and run it.
3. Run the matching RLS test below. Each test rolls back its fixtures.
4. Update the "Applied migrations" table in `docs/STATUS.md`.

### `20261215000000_households_members.sql`

Creates `households` and `members`, the `my_household_id()` / `is_admin()` / `sign_in_roster()`
functions, RLS policies, and grants. Run it once, then run `supabase/tests/rls_test.sql`.
Look for `NOTICE: RLS isolation test passed.` and no errors.

### `20261215010000_items_and_stores.sql`

After the households migration, paste all of `supabase/migrations/20261215010000_items_and_stores.sql`
into the Supabase SQL Editor and run it once. It creates the grocery tables and sets up 14 categories,
three stores and their aisle orders for each existing and future household.

Run all of `supabase/tests/items_rls_test.sql` in the SQL Editor. Check that it finishes without errors.
Once the test passes and exactly one household exists, seed its groceries from the repo root.

```powershell
node --env-file=.env.local scripts/seed-items.mjs
```

The script skips existing names regardless of case and keeps edits to those items.

### `20261215020000_recipes.sql`

After the items and stores migration, paste all of `supabase/migrations/20261215020000_recipes.sql`
into the Supabase SQL Editor and run it once. It creates `recipes`, `recipe_ingredients` and
`ratings`, with RLS: anyone in the household can write a recipe or its ingredient lines (no
cook/admin gate, unlike groceries), but a rating can only be written by the member it belongs to.

Run all of `supabase/tests/recipes_rls_test.sql` in the SQL Editor. Check that it finishes without errors.

### `20261216000000_weekly_plan.sql`

After the recipes migration, paste all of `supabase/migrations/20261216000000_weekly_plan.sql`
into the Supabase SQL Editor and run it once. It adds `members.tries_cooking`, and creates
`set_meals` and `plan_entries` with RLS: any household member can insert a plan entry (always a
blank or rotation-picked row, never a free choice), but changing a planned day is gated to cooks
and admins — except the night's own cook, who can set `cooked_at` on their own row even as a
helper.

Run all of `supabase/tests/weekly_plan_rls_test.sql` in the SQL Editor. Check that it finishes without errors.

### `20261217000000_shopping_list.sql`

After the weekly plan migration, paste all of `supabase/migrations/20261217000000_shopping_list.sql`
into the Supabase SQL Editor and run it once. It creates `list_items` with RLS open to the whole
household (no cook/admin gate — the list is for whoever's in the store), `ensure_staples()` and
`rebuild_recipe_list()`, and turns on realtime for the table.

Run all of `supabase/tests/shopping_list_rls_test.sql` in the SQL Editor. Check that it finishes without errors.

### `20261218000000_offline_and_pantry.sql`

After the shopping list migration, paste all of `supabase/migrations/20261218000000_offline_and_pantry.sql`
into the Supabase SQL Editor and run it once. It creates `pantry` with RLS open to the whole
household (same reasoning as the list), `set_pantry_status()`, a trigger that flips an item's
pantry row to Have whenever a list line with that item is checked off, and `add_low_to_list()`. It
also extends the step 06 unique index so a low-stock list line dedupes the same way a staple line
does.

Run all of `supabase/tests/pantry_rls_test.sql` in the SQL Editor. Check that it finishes without errors.

### `20261219000000_hidden_card.sql`

After the offline-and-pantry migration, paste all of `supabase/migrations/20261219000000_hidden_card.sql`
into the Supabase SQL Editor and run it once. It creates `hidden_card` and a small rate-limit
counter table, both with RLS on and no grants to `authenticated` or `anon` at all -- the only way
near either one is through `peek()`, `my_card()`, `household_cards()` and `mark_card_used()`, every
one of which is `security definer` and never returns the spot.

Run all of `supabase/tests/hidden_card_test.sql` in the SQL Editor. Check that it finishes without
errors. Every id in that test is made up -- it's the one place in the repo where that actually
matters.

Hiding the card for real is a separate, manual step, run by hand whenever you want to hide or
re-hide it:

```powershell
node --env-file=.env.local scripts/members.mjs hide-card pantry_item "<item name>"
node --env-file=.env.local scripts/members.mjs hide-card recipe "<recipe title>"
node --env-file=.env.local scripts/members.mjs hide-card plan_entry "<YYYY-MM-DD>"
```

It looks up the row, clears any earlier find and use, and prints only "Hidden." -- the name you
type is never stored anywhere in the repo, only in the live database.

## Add recipes in bulk

Paste `supabase/migrations/20261222000000_seed_recipe.sql` into the Supabase SQL Editor and run it
once -- it adds `seed_recipe()`, a service-role-only function this script uses so it can write a
recipe and its ingredient lines in one transaction without a signed-in session. Run all of
`supabase/tests/seed_recipe_test.sql` in the SQL Editor; check that it finishes without errors.

Then add the family's usual recipes from
`supabase/seed/recipes.json` (an array of recipes -- title, servings, difficulty, makes_leftovers,
tags, ingredients, steps, and optionally total_minutes, notes and source_url; see the two made-up
ones already there) in one go, instead of typing each one into the Add recipe screen:

```powershell
npx tsx --env-file=.env.local scripts/seed-recipes.mjs
```

It needs `npx tsx`, not plain `node`, because it reuses `src/lib/ingredientLine.ts` and
`src/lib/findItem.ts` to parse and match ingredient lines the same way the recipe form does, and
those import each other without file extensions the way the rest of `src/` does, which plain
Node's loader can't resolve.

- Checks the whole file with zod before writing anything; if one recipe is bad it prints which
  one and why, and nothing is added.
- Skips a title already in the household, case-insensitive, so it's safe to rerun after adding
  more recipes to the file.
- Never creates a new grocery item -- an ingredient line that doesn't match one by name, alias or
  plural is still saved (with its `raw_text`, same as a pasted line the form can't place), and
  printed at the end so you can add it in Settings > Items or fix the match by hand.
- Prints how many were added and how many were skipped.

## List by date

Paste `supabase/migrations/20261223000000_list_by_date.sql` into the Supabase SQL Editor and run
it once -- it adds `needed_on` and `by_date` to `list_items` and recreates `rebuild_recipe_list()`
(`create or replace`, not a new function) to fill them in. Run all of
`supabase/tests/shopping_list_rls_test.sql` again in the SQL Editor; check that it finishes
without errors.

**Superseded by "List by night" below before this was ever applied** -- run that migration
instead; its own column additions replace `needed_on`/`by_date` entirely, so there's no need to
apply this one first.

## List by night

**Run this one instead of "List by date" above** -- paste
`supabase/migrations/20261224000000_list_by_night.sql` into the Supabase SQL Editor and run it
once. It adds `list_items.plan_date` and `.recipe_id` (one row per night per ingredient, no more
merging across nights or recipes), drops `needed_on`, `by_date` and `from_recipe_ids` (all dead
now), narrows the unique index that used to dedupe a recipe line by item down to staples and
low-stock lines only (a recipe line can now legitimately repeat the same item on more than one
night), and recreates `ensure_staples()`, `add_low_to_list()` and `rebuild_recipe_list()` to match
-- the last one now also carries over a line's checked-off/have-it state across a rebuild. Run all
of `supabase/tests/shopping_list_rls_test.sql` again in the SQL Editor; check that it finishes
without errors.

## Add the family

Once the households migration is applied:

```powershell
node --env-file=.env.local scripts/members.mjs init "Our House"
node --env-file=.env.local scripts/members.mjs add Sam 482913 --role cook
node --env-file=.env.local scripts/members.mjs add Sam 482913 --role cook --display "Dad"
node --env-file=.env.local scripts/members.mjs list
node --env-file=.env.local scripts/members.mjs reset-pin Sam 917204
node --env-file=.env.local scripts/members.mjs set-role Sam admin
```

- The first positional name becomes the login slug (lowercased, letters and digits only).
  `--display` sets what shows on the sign-in tile if it should differ (a nickname, an emoji-free
  version of a name with punctuation, etc).
- `--color "#hex"` sets the sign-in tile color; leave it off and it picks the next one from a
  small built-in palette (each already checked for 4.5:1 contrast with the white name text).
- PINs are 4 to 6 digits. Admins must use 6.
- The script never prints a PIN back, including on `list` and `reset-pin`.

## Launch (step 09)

Nothing above has been deployed by an agent — that's always your call. Once the step 09 build
looks good locally (`npm run build`, `npm run test`, screens checked at 390px):

1. Deploy following `docs/DEPLOY.md` (first deploy, or just push to `main` if it's already live).
2. Vercel dashboard → Project → Cron Jobs: confirm `/api/keep-alive` is listed, scheduled daily.
   Visit `https://<project>.vercel.app/api/keep-alive` once by hand and check it returns
   `{"ok":true}`.
3. GitHub → the repo → Settings → Code security and analysis → turn on "Secret scanning" and
   "Push protection" (the last open box in `docs/STATUS.md`'s setup checklist).
4. Run the phone-size Lighthouse check against the live site:

   ```powershell
   npx lighthouse https://<project>.vercel.app/signin --preset=mobile --only-categories=accessibility --view
   ```

   Sign in on the opened tab and rerun it against `.../week` to check a signed-in screen too.
   Fix anything it flags before calling the step done — accessibility should read 100, and the
   browser console (DevTools, while poking around) should show no errors.
5. Open the live site on every phone in the house and add it to the home screen
   (`docs/DEPLOY.md` → Add to home screen). Sign in once each — the how-it-works sheet shows
   itself the first time per person, per phone.
6. In Settings → Change my PIN, swap the PIN each person was added with
   (`scripts/members.mjs add`) for one only they know.
7. Update `docs/STATUS.md`: mark step 09 "Launched" with today's date and the trial end date
   (two weeks out), and start filling in `docs/TRIAL.md` day by day.

## Turn off public sign-ups

Supabase dashboard → Authentication → Settings (Auth) → turn off "Allow new users to sign up".
The family roster lives entirely in `members`, created only by `scripts/members.mjs` with the
secret key — nobody should be able to create an account any other way.

Also check: Authentication → Settings → Site URL. Set it to the Vercel deployment's address once
step 01's app is deployed (see `docs/DEPLOY.md`), and localhost during development.
