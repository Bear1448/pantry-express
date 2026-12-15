# Step 01b: Design pass

Read `AGENTS.md`, `docs/DESIGN.md` and `docs/STATUS.md` first. Branch: `step-01b-design`.
Do this after step 01's review fixes are merged.

Goal: the app shell from step 01 looks like Market Fresh, and every later step has the tokens, fonts and base
components ready to use.

## 1. Tokens and fonts

- Replace the step 01 theme in `src/index.css` with the tokens in `docs/DESIGN.md` (`@theme`), plus the aisle
  and member colors.
- Self-host Bricolage Grotesque (600, 800) and Inter (400, 500, 600, 700) from `@fontsource`, Latin only, imported
  in `src/main.tsx`. Map them to `font-display` and `font-sans`.
- Update the PWA theme color and `index.html` theme-color to basil `#1E6B47`; background `#F6F4EE`.

## 2. Base components (`src/components/`)

`Avatar` (member color, initial, sizes 28 / 36 / 64), `Button` (primary, secondary, pill; 46 to 52 px),
`Tag` (SET MEAL, TRY-IT, AI DRAFT styles), `Card`, `ScreenHeader` (small meta line + 32 px title + right-side slot),
`Icon` set (calendar, checklist, bowl, jar, chat bubble, gear, back, plus, check, thumbs up) as 2 px stroke SVGs.
Small tests for the variants.

## 3. Screens

- **Sign in:** basil header with an original flat basket-of-produce illustration and the stacked "Pantry Express"
  wordmark; a paper sheet with "Who's here?" and 2-column name tiles (avatar + name); the PIN screen with
  "Not me" back, a 64 px avatar, "Hi, Sam", six PIN dots and a 56 px keypad; Sign in button underneath.
- **Bottom nav and header:** as in `docs/DESIGN.md`.
- **Placeholders** (This Week, List, Recipes, Pantry, Ask): `ScreenHeader` plus a friendly empty state card
  that says which step builds it.
- **Settings:** signed-in member with their avatar, Sign out as a secondary button.

## 4. Tests that don't need .env.local

`src/screens/SignIn.test.tsx` fails on a fresh clone because `SignIn.tsx` checks `VITE_LOGIN_EMAIL` and
`VITE_PIN_SUFFIX` when it loads. Give Vitest its own made-up values in `vite.config.ts` (`test.env`) so tests
never read `.env.local`.

Also in `scripts/members.mjs`: on Windows, `process.exit(1)` after a failed request crashes Node with
`Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)`. Set `process.exitCode = 1` and return instead.

## 5. Screenshots for reviews

`scripts/shots.mjs` and `npm run shots`: serve the built app with `vite preview`, open it in Playwright with
Supabase requests mocked (made-up members only, never real names), and save PNGs of `/signin`, the PIN screen,
a wrong PIN, `/week` and `/settings` at 390 x 844 and 360 x 640 into `shots/` (add `shots/` to `.gitignore`).
Later steps add their screens to this script.

## Done when

Build and tests pass; `npm run shots` works; the screenshots look like the design canvas; STATUS and CHANGELOG
updated (add a row for 01b); commits suggested. Then run `prompts/ui-review.md` with the other agent.
