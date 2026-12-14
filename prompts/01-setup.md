# Step 01: Setup

Read `AGENTS.md` and `docs/PLAN.md` first. Branch: `step-01-setup`.

Goal: an empty app the family can install and sign in to, backed by a real database with
row-level security, ready to deploy. No grocery features yet.

## 1. App shell

Build in the repo root, not a subfolder. Keep the existing files (`AGENTS.md`, `CLAUDE.md`, `README.md`,
`CHANGELOG.md`, `docs/`, `prompts/`, `.env.example`, `.gitignore`).

- Vite + React + TypeScript (strict). Add Tailwind CSS v4 (`@tailwindcss/vite`), `react-router`,
  `@supabase/supabase-js`, `zod`, `vite-plugin-pwa`, `@vite-pwa/assets-generator`, Vitest, Testing Library, jsdom.
  Use current versions; don't copy version numbers from anywhere.
- Theme tokens in `src/index.css` under `@theme`. Clean and warm: cream background `#FBF8F2`, ink `#1E2421`,
  basil green accent `#2F7D4F`, tomato red for warnings `#C8432B`, a soft border `#E6E0D4`. One sans-serif
  system font stack, 16 px base. Big, easy-to-tap type; this gets used one-handed in a store.
- `src/lib/supabase.ts`: one client from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Throw a clear
  error if either is missing.

## 2. Database

Write `supabase/migrations/20261215000000_households_members.sql`:

- `households`: `id uuid pk default gen_random_uuid()`, `name text not null`,
  `default_headcount int not null default 8 check (default_headcount between 1 and 20)`, `created_at timestamptz default now()`.
- `members`: `id uuid pk`, `household_id uuid not null references households on delete cascade`,
  `user_id uuid unique references auth.users on delete set null`, `display_name text not null`,
  `login_slug text not null` (lowercase letters and digits only, unique per household),
  `color text not null default '#2F7D4F'`, `role text not null check (role in ('admin','cook','helper'))`,
  `sort_order int not null default 0`, `created_at timestamptz default now()`.
- `my_household_id()`: `security definer`, `stable`, `set search_path = ''`; returns the household of `auth.uid()`.
- `is_admin()`: same style; true when the signed-in member's role is `admin`.
- RLS on both tables. Members read their own household and its members. Only admins update `households`
  or other members' rows; anyone may update their own `color`. No inserts or deletes from the app at all;
  `scripts/members.mjs` does those with the secret key.
- `sign_in_roster()`: `security definer`, returns `id, display_name, login_slug, color, sort_order` for the
  one household, ordered by `sort_order`. Grant execute to `anon` and `authenticated`. Never return emails
  or user ids.

- Grants: the project was created with "Grant API access to new tables automatically" off, so write them
  out. `authenticated` gets `select` on both tables and `update` only where the policies allow it;
  `anon` and `authenticated` get `execute` on `sign_in_roster()`; `service_role` gets all on both tables
  for the scripts. Revoke `execute` on the helper functions from `anon`.

Write `supabase/tests/rls_test.sql`: two made-up households with one member each; as member A, selecting
household B's members returns nothing and updating them changes nothing. It should run in the SQL editor
inside a transaction that rolls back.

Don't run anything against the live database. Jake runs the migration in the Supabase SQL editor
(add the steps to `docs/RUNBOOK.md`).

## 3. Members script

`scripts/lib.mjs` (Node only, never imported from `src/`) and `scripts/members.mjs`:

```powershell
node --env-file=.env.local scripts/members.mjs init "Our House"           # create the household once
node --env-file=.env.local scripts/members.mjs add Sam 482913 --role cook  # login slug "sam"
node --env-file=.env.local scripts/members.mjs add Sam 482913 --role cook --display "Dad"
node --env-file=.env.local scripts/members.mjs list
node --env-file=.env.local scripts/members.mjs reset-pin Sam 917204
node --env-file=.env.local scripts/members.mjs set-role Sam admin
```

