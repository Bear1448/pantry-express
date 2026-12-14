# Pantry Express

A family meal planner and shared shopping list. One household plans the week's dinners, the
list builds itself from the plan plus staples and extras, everyone checks it off live in the
store, and a rough pantry (Have / Low / Out) feeds the next week's plan.

Read these before any work:

- `docs/STATUS.md`: where the project is and what's next (read this first)
- `docs/PLAN.md`: what the app does, the data model, and why
- `docs/DESIGN.md`: the Market Fresh look (tokens, type, components); every screen follows it
- the step's prompt in `prompts/`
- `supabase/migrations/`: the database, every file in name order (once step 01 exists)

## Public repo rules (never break these)

This repo is public on GitHub. Nothing personal or secret goes in it.

1. No family members' names, PINs, emails or phone numbers anywhere: code, seed data, tests, fixtures,
   screenshots, comments or commit messages. Use made-up people ("Sam", "Riley") in tests and seeds.
   (Jake's name as the author and in `TODO(jake)` is fine.)
2. No keys. `.env.local` is never committed. The Supabase secret (service role) key is read only by
   scripts in `scripts/` and never imported by anything under `src/` or `api/`.
3. The family roster lives in the database, not in the repo. The sign-in screen gets names from
   the `sign_in_roster()` RPC.
4. Before you say a step is done, run `git diff --cached` and `git status` and check nothing above slipped in.

## Data rules

1. Every table has `household_id`, and row-level security limits every read and write to the
   signed-in member's household (`my_household_id()`). No table goes live without RLS on.
   The Supabase project doesn't grant API access to new tables automatically, so every migration
   writes its own `grant` statements: only what `authenticated` (and `anon`, for the sign-in roster)
   actually needs, plus `service_role` for the scripts.
2. Any database change goes in a NEW migration file in `supabase/migrations/`. Never edit one that
   has been applied (`docs/STATUS.md` lists which are applied).
3. All data access goes through typed helpers in `src/lib/`, never raw Supabase calls inside components.
4. Quantities are numbers plus a unit string; never parse quantities out of display text twice.
   Every ingredient line keeps its `raw_text`.

## AI rules (v1 costs $0)

1. No paid AI calls. No API keys for Claude, OpenAI or anyone else, in the app or in `api/`.
2. The AI helper is copy-paste: the app builds a prompt from a template in `prompts/ai/`, the person
   pastes it into the Claude app, then pastes the answer back. The app validates the answer with zod
   and saves it as a draft. Nothing from an AI answer lands in the plan or recipe box until a person
   taps Accept.
3. Everything sits behind the `aiProvider` interface (`src/lib/ai/`), so a paid or local engine can be
   added later without touching screens.

## Hand-written pieces (Jake writes these, you don't)

Jake writes these by hand to learn and to have real work in the repo. When a step needs one:
write the types, the function signature with a one-line `// TODO(jake): ...`, and the test cases
in a `describe.skip` block. Then stop and say it's waiting on Jake. When reviewing them, review only.

- `src/lib/ingredientLine.ts`: parse one line like "1 1/2 cups chopped onion" (step 03)
- `src/lib/jsonld.ts`: read schema.org `Recipe` JSON-LD out of a page (step 04)
- `src/lib/mergeList.ts`: merge ingredient lines into list lines (step 06)
- `src/lib/canMake.ts`: "what can we make" scoring (v2)

## Stack

- Vite + React + TypeScript (strict), single-page app, installable PWA (`vite-plugin-pwa`)
- Tailwind CSS v4 (`@tailwindcss/vite`), theme tokens in `src/index.css` under `@theme`
- `react-router` for routes
- `@supabase/supabase-js` v2 for auth, data, RPC and realtime
- `zod` for checking anything that comes from outside (pasted AI answers, imported recipes)
- Vitest + Testing Library for tests
- Hosting: Vercel (static app plus functions in `api/`). Database and auth: Supabase (free plan).

## Commands (Windows PowerShell)

```powershell
npm install
npm run dev          # local dev server
npm run build        # type-check and production build (must pass before every commit)
npm run test         # unit tests (must pass before every commit)
node --env-file=.env.local scripts/members.mjs list    # admin script (uses the secret key)
```

Call scripts as `node --env-file=.env.local scripts/...`, not `npm run x -- args`
(PowerShell can swallow the `--`). Quote values that start with `#`.

## Folder layout

```
api/             Vercel functions (import-recipe, keep-alive)
docs/            PLAN.md, STATUS.md, RUNBOOK.md, DEPLOY.md
prompts/         one build step per file, plus review.md
prompts/ai/      copy-paste prompt templates the app fills in
public/          icons and static files
scripts/         Node admin scripts (the only place the secret key is allowed)
src/             the app: screens/, components/, lib/
supabase/        migrations/ and tests/
```

## Conventions

- TypeScript strict. No `any` without a comment saying why.
- Screens in `src/screens/`, small components in `src/components/`, logic and data calls in `src/lib/`.
- Mobile first: check every screen at 390 px wide. Touch targets at least 44 px.
- Real `<button>`, `<a>`, `<input>` with `<label>`; `aria-label` on icon-only buttons.
- User text renders as text, never as HTML. User URLs render only if they start with `http://` or
  `https://` and open with `rel="noopener noreferrer"`.
- No emoji in the UI. Icons are inline stroke SVGs.
- Money, if it ever shows up, is integer cents.

## Comment and commit style

Write like a person leaving a note for future you, not like a generated file.

- Comment why, not what. If the code already says it, skip the comment.
- Short and plain. No banner blocks, no docstring on every function, no emoji, no "Note:" or "Important:".
- TODOs carry a name: `// TODO(jake): handle ranges like "2-3 cloves"`.
- Never use these words in comments, docs or commit messages: comprehensive, robust, seamless,
  leverage, enhance, utilize.
- Commits are small and do one thing, with a short lowercase message like `add json-ld recipe import`
  or `fix merge when units don't match`.

```ts
// bad: reads like a generated file
/**
 * This function comprehensively parses the provided recipe data
 * and returns a robust, normalized Recipe object.
 */

// good: says something the code doesn't
// some sites nest the Recipe inside @graph, so dig for it
```

## Workflow

- One build step per session, from `prompts/`, in order, on its own branch (`step-01-setup`, ...).
- Builder and reviewer alternate between Claude Code and Codex. The reviewer follows `prompts/review.md`
  and doesn't edit files unless Jake asks.
- Any step that adds or changes screens also gets a UI/UX review (`prompts/ui-review.md`) from the agent
  that didn't build it, using `npm run shots` screenshots.
- Agents don't commit, push or merge. At the end of a step, list what changed and suggest one to three
  small commits in the style above. Jake reads the diff, edits the messages, and commits.
- A step is done when `npm run build` and `npm run test` pass, the screens work at 390 px,
  and `docs/STATUS.md` and `CHANGELOG.md` are updated.
