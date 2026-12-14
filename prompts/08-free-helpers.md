# Step 08: Free helpers

Read `AGENTS.md` (AI rules), `docs/PLAN.md` (The free AI helper), `prompts/ai/README.md` and `docs/STATUS.md`.
Branch: `step-08-helpers`.

Goal: plan a whole week for $0. Rules do the routine picking; a copy-paste prompt to the Claude app handles
anything creative. No API keys, no paid calls.

## Recipe memory

- A view `recipe_stats`: per recipe, times_made (plan entries with `cooked_at`), last_made, score (sum of ratings).
- Recipes screen filters: **Make again** (score above 0) and **Haven't had in a while** (score above 0, not
  made in 21+ days). Cards show "made 4 times, last on Nov 30".

## Suggest a week (rules, not AI)

`src/lib/suggestWeek.ts`, a pure function with a seedable random so tests are stable:

1. Keep anything already planned and the set-meal nights.
2. Fill the rest from "haven't had in a while", then other active recipes; never repeat anything cooked in the
   last 14 days or twice in one week.
3. Prefer recipes whose ingredients are mostly Have in the pantry.
4. Share cook nights across members with role `cook` or `admin` as evenly as the week allows.
5. If a `makes_leftovers` recipe lands, offer leftovers the next night.
6. One try-it night per week, rotating among members with `tries_cooking`, with an easy recipe.

Button on This Week: **Suggest a week**, then per-row **Re-roll**. Tests for every rule.

## Copy-paste AI helper

- `src/lib/ai/provider.ts`: `interface AiProvider { buildPrompt(job, context): string; parseAnswer(job, text): Draft }`.
  `copyPaste.ts` is the only provider for now. A future API provider sends the same prompt and parses the same way.
- Templates are the files in `prompts/ai/` (imported with Vite `?raw`), filled from `{{placeholders}}`.
- `src/lib/ai/schemas.ts`: zod schemas matching the JSON shapes in `prompts/ai/README.md`.
- Answers often come wrapped in a code fence or with a sentence before them: pull out the first JSON object
  before validating. Tests with messy pasted answers.
- New migration: `ai_drafts` (kind `plan` / `recipe`, pasted_answer, parsed `jsonb`, status `new` / `accepted` /
  `dismissed`, created_by), RLS like the rest.

## Ask screen

Pick a job (Plan my week, New recipe idea, Use up something, Easy try-it recipe, Clean up pasted recipe text),
fill in its one or two fields, then:

1. **Copy prompt** (one tap) and **Open Claude** (`https://claude.ai/new` in a new tab).
2. A big paste box, **Check answer**: shows the parsed result or a plain error ("That doesn't look like a recipe.
   Ask Claude to answer with the JSON only.").
3. **Accept**: a recipe becomes an `ai` recipe with status `draft`; a plan fills only the empty nights.

## Done when

Build and tests pass; a full week gets planned by Suggest a week; a pasted answer round-trips into a draft
recipe; no API keys anywhere (`git grep -i "api_key\|anthropic\|openai"` finds only docs); STATUS and CHANGELOG
updated; commits suggested.
