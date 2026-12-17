# Deploy

The app is a static Vite build plus a couple of Vercel functions (`api/`, from step 04 on).
Every push to `main` deploys.

## First deploy

1. [vercel.com](https://vercel.com) → Add New → Project → Import the GitHub repo.
2. Framework preset: Vite (should be picked up automatically from `vercel.json`).
3. Environment variables — add all four, for Production, Preview and Development:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_LOGIN_EMAIL`
   - `VITE_PIN_SUFFIX`

   (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are for `scripts/` only — never add the
   service role key to Vercel.)
4. Deploy.

## After the first deploy

In the Supabase dashboard → Authentication → Settings → Site URL, set it to the Vercel address
(`https://<project>.vercel.app`). Without this, sign-in from the deployed app won't work right.

`vercel.json` also registers a daily cron (`/api/keep-alive`, 13:00 UTC) so the free Supabase
project doesn't pause over a quiet week — nothing extra to set up for it, but Vercel's Hobby plan
only fires crons against the Production deployment, so it won't run until the first real deploy
(not a preview) lands. Check Project → Cron Jobs in the Vercel dashboard to see it listed.

## Add to home screen

**iPhone / iPad (Safari):** open the site → Share icon → Add to Home Screen.

**Android (Chrome):** open the site → ⋮ menu → Install app (or "Add to Home screen").

Either way it opens full-screen, no browser bar, with the basket icon.
