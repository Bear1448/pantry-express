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
3. Paste `supabase/tests/rls_test.sql` and run it. It rolls back on its own; look for
   `NOTICE: RLS isolation test passed.` and no errors.
4. Update the "Applied migrations" table in `docs/STATUS.md`.

### `20261215000000_households_members.sql`

Creates `households` and `members`, the `my_household_id()` / `is_admin()` / `sign_in_roster()`
functions, RLS policies, and grants. Run it once, then the RLS test above.

## Add the family

Once the migration above is applied:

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

## Turn off public sign-ups

Supabase dashboard → Authentication → Settings (Auth) → turn off "Allow new users to sign up".
The family roster lives entirely in `members`, created only by `scripts/members.mjs` with the
secret key — nobody should be able to create an account any other way.

Also check: Authentication → Settings → Site URL. Set it to the Vercel deployment's address once
step 01's app is deployed (see `docs/DEPLOY.md`), and localhost during development.