- The login email is a plus-address on `VITE_LOGIN_EMAIL`: `you@gmail.com` + `sam` = `you+sam@gmail.com`.
  Create the auth user already confirmed (no email sent).
- The password is `pinToPassword(pin)`. Supabase wants at least 6 characters, so the PIN is stretched:
  `` `pin:${pin}:${VITE_PIN_SUFFIX}` ``. The same function lives in `src/lib/pin.ts`; a test checks the two agree.
- PINs: 4 to 6 digits. Admins must use 6.
- Clear errors for a missing env value, a duplicate name, or a bad PIN. Never print PINs back.

## 4. Sign-in

- `/signin`: a grid of big name tiles from `sign_in_roster()` (each tile shows the name on the member's color).
  Tap a name, then a number pad for the PIN with a Show toggle. Sign in with
  `signInWithPassword({ email: loginEmail(slug), password: pinToPassword(pin) })`.
- Friendly errors: wrong PIN ("That PIN didn't work. Try again."), rate limit (status 429: "Too many tries.
  Wait a minute and try again."), anything else ("Couldn't connect. Check your signal and try again.").
- Stay signed in on that phone. Sign out lives in Settings.
- `src/lib/pin.ts`: `pinToPassword`, `isValidPin`, `loginEmail`, `pinErrorMessage`.
- `src/lib/me.tsx`: a provider that loads the signed-in member (name, role, household) once, with `useMe()`.

## 5. Routes and layout

- Routes: `/signin`, `/week` (home), `/list`, `/recipes`, `/pantry`, `/ask`, `/settings`.
  Signed out goes to `/signin`; signed in landing on `/` goes to `/week`.
- Placeholder screens with a title and one line saying which step builds them.
- Bottom nav with five tabs (This Week, List, Recipes, Pantry, Ask), inline stroke icons, 44 px targets.
  A gear button in the header opens Settings. Settings shows who's signed in and a Sign out button.

## 6. PWA and hosting

- Name "Pantry Express", short name "Pantry", theme color `#2F7D4F`, background `#FBF8F2`, `display: standalone`.
- `public/icon.svg`: an original simple icon (a shopping basket outline in cream on basil green).
  Generate the PNG icons with `@vite-pwa/assets-generator` (`npm run icons`). Add the iOS meta tags so it
  installs from Safari's Share menu.
- Workbox: serve `index.html` for client routes; never cache Supabase responses yet (step 07 handles offline).
- `vercel.json`: Vite framework, SPA rewrite for everything except `/api/`, and headers:
  `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`; long cache on `/assets/`, no-cache on `/sw.js`. Add `public/robots.txt` that disallows everything.

## 7. Tests

- `src/lib/pin.test.ts`: PIN rules, `loginEmail`, and that `pinToPassword` in `src/lib/pin.ts` and
  `scripts/lib.mjs` give the same answer.
- A render test: the sign-in screen shows tiles from a mocked `sign_in_roster()` and, after a mocked
  sign-in, routes to `/week`.

## 8. Docs

- `docs/RUNBOOK.md`: create the Supabase project, run the migration and the RLS test in the SQL editor,
  fill `.env.local`, add members with the script, turn off public sign-ups in Supabase Auth settings.
- `docs/DEPLOY.md`: import the GitHub repo in Vercel, the four `VITE_` variables, set the Supabase Site URL
  to the Vercel address, add to home screen on iPhone and Android.
- Update `docs/STATUS.md` (step 01 done, migration listed under "Applied" only after Jake runs it) and `CHANGELOG.md`.

## Done when

- `npm run build` and `npm run test` pass.
- At 390 px wide, `/signin` shows names from the database, a made-up test member can sign in with their PIN,
  lands on This Week, and can sign out from Settings.
- `git status` and `git diff` show no `.env.local`, keys, real names, emails or PINs.
- You've listed the changed files and suggested one to three commits (for example `add app shell and pwa`,
  `add households, members and rls`, `add pin sign-in`).
