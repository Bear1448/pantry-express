# Step 09: Launch

Read `AGENTS.md`, `docs/DEPLOY.md` and `docs/STATUS.md`. Branch: `step-09-launch`.

Goal: everyone in the house has it on their phone, and we use it for two real weeks before building anything new.

## Before launch

- **Keep-alive:** `api/keep-alive.ts` calls `sign_in_roster()` with the publishable key; a daily Vercel cron in
  `vercel.json` runs it so the free Supabase project never pauses over a quiet week.
- **Change my PIN** in Settings: current PIN, new PIN twice, same rules as `scripts/members.mjs`
  (`auth.updateUser({ password: pinToPassword(newPin) })`).
- **How it works:** a short sheet shown once per person per device: plan, list, shop, pantry, Ask.
- Lighthouse on a phone-size run: accessibility 100, no console errors. Fix what it finds.
- Empty states on every screen say what to do next ("No recipes yet. Import a link or add one by hand.").

## Trial

- `docs/TRIAL.md`: a dated log for the two weeks: what got planned, what broke, what annoyed people, and a
  fix list ranked by how often it came up. Jake fills it in; you set up the template.

## Done when

Build and tests pass; the live site passes the Lighthouse check; STATUS says "Launched" with the date and the
trial end date; CHANGELOG updated; commits suggested. v2 work starts only from the trial's fix list.
