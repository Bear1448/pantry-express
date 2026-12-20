# Status

Steps 03 through 09 are built locally; migrations 01 through 08 are applied to live Supabase. Next
up is step 04 UI review, step 05 review, step 06 review, step 07 review, step 07b review, step 08
review, step 09 (this step's) review, then the actual launch (`docs/RUNBOOK.md` → Launch).

| Step | What | Status |
| --- | --- | --- |
| 01 | Setup: app shell, PWA, Supabase, PIN sign-in, deploy | **Done** |
| 01b | Design pass: Market Fresh look, fonts, base components, `npm run shots` | **Done** |
| 01c | Pop pass: tab colors, backgrounds, friendlier copy | **Done** |
| 02 | Items and stores | Reviewed, migration applied |
| 03 | Recipe box, ingredient parsing, item matching and scaling | Built, migration applied |
| 04 | JSON-LD link import, paste fallback, review and new item categories | Pending UI review, migration applied |
| 05 | Weekly plan | Built, pending review, migration applied |
| 06 | Shopping list and item merging | Built, pending review, migration applied |
| 07 | Offline and pantry | Built, pending review, migration applied |
| 07b | The hidden card | Built, pending review, migration applied |
| 08 | Free helpers: suggestions and copy-paste AI | Built, pending review, migration applied |
| 09 | Launch and two-week trial | Built locally, pending review, deploy and the trial itself |

## List by night

The List tab is no longer a store/aisle list -- the family shops in the Safeway app, so a List
screen built around aisles never helped. It's now the week's dinners, day by day, with the
groceries each one needs: a recipe night gets its title as a small heading plus its own ingredient
lines (the matched item's name, not the raw recipe text); every other kind of night, or nothing
planned at all, is a single muted line, and an unplanned night links straight to This Week. Staples
and extras keep their own sections at the bottom (a low-stock section too, for Pantry's "Add Low
and Out to the list"). One check per line means "covered" -- have it or bought -- and a checked
line stays right where it was, just dimmed, no reordering and no strikethrough.

- New migration `20261224000000_list_by_night.sql` adds `list_items.plan_date` and `.recipe_id`
  (a composite FK to `recipes (household_id, id)`, same as `item_id`/`store_id` -- no "on delete
  set null": that would try to null out `household_id` too on a composite FK, which isn't
  nullable, and recipes don't get hard-deleted anyway, per AGENTS.md) and drops `needed_on`,
  `by_date` and `from_recipe_ids` (the previous by-date step's and the old cross-recipe merge's
  columns), all dead now that a recipe line is one row per night per ingredient instead of merged
  across the week. The unique index that used to dedupe a recipe line by item now only covers
  staples and low-stock lines, since the same item can legitimately need its own line on more than
  one night. `rebuild_recipe_list()` (`create or replace`, not a new function) replaces the week's
  recipe lines in one shot and carries over `checked_by`/`checked_at`/`have_it` from an old line
  that matches the new one's `plan_date` + `recipe_id` + `item_id` (or, unmatched, its text), so
  changing the plan and rebuilding never un-covers what's already covered. **Not applied or run
  against the live database yet** -- run `supabase/tests/shopping_list_rls_test.sql` again after.
- `src/lib/data/list.ts`: `ListItem` drops `store_id`, `from_recipe_ids`, `needed_on`, `by_date` and
  gains `recipe_id`/`plan_date`. `buildRecipeList` builds one line per still-to-cook night per
  ingredient (no `mergeList` -- see below), scaled as before, and fixes a bug found but not fixed
  in the previous step: a line now shows the matched item's catalog name, falling back to the raw
  ingredient text only when there's no match, instead of always showing the raw text.
- `src/lib/mergeList.ts` is untouched, including its tests -- it's just not called from the List
  screen's build path anymore. It may still be useful elsewhere later.
- `src/screens/ShoppingList.tsx`: rewritten around the week's seven nights (`loadWeek`, the same
  plan data This Week reads) instead of store/aisle groups. Dropped: the store/aisle grouping and
  its "Anywhere" section, category color bands, the day chips from the previous step, Shop mode
  (removed rather than reskinned in big text -- clearly the smaller change, and "dinner by dinner"
  already reads fine without a special at-the-store mode), the separate "Have it already" link, and
  the adder avatar (kept the checker avatar only, per the prompt). Added: week `<` `>` arrows above
  the list (same pattern as This Week's), matching "X of Y covered" copy.
- Tests: `src/lib/data/list.test.ts` adds `buildRecipeList` cases (one line per night per
  ingredient, matched item name over raw text, a cooked night and a non-recipe night both
  skipped). `src/screens/ShoppingList.test.tsx` is rewritten for the new layout: grouping by day
  then recipe, non-recipe nights and an unplanned night's This Week link, a failed load still
  shows the error card, checking a line dims it in place, Build list keeps what was covered,
  the weekly staples check, offline queueing and replay, and the week arrows.
- `npm run shots` (both phone sizes): `05d-list-byday` is replaced by `05d-list-rebuilt`, the new
  night-by-night layout after a real rebuild (shows the unmatched "1 cup shredded cheese" line
  too, confirming the raw-text fallback still works); copy and the removed Shop-mode step are
  updated to match.
- Not applied or run against the live database. Jake runs the migration and the RLS test himself.

## Production fix: List screen crash on a failed load

A failed `list_items` query could leave the List screen's own `data` resolving with `undefined`
instead of throwing, and the screen crashed on `.length` right after -- a blank white screen,
since nothing caught it.

- `src/lib/data/list.ts`: `loadList()` and `buildRecipeList()`'s final `rebuild_recipe_list` read
  both now throw explicitly if the query comes back with neither rows nor a reported error (seen
  on a flaky connection) -- `throwOnError()` alone only throws when Postgrest actually reports an
  error, so this was the gap. A failed load now rejects properly, which the List screen's existing
  `SettingsData` wrapper already turns into its normal "We couldn't load this page" card instead of
  crashing.
- `by_date` is read with `?? []` everywhere a `ListItem` or merged line coming from outside the
  current render might not have it yet (a stale offline cache, mainly): `src/screens/ShoppingList.tsx`'s
  `dayTagText`/`sumThroughDay` calls, and `list.ts`'s own `rebuild_recipe_list` payload.
- New top-level `src/components/ErrorBoundary.tsx` (class component, the one kind of render crash
  a screen's own load-error card can't catch, since it only covers failures before the first
  render), wrapped around the whole app in `src/main.tsx`, outside the router -- a friendly
  "Something went wrong." card with a Reload button, so any future crash like this one is a dead
  end instead of a blank screen, on any screen.
- Tests: `src/lib/data/list.test.ts` (new) checks `loadList` throws on a query that resolves with
  no data and no error; `src/screens/ShoppingList.test.tsx` adds a failed-list-load case (the
  normal error card shows, not a crash); `src/components/ErrorBoundary.test.tsx` (new) checks the
  fallback card renders over a throwing child and Reload calls `location.reload()`.
- No new migration, no live changes.

## List by date

The List tab can now show what's needed for just the next few dinners instead of the whole week:
a row of day chips under the header (Whole week, then one per day that has a recipe line) narrows
the recipe lines down to what's needed on or before the picked day, re-summed from each line's own
per-night amounts. Staples, extras and low-stock lines have no night of their own, so they always
show. The choice lives in component state for the session, not the database, and Shop mode reads
off the same filtered list.

- `src/lib/mergeList.ts`: `IngredientLine` carries the plan night's `date`; every `MergedLine` now
  also carries `by_date` (one `{ date, qty, unit }` entry per night that contributed, in date
  order, same unit-agreement rules as the line itself). A counted unit rounds up separately for
  each day, not by summing the days' already-rounded amounts back together. `buildRecipeList`
  (`src/lib/data/list.ts`) passes each night's `date` through and sends `by_date` on to
  `rebuild_recipe_list`; the database works out `needed_on` (the earliest date in it) itself
  rather than being told twice.
- New migration `20261223000000_list_by_date.sql` (`create or replace function
  rebuild_recipe_list`, not a new one -- the step 06 migration is already applied) adds
  `list_items.needed_on` (date, null for staples/extras/low) and `by_date` (jsonb, default
  `'[]'`). A new assertion in `supabase/tests/shopping_list_rls_test.sql` covers both. **Not
  applied or run against the live database yet.**
- `src/screens/ShoppingList.tsx`: the day chips (today's chip, if this week has one, jumps to the
  front so it's visible without scrolling); picking a day keeps every staple/extra/low line, drops
  a recipe line needed only after that day, and re-sums the rest from `by_date` through that day. A
  recipe line also gets a small "for Mon" (or "Mon, Thu") tag from its own `by_date`, alongside the
  existing "for &lt;recipe&gt;" text.
- Tests: `src/lib/mergeList.test.ts` adds the two-nights-keep-their-own-dates case, the
  per-day-rounds-separately case, and the unmatched-line-keeps-its-single-date case, on top of the
  existing six. `src/screens/ShoppingList.test.tsx` covers the day chips appearing, narrowing the
  list to a picked day, and today's chip ordering.
- `npm run shots` (both phone sizes): a new `05d-list-byday` shot picks the Taco Tuesday chip after
  Build list (this week's only still-to-cook recipe night, since Sunday's already cooked and
  Suggest a week leaves the rest blank with just the one fixture recipe).
- Found, not fixed here: the post-rebuild list shows a recipe line's raw ingredient text ("8 flour
  tortillas") rather than the matched item's catalog name ("Flour tortillas") -- pre-existing in
  `buildRecipeList`'s `name: ing.raw_text` (step 06), just never screenshotted before since no
  earlier shot waited past a real rebuild. Worth a look, unrelated to this step.
- Not deployed, no live changes. Jake runs the migration and the RLS test himself.

## Bulk recipe seeding

Jake can now add the family's usual recipes in bulk, from one file, without going through the
link importer or typing each one in by hand.

- `supabase/seed/recipes.json`: an array of recipes (title, servings, difficulty,
  makes_leftovers, tags, ingredients, steps, and optionally total_minutes, notes, source_url).
  Starts with two made-up examples; Jake's real list goes here later. No family names or anything
  personal -- recipe content only.
- New migration `supabase/migrations/20261222000000_seed_recipe.sql` adds `seed_recipe()`: a
  service-role-only function that writes a recipe and its ingredient lines in one transaction. It
  can't reuse `save_recipe()` -- that derives the household and the author from a signed-in
  session (`my_household_id()`, `auth.uid()`), and the seed script has no session at all. Checked
  that `guard_recipe_author` (step 03's migration) is fine with that: with `auth.uid()` null and
  `created_by` left unset, neither of its branches fires, so it leaves `created_by` null rather
  than raising -- no change needed there. New `supabase/tests/seed_recipe_test.sql` checks both:
  `authenticated` gets permission denied, and `service_role` gets one recipe, its lines, and a
  null `created_by`, atomically. **Not yet applied or run against the live database.**
- New `scripts/seed-recipes.mjs` (`npx tsx --env-file=.env.local scripts/seed-recipes.mjs`, not
  plain `node` -- it reuses `src/lib/ingredientLine.ts` and `src/lib/findItem.ts`, which import
  each other without file extensions the way the rest of `src/` does, and plain Node's loader
  can't resolve that): validates the whole file with zod first and writes nothing if any recipe
  is bad, skips a title already in the household (case-insensitive, so it's safe to rerun),
  parses and matches each ingredient line the same way the recipe form does
  (`src/lib/recipeLines.ts`'s `parseBulkLines`, never creating a new item), and prints how many
  were added, how many were skipped, and any unmatched ingredient lines grouped by recipe.
- New `src/lib/seedRecipes.ts` (and its tests): the zod schema for one recipe (strict -- this is
  Jake's own curated file, not a pasted AI answer, so a bad field fails loudly instead of being
  coerced to a default, unlike `recipeDraftSchema`), the case-insensitive duplicate-title skip,
  and the ingredient-line/item-matching wrapper.
- `package.json`: added `tsx` as a dev dependency so `npx tsx` runs from `node_modules` instead of
  fetching it fresh each time.
- `docs/RUNBOOK.md` gets a new "Add recipes in bulk" section.
- Not deployed, no live changes. Jake runs the migration, its test, and the script himself.

## Production fix: recipe link import, take two

Link import still failed on almost every real site even with last time's fallback: Vercel's
datacenter IPs get blocked by header fingerprinting as well as by IP reputation, Jina's reader
can't reach everything either, and a lot of pages have no JSON-LD at all. This pass adds three
more layers, in order, each only tried once the one before it finds nothing -- direct JSON-LD,
direct HTML (microdata or a recipe-card plugin), Jina JSON-LD, Jina text -- plus a last resort
that always works: pasting the page into the Claude app by hand.

- `server/recipePage.ts`: sends Chrome's full header set (`Accept-Encoding: gzip, deflate, br`,
  `Upgrade-Insecure-Requests`, the `Sec-Fetch-*` and `sec-ch-ua*` headers -- `identity` encoding
  and a bare User-Agent are themselves bot signals some sites check for), decompresses
  gzip/deflate/br with `node:zlib` while still enforcing the 2MB limit on the *decompressed*
  size, and carries `Set-Cookie` across a redirect to the same hostname (some sites set a cookie,
  then redirect). The direct-fetch timeout is now a parameter (`recipePage(url, resolve, request,
  timeoutMs)`, default 12s, was a hardcoded 10s) so the layering below can budget it. Also fixed,
  while building the diagnostic tool below exposed it: `AbortSignal.timeout`'s own timer kept
  running after a fast request had already settled, so a quick 403 could still log a false "timed
  out" error and reject an abandoned promise once its 12 seconds were up -- harmless on Vercel's
  one-process-per-request model, but confusing (and, on a reused warm lambda, actually possible)
  in production logs that are supposed to be trustworthy. A `settled` flag guards it now.
- New `src/lib/recipeHtml.ts` (tests and fixtures alongside it): reads a `schema.org/Recipe`
  microdata block (skipping a nested, unrelated itemscope -- author, nutrition, rating -- so e.g.
  an author's own `itemprop="name"` never shadows the recipe's title), and otherwise reads the
  three big WordPress recipe-card plugins' own markup (WP Recipe Maker, Tasty Recipes, Mediavine
  Create) when a page has no usable JSON-LD or microdata at all. Both readers only ever look
  inside the card itself, never the whole page, so an ad or a life story never becomes an
  ingredient line; a plugin card's own title class wins, else the page's first `<h1>`, else its
  `<title>` tag (split off a " | Site Name" suffix) -- a one-line title is no risk the rest of the
  card is, so it's the one piece allowed to come from outside it.
- `server/jinaReader.ts`: the existing `jinaReaderPage()` (asks for html) now also gets its result
  run through the JSON-LD *and* microdata/plugin readers, not JSON-LD alone, whatever its
  content-type says. New `jinaReaderCardText()` is the last-resort plain-text request: markdown,
  scoped with `X-Target-Selector` to the recipe-card container classes (plus a bare
  `[itemtype*="schema.org/Recipe"]`) so Jina's own conversion already excludes the ads and the
  story, rather than asking it for the whole page and hoping `splitRecipeText` sorts it out. An
  empty result (the selector matched nothing) is "not found", not an error, and never falls back
  to parsing the whole page.
- New `server/importLayers.ts`: `importRecipeLayered(url)` is the one place the four layers run,
  in order, each wrapped so a failure just moves to the next; it returns which layer (if any)
  found something, the parsed recipe, and the real error from every layer that failed. Both
  `api/import-recipe.ts` and `scripts/try-import.mjs` call this same function, so the diagnostic
  tool reports exactly what production does, never a reimplementation that could drift from it.
  The two Jina layers share one 30-second `AbortSignal`, and the direct fetch gets 12 -- comfortably
  inside the new 60-second Vercel limit (`vercel.json`, was 20; the Hobby plan allows it).
- New `prompts/ai/read-recipe-link.md` (and a `{{url}}` placeholder plus an import-draft-shape
  section in `prompts/ai/README.md`): the same copy-paste pattern as the Ask screen's helpers, but
  answering in the plain `importDraft` shape (title/servings/ingredients/steps/totalMinutes/
  imageUrl/sourceUrl) instead of the richer recipe shape (no difficulty, tags or notes -- none of
  those come from a page). New `src/lib/ai/readRecipeLink.ts` builds the prompt and checks the
  pasted answer, reusing `copyPaste.ts`'s `extractJson()` rather than a second JSON-from-messy-text
  parser. Kept outside the Ask screen's own `AiProvider`/`AiJobId` machinery on purpose -- that
  interface's shape is the richer recipe draft, and forcing this one through it would mean either
  faking fields that never come from a page or widening every other job's type for one case.
- `src/screens/RecipeImport.tsx`: a failed link import now shows two buttons under the error,
  "Ask Claude to read it" and "Paste recipe text", so nothing ever dead-ends. Ask Claude opens an
  inline panel (one copy-the-prompt-paste-the-answer line of instructions, the same
  Copy prompt/Open Claude/paste-the-answer pattern as Ask) and lands on the normal Review screen
  with the real link kept as the source, whatever the pasted answer's own `sourceUrl` says.
- New `scripts/try-import.mjs` (no database, no secret key): for one or more URLs, prints which
  layer found the recipe, the title and ingredient/step counts, and the real error from every
  layer that failed, straight from `importRecipeLayered()`. New `docs/import-test-urls.md` is ten
  real sites (five publishers, three WordPress plugin blogs, BBC Good Food, Delish) to run it
  against; sites change their anti-bot rules often, so a newly-failing row there is information,
  not necessarily a regression -- swap the link for a current one on the same site.
- Before/after, on `docs/import-test-urls.md` (ten real sites, net live, December 2026 -- an
  individual result can change as sites update their blocking): **before**, 6 of 10 came back
  `none` outright (Allrecipes, Food Network, NYT Cooking, Serious Eats, Budget Bytes, The Recipe
  Critic all 403 the direct fetch, and Jina 451s the two it tries); 4 already had working JSON-LD
  (Natasha's Kitchen, Pinch of Yum, BBC Good Food, Delish). **After**: Food Network's 403 is gone
  (the fuller Chrome header set was enough on its own), so 5 of 10 now succeed on `direct
  json-ld`. The other 5 are still blocked outright, at the network level, before any HTML ever
  comes back -- no header set fixes an IP-reputation block from a shared datacenter address, which
  is exactly why the Jina fallback and "Ask Claude to read it" exist. (The new direct-HTML,
  Jina-text and microdata/plugin-card layers aren't exercised by this particular ten-site run, since
  every site that fails here fails before any HTML is available to read either way; they're
  covered on their own by `src/lib/recipeHtml.test.ts`, `server/jinaReader.test.ts` and
  `server/import.test.ts`'s controlled fixtures.)
- Tests: `server/recipePage.test.ts` (the fuller header set, gzip/deflate/br decompression and its
  size limit, cookie carrying across a same-host redirect, the new timeout parameter, the dangling-
  timer fix), `server/jinaReader.test.ts` (`jinaReaderCardText`'s selector header, trimming, and
  empty-selector-is-null), `src/lib/recipeHtml.test.ts` (microdata with a nested author entity to
  skip, all three plugins, a blank ingredient line dropped, HTML preferred over a plugin card when
  both are present), `src/lib/ai/readRecipeLink.test.ts`, `src/screens/RecipeImport.test.tsx` (the
  new buttons, the full ask-Claude round trip, "Paste recipe text" from the error card).
  `server/import.test.ts` needed no changes -- it mocks `recipePage` itself, so the new layers
  underneath it are exercised exactly as before.
- `npm run shots` (both phone sizes): a new three-shot sequence (`21a`-`21c`) covers a blocked
  import's error card, the Ask Claude panel, and landing on Review recipe from a pasted answer.
- Found, not fixed here: `src/screens/ThisWeek.test.tsx`'s "fills a cook's and a helper's tonight
  cards and reorders a shared cook" test fails on its own, unrelated to anything in this step
  (confirmed by running it alone, untouched). Worth a look before the next step that touches
  `ThisWeek.tsx` or its data layer.
- No new migration, no live changes. Not deployed by this fix -- the next push to `main` carries
  it live (`docs/DEPLOY.md`).

## Recipe editing and delete

Recipe detail now has one Edit button and, for cooks and admins, a Delete button right under the
title, replacing the old link at the bottom of the page. Edit opens the same form as before, now
rewritten so every field is editable in place: ingredient and step rows can be reordered (up/down)
or removed, a wrong ingredient match can be fixed from its own dropdown, and steps are their own
rows instead of one big textarea. Leaving the form with changes unsaved -- Cancel, the header back
link, or closing the tab -- asks for confirmation first; saving with nothing changed doesn't ask.

Delete archives instead of removing the row: there's no delete grant on `recipes` (the step 03
migration already says so in a comment), and ratings, `recipe_stats` and past plan nights never
filter by status, so a retired recipe's history reads exactly the same as before. A hard delete
would have had to either cascade through ratings and plan history (losing it) or null out foreign
keys everywhere it's referenced (more moving parts for the same result retiring already gives for
free). The one place a stale reference could still look broken -- a future, uncooked night still
pointing at a recipe that just disappeared from the picker -- gets cleared back to unplanned by the
same call; an already-cooked night and a leftovers night (food that's already in the fridge, not
the recipe's catalog status) are left alone.

- New migration `20261221000000_recipe_delete.sql`: `retire_recipe(p_id)` sets `status =
  'retired'` and clears `kind`/`recipe_id`/`cook_id`/`try_it`/`backup_cook_id` on any uncooked
  `plan_entries` row still pointing at it; a new trigger blocks any change into or out of
  `'retired'` by anyone who isn't a cook or admin, through `retire_recipe()` or a plain update
  alike, without touching `save_ai_recipe()`'s unrelated active-to-draft transition. Gated with
  `can_edit_plan()`, the same cook/admin check the rest of the plan already uses. **Not run
  anywhere -- Jake runs it by hand (`docs/RUNBOOK.md`).**
- New RLS test `supabase/tests/recipe_delete_rls_test.sql`: a helper can't retire a recipe, by
  either path; a cook can't retire another household's recipe; retiring clears a future uncooked
  night but leaves a leftovers night and an already-cooked night alone; ratings and `recipe_stats`
  still show the retired recipe; a cook can restore one by setting it back to `active`. **Not run
  either -- run it after the migration.**
- `src/lib/data/recipes.ts`: new `retireRecipe()`, a thin wrapper over the RPC.
- `src/components/Button.tsx`: new `danger` variant (tomato border, transparent background) for
  the Delete button -- added as a variant rather than overriding `secondary`'s classes, since
  Tailwind doesn't guarantee a later class in a string wins over one already in the variant.
- `src/components/icons.tsx`: new `ChevronUpIcon`, rotated 180° for "move down", same trick as
  the existing `ThumbsUpIcon`.
- Tests: `src/components/Button.test.tsx` (danger variant), `src/screens/RecipeDetail.test.tsx`
  (new -- Edit always shows, Delete only for non-helpers, confirm names the recipe, a cancelled
  confirm changes nothing), `src/screens/RecipeForm.test.tsx` (new -- loads existing ingredients
  and steps, reorders and removes rows of each, fixes a wrong match, warns before an unsaved
  Cancel and not an unsaved one, saves a new recipe with its rows in order).
- `npm run shots` updated for the new steps UI (`Add step` then fill each row's own field,
  instead of one multi-line fill) and to find the title field by its label now that the title
  input no longer carries a `name` attribute (nothing reads it anymore -- the form is fully
  controlled, not `FormData`-based).
- No live changes.

## Production fix: pasted recipe text showing everything twice

"Paste text instead" on recipe import could show two full sets of ingredients and/or steps on
the Review recipe screen. `src/lib/splitRecipeText.ts` treated every repeat of an Ingredients or
Instructions heading as more of the same recipe, merging it into the one list -- useful for a
recipe genuinely split into sub-groups ("For the sauce", "For the filling"), but wrong once the
whole recipe has already been found once: a copied page often has the recipe card twice (a print
view, a "jump to recipe" target, or separate mobile/desktop layouts both in the DOM), so
selecting and copying the page pastes the whole thing twice. It wasn't a double submit, a
StrictMode effect, or appended-instead-of-replaced state -- `RecipeForm`'s ingredient and step
state is each built once, from a plain `useState` initializer, and that held up under a
StrictMode-wrapped render in the new test.

Fix: once both an ingredients line and a steps line have been found, a heading showing up again
starts the second copy, not a new sub-group, so parsing stops there instead of merging it in.
Sub-grouped ingredients (a second Ingredients heading before any Directions/Instructions) still
merge as before. Tests: `src/lib/splitRecipeText.test.ts` covers the sub-group case, the repeated-
whole-recipe case, and a typical single-copy paste; `src/screens/RecipeImport.test.tsx` (new)
renders the real Paste text screen under StrictMode and checks the Review recipe screen shows
each ingredient and step once. No new migration, no live changes.

## Production fix: recipe link import

Link import was failing in production on Vercel for essentially every site (budgetbytes.com,
simplyrecipes.com, ...) with "That site blocked us", even after the browser-looking headers from
the previous fix. Diagnosis: Vercel's serverless functions run from shared datacenter IPs that a
lot of recipe sites block at the CDN/bot-protection level (Cloudflare, Akamai and similar), no
matter what headers the request carries -- a real non-2xx status was coming back, just always
reported with the same message.

- `server/recipePage.ts` now `console.error`s the real status code and host for every failure
  (so it shows in Vercel's logs), and gives each failure reason its own message instead of
  lumping them all into "blocked": 401/403 is still "blocked", 404 is "wasn't found", 429 is
  "asking us to slow down", 5xx is "having trouble", anything else names its status code. A DNS
  lookup that itself throws (previously an uncaught error reported as a generic "Couldn't read
  that page") now gets its own "Couldn't find that site" message and its own log line, kept
  separate from "Use a public recipe link..." (which stays for the actual unsafe-URL cases:
  bad protocol, localhost, a resolved address that isn't public).
- New fallback: `server/jinaReader.ts` asks the free, no-key `https://r.jina.ai/<url>` reader
  service to fetch the page instead, from its own infrastructure, whenever the direct fetch
  fails or succeeds with no schema.org `Recipe` JSON-LD. It asks for raw html (`X-Return-Format:
  html`) so the existing JSON-LD parser still works; if a site ignores that and Jina simplifies
  it to text/markdown anyway, that text goes through `splitRecipeText` -- the same parser Paste
  text uses -- instead.
- `api/import-recipe.ts` wires the fallback in: a URL our own safety checks already refused never
  reaches Jina (no point routing a disallowed address through someone else); otherwise, if both
  attempts come up empty, the direct fetch's own specific error message wins over a blanket
  "No recipe found" whenever there was one to show.
- The function keeps its 20-second Vercel limit in mind: the direct attempt still has its
  original 10-second budget, and the Jina attempt gets its own 7-second one on top of that,
  rather than reusing the same clock.
- Tests: `server/recipePage.test.ts` covers every status message and the DNS-failure message;
  `server/jinaReader.test.ts` covers both formats and its own failures, with the network mocked;
  `server/import.test.ts` covers the two fallback paths end to end (blocked → Jina html, no
  JSON-LD → Jina text), that both failing surfaces the direct error, and that an unsafe URL never
  calls Jina at all.
- No live changes, no new migration. Not deployed by this fix -- the next push to `main` carries
  it live (`docs/DEPLOY.md`).

## Applied migrations

- `20261215000000_households_members.sql`: households, members, RLS, `sign_in_roster()`.
  Applied, RLS test passed, and the family has been added with `scripts/members.mjs`.
- `20261215010000_items_and_stores.sql`: items, categories, stores, store_aisles; 161 starter
  items seeded. Applied.
- `20261215020000_recipes.sql`: recipes, recipe_ingredients, ratings. Applied.
- `20261215030000_recipe_import.sql`: adds source, image and total-minutes fields to recipes.
  Applied.
- `20261216000000_weekly_plan.sql`: `members.tries_cooking`, `set_meals`, `plan_entries`. Applied.
- `20261217000000_shopping_list.sql`: `list_items`, `ensure_staples()`, `rebuild_recipe_list()`,
  realtime on. Applied.
- `20261218000000_offline_and_pantry.sql`: `pantry`, `set_pantry_status()`, `add_low_to_list()`.
  Applied.
- `20261219000000_hidden_card.sql`: `hidden_card`, its rate limit, `peek()`/`my_card()`/
  `household_cards()`/`mark_card_used()`. Applied. The real card hasn't been hidden yet
  (`scripts/members.mjs hide-card`, run whenever Jake's ready).
- `20261220000000_free_helpers.sql`: `recipe_stats`, `preferences`, `ai_drafts`,
  `save_ai_recipe()`. Applied.

## Step 09 handoff

No new migration this step -- everything here is app code, config, or docs.

- [x] Keep-alive: `api/keep-alive.ts` calls `sign_in_roster()` with the publishable key (it's
  already open to `anon`, same as the sign-in screen). `vercel.json` adds a daily Vercel cron
  (13:00 UTC) that hits it, and `vite.config.ts` serves it in dev the same way import-recipe is.
- [x] Change my PIN: a new section on Settings, right under Likes & dislikes. Re-checks the
  current PIN with a real sign-in call before saving the new one (so the person at the keypad
  has to actually know it), enforces the same 4-to-6-digit/6-for-admins rule as
  `scripts/members.mjs` (`pinRuleError()` in `src/lib/pin.ts`, shared and tested), and shows the
  same friendly errors as the sign-in screen.
- [x] How it works: `src/components/HowItWorksSheet.tsx`, mounted once in `AppLayout` so it
  covers every authenticated screen. Shown the first time each member's `localStorage` doesn't
  have their flag set (`src/lib/howItWorks.ts`), never again after "Got it" on that device.
- [x] Local Lighthouse (accessibility, phone-size) plus an axe-core pass across every signed-in
  screen caught two real bugs, now fixed: the sign-in screen had no `<main>` landmark (it sits
  outside `AppLayout`, which is where the rest of the app gets one), and Pantry's "Tap a chip…"
  hint used `text-ink-2` in `TabHeader`'s overlap zone, where `TabHeader.tsx` already notes ink-2
  fails 4.5:1 against every band color. Re-ran clean after both fixes; the live site still needs
  its own Lighthouse run post-deploy (`docs/RUNBOOK.md` → Launch).
- [x] Empty states: RecipeDetail's "No ingredients yet." and "No steps yet." now say to edit the
  recipe to add some. Everything else already said what to do next from earlier steps' reviews.
- [x] `docs/TRIAL.md`: the two-week log template, for Jake to fill in by hand.
- [x] Claude Code review and local screenshot checks at both phone sizes (`npm run shots`),
  including the how-it-works sheet and the change-PIN flow.
- [ ] Codex review
- [ ] Deploy, then run through `docs/RUNBOOK.md` → Launch (confirm the cron, turn on GitHub
  secret scanning, run Lighthouse against the live site, add the app to every phone, change
  everyone's PIN off the one `members.mjs add` set, then mark this row "Launched" with today's
  date and the trial end date two weeks out).
- Picked: Change my PIN lives inline on Settings, not a separate screen or its own keypad --
  there's no modal/keypad component shared outside SignIn.tsx yet, and three plain number fields
  are simple enough for the family. The how-it-works sheet is scoped to the member, not the
  device, since more than one person signs in on the same phone.
- No live changes.

## Step 08 handoff

- [x] Recipe memory: `recipe_stats` (a `security_invoker` view over `plan_entries` and
  `ratings`, so it only ever shows what the caller's own RLS already lets them see) gives
  times made, last made and the family's score. Recipes gets a "Haven't had in a while" chip
  (score above 0, not made in 21+ days) alongside Make again, New and AI drafts, and cards now
  read "Made 4 times, last on Nov 30".
- [x] Suggest a week: `src/lib/suggestWeek.ts`, a pure function with a seeded PRNG (so a tie
  breaks the same way for the same seed) implementing all six rules from the prompt, tests for
  each one plus a determinism check. This Week gets a **Suggest a week** button (cooks and
  admins only, same gate as the rest of the plan) that fills only the still-blank nights, and a
  per-row **Re-roll** on an ordinary recipe night (not a try-it night, not already cooked).
- [x] Copy-paste AI helper: `src/lib/ai/provider.ts` (the `AiProvider` interface),
  `copyPaste.ts` (the only implementation -- fills `prompts/ai/*.md`, imported `?raw`, and
  pulls the first JSON object out of a messy pasted answer before validating), and
  `schemas.ts` (zod, lenient on everything but title/ingredients/steps). Ask screen: pick a
  job, fill its one field if it has one, Copy prompt / Open Claude, paste the answer back,
  Check answer, then Accept or Dismiss. "Plan my week" is hidden from helpers, same reasoning
  as the rest of the plan.
- [x] Preferences: a small `preferences` table (likes, dislikes, notes per member) and a
  "Likes & dislikes" section on Settings, each person editing their own -- not spelled out in
  the step prompt, but the templates' `{{likes}}`/`{{dislikes}}` need it from somewhere, and
  `docs/PLAN.md`'s data model already named the table.
- [x] New migration adds `recipe_stats`, `preferences` (RLS like `ratings`: self-only write,
  household-wide read), `ai_drafts` (kind, pasted answer, parsed JSON, status, created_by --
  guarded the same way `recipes.created_by` is) and `save_ai_recipe()`, the one write path
  that turns an accepted draft into a real recipe, always `source 'ai'`, `status 'draft'`.
- [x] Claude Code review and local screenshot checks at both phone sizes (`npm run shots`),
  including the new Suggest a week button and the full Ask job -> prompt -> paste -> draft ->
  Accept flow.
- [ ] Codex review
- [ ] After 07b, apply `supabase/migrations/20261220000000_free_helpers.sql` and run
  `supabase/tests/free_helpers_rls_test.sql`. Neither has been run anywhere yet (no local
  Postgres/PGlite in this environment) -- read it over once more before running it live.
- Picked: accepting a plan draft fills only the week's still-blank nights with a fresh
  ai/draft-status recipe and never promotes a draft back to active; This Week's own pickers
  still only ever offer active recipes, same as before step 08. An accepted recipe's
  ingredient lines match existing items the same way the recipe form does
  (`parseBulkLines`/`findItem`); an unmatched line just saves unmatched, no "add a new item"
  step, so Accept stays one tap. Re-roll only covers an ordinary recipe night, to keep its
  rules simple -- a try-it night is still changed through the day editor.
- No live changes.

## Step 07b handoff

- [x] One spot, one card. The hiding spot lives only in the database (`hidden_card`, RLS on, no
  grants to `authenticated` or `anon` at all) and is never in code, tests, seeds or this file --
  the app only ever asks `peek(kind, id)` "anything here?" and gets back `found`, `yours` or
  `nothing`.
- [x] Long-press (2 seconds, no visible progress) on a pantry tile, a recipe card or a This Week
  meal row calls `peek()`; a short tap still does whatever it always did (`src/lib/longPress.ts`,
  tested). `found` shows a dimmed overlay with the saffron ticket, "Claim it", then "It's yours,
  &lt;name&gt;" -- never a hint about where it was. `yours` and `nothing` do nothing at all.
- [x] Settings → Cards: the holder sees their own ticket ("Found by &lt;name&gt; · &lt;date&gt;",
  a red "USED · &lt;date&gt;" stamp once used); admins also see "Cards in the house" with Mark
  used. The section stays hidden entirely when there's nothing to show.
- [x] New migration adds `hidden_card` and a small per-member rate-limit counter (30 peeks a
  minute), plus `peek()`, `my_card()`, `household_cards()` (admins only) and `mark_card_used()`
  (admins only) -- all `security definer`, none of them ever return `target_kind`/`target_id` to
  the app.
- [x] `scripts/members.mjs hide-card <pantry_item|recipe|plan_entry> "<name, title, or date>"`
  looks up the row, clears any earlier find/use, and prints only "Hidden."
- [x] Claude Code review and local screenshot checks at both phone sizes (`npm run shots`),
  including the full find → claim → Settings → Mark used flow against a fixture-only fake spot.
- [ ] Codex review
- [ ] After 07, apply `supabase/migrations/20261219000000_hidden_card.sql` and run
  `supabase/tests/hidden_card_test.sql` (every id in it is made up). Then, whenever ready, hide
  the real card with `scripts/members.mjs hide-card` (see `docs/RUNBOOK.md`) -- not part of this
  migration, and never run from this repo.
- Picked: the rate limit is a plain counter table with a one-minute rolling window, checked inside
  `peek()` itself, rather than anything at the API layer -- simplest thing that stops a sweep of
  every tile. `mark_card_used()` and `household_cards()` return the same narrow shape (who, when,
  used or not) so Settings can reuse one type for both.
- No live changes.

## Step 07 handoff

- [x] Offline list: every successful load of the week's list caches it (and everything List needs
  to render it) in IndexedDB (`src/lib/offlineList.ts`, `idb-keyval`); a failed load falls back to
  that cache, so List and Shop mode still work with no signal in the store. Checking a line off
  while offline -- or while a live request just fails -- queues it instead of saving
  (`src/lib/offlineQueue.ts`), and a banner says how many are waiting. The browser's `online`
  event (or a leftover queue found when the screen opens) replays the queue in order, then
  reloads the list; a failure partway through leaves the rest queued for next time.
- [x] Pantry: a real Pantry tab -- staples first, then any other tracked item, grouped by
  category, as chips you tap to cycle Have -> Low -> Out. "Add Low and Out to the list" writes a
  `low` line for this week per item currently Low or Out, with no duplicates on a repeat tap.
  Checking off a list line with an item flips that item's pantry row to Have (a database
  trigger), which is also what keeps a replayed offline check-off right.
- [x] Weekly check: Build list, on the List screen, first shows any staple still marked Have
  ("Still have these?"); "Not anymore" flags one Low with a single tap, "Looks good, build it"
  runs the usual build.
- [x] New migration adds `pantry` with RLS (open to the whole household, same reasoning as
  `list_items`), `set_pantry_status()`, the checked-off-flips-to-Have trigger, and
  `add_low_to_list()`; it also extends the step 06 unique index so a `low` line dedupes the same
  way a staple line does.
- [x] `src/lib/offlineQueue.ts` is pure and has its own tests (add, replay, replay after a
  failure).
- [x] Claude Code review and local screenshot checks at both phone sizes (`npm run shots`),
  plus a one-off Playwright run against a real Chromium (real IndexedDB, real `online`/`offline`
  events) that checks off three lines offline, confirms nothing was sent while offline, then goes
  back online and confirms all three sync.
- [ ] Codex review
- [ ] After 06, apply `supabase/migrations/20261218000000_offline_and_pantry.sql` and run
  `supabase/tests/pantry_rls_test.sql`. This step also adds `supabase/tests/shopping_list_rls_test.sql`
  for step 06's `list_items`, which had no test yet -- run that one right after the step 06
  migration, before this one. Neither migration nor test has been run anywhere yet (no local
  Postgres/PGlite in this environment) -- read them over once more before running them live.
- Picked: the Weekly check only runs from List's Build list, not This Week's -- This Week doesn't
  otherwise load pantry data, and the list is where staples actually live, so this keeps it to one
  place. Pantry has no cook/admin gate, same reasoning as the list itself: everyone in the house
  notices when something's running low. An item with no pantry row yet reads as Have, so the
  first tap on a staple moves it to Low instead of doing nothing.
- No live changes.

## Step 06 handoff

- [x] `src/lib/mergeList.ts` is written and tested (6 cases, matching the spec in
  `prompts/06-shopping-list.md`): same item and unit add; an item whose lines don't share a
  unit keeps every amount, folded into its line's text; a counted unit rounds up only once
  everything's added; an unmatched line never merges, even with another unmatched line for
  the same name.
- [x] Build list (This Week and List) scales each still-to-cook recipe night's ingredients to its
  headcount, hands them to `mergeList`, and replaces the week's `recipe` lines in one transaction
  (`rebuild_recipe_list`). Leftovers, eat out, skip and unplanned nights are skipped, and so is a
  night already marked cooked, per your note.
- [x] List screen: add-an-extra box that matches existing items as you type, a progress bar and
  count, store sections then aisle subheads (color from `categories.color`), a quantity pill,
  who-added-it and who-checked-it avatars, "Have it already" (hides the line from Shop mode
  without buying it), and Build list. Realtime reloads the whole list on any change rather than
  patching one row in -- simpler, and it can't drift from the database.
- [x] Shop mode: one store, unchecked and not-have-it lines only, big tap targets, a Wake Lock
  while it's open (falls back to nothing where the API doesn't exist), an "All in the cart!" card
  when done.
- [x] Staples get a line every week automatically (`ensure_staples`, called whenever List opens);
  removing one for the week is just deleting its line, same as removing an extra.
- [x] Claude Code review and local screenshot checks at both phone sizes (`npm run shots`),
  including a checked line and Shop mode.
- [ ] Codex review
- [ ] After 05, apply `supabase/migrations/20261217000000_shopping_list.sql`. Adds `list_items`
  with RLS (open to every household member, no cook/admin gate -- the list's for whoever's in the
  store), `ensure_staples()` and `rebuild_recipe_list()`, and turns on realtime for the table
  (`replica identity full`, added to `supabase_realtime`). No RLS test yet -- add one before this
  applies.
- Picked: everyone in the household can build the list, check lines off, mark "have it" and add or
  remove a line -- no cook/admin gate, since the list is for whoever's actually in the store
  (same reasoning as the plan's open blank-skeleton insert). Tapping to check a line, not swiping:
  simpler, and there's no swipe gesture anywhere else in the app yet. Shop mode lives inside the
  List screen (no separate route): one less thing to wire up, and leaving it is just a button.
- No live changes.

## Step 05 handoff

- [x] This Week fills a week's rows on open (one blank row per day, or the set meal's rotation
  pick), lets a cook or admin plan each day (recipe/leftovers/eat out/skip, cook, headcount,
  try-it night with a backup cook), and lets the night's own cook mark it cooked even if they're
  a helper. Marking tonight cooked offers to turn tomorrow into leftovers if the recipe makes
  them and tomorrow's still unplanned.
- [x] Settings → Set meals (cooks and admins) and Settings → Members (admins only, the
  `tries_cooking` switch).
- [x] Claude Code review and local screenshot checks at both phone sizes (`npm run shots`)
- [x] Claude Code review-fix round: see the changelog. No live changes.
- [ ] Codex review
- [ ] After 04, apply `supabase/migrations/20261216000000_weekly_plan.sql` and run
  `supabase/tests/weekly_plan_rls_test.sql`. Adds `members.tries_cooking`, `set_meals` and
  `plan_entries`. Creating a day's row is open to anyone in the household, but only a genuinely
  blank one (no cook, no try-it, not cooked) -- a cook or admin can insert anything. Changing a
  planned day is gated to cooks and admins, except a narrow exception that lets the night's own
  cook (including a try-it helper) set `cooked_at` on their own row. Neither migration nor test
  has been run anywhere yet (no local Postgres/PGlite in this environment) -- read it over once
  more before running it live.
- Picked: "My nights" is a toggle on the same screen, not a separate route. The day's edit form is
  an inline expanding card, not a modal, since there's no modal component yet and this is simpler
  for the family. Try-it rows reuse `bg-tint-ask` (lilac) since DESIGN.md names the tint but no
  token exists for it outside the Ask tab.
- No live changes.

## Step 04 handoff

- [x] Recipes → Import link uses the same handler in Vite dev and Vercel. The reader handles graphs,
  sections, entities, yields, images and ISO times. Paste text splits ingredients from directions.
- [x] The phone checks send the soup fixture through the Vite route, review, save and scaling.
  Membership, the remote page, photo and database are faked. Screenshots 21–24 cover both sizes.
- [x] Claude Code review and follow-up fixes
- [ ] UI review
- [ ] After 03, apply `supabase/migrations/20261215030000_recipe_import.sql` and run
  `supabase/tests/recipe_import_test.sql`. The new RPC saves source, image and total time in the same
  transaction as the recipe. Edits keep them. The test passed locally in PGlite.
- No live changes. The step 04 migration is required for manual saves as well as imports.

## Step 03 handoff

- [x] Claude Code review and local screenshot checks at both phone sizes
- [x] Codex review and local PGlite run of migrations 01 through 03 and the recipe RLS test
- [ ] Apply `supabase/migrations/20261215020000_recipes.sql` in the SQL editor (after step 02's migration)
- [ ] Run `supabase/tests/recipes_rls_test.sql` there. It rolls back its test data.
- `households.default_headcount` already existed (default 8, from step 01), so no change was needed there.
- Add, edit and import review parse new lines and keep raw text. Existing lines keep their
  stored amounts and matches. Names, aliases and plurals use `findItem`. Cooks and admins choose
  a category once per new item or keep it unmatched. Helpers can match existing items and save
  unmatched lines. Only matched quantities scale.
- Picked: recipes and their ingredient lines can be added and edited by anyone in the household (no
  cook/admin gate, since the plan has everyone contributing recipe ideas); only ratings are gated to
  the member they belong to.
- The recipe form now calls `save_recipe_with_items()`, which wraps `save_recipe()` (recipe fields plus ingredient lines, in a
  single transaction). The RPC derives the household from the session. A trigger sets the author
  on insert and preserves it on edit. Members credited on recipes must stay in the members table.

## Step 02 handoff

- [ ] Apply `supabase/migrations/20261215010000_items_and_stores.sql` in the SQL editor
- [ ] Run `supabase/tests/items_rls_test.sql` there. It rolls back its test data.
- [ ] Run `node --env-file=.env.local scripts/seed-items.mjs` for the single household.
  Reruns skip existing names, including case differences, and keep edits.

Phone screenshots use a fake API. The live project is unchanged.

## Setup checklist

- [x] Run `20261215000000_households_members.sql` and `supabase/tests/rls_test.sql` (`docs/RUNBOOK.md`)
- [x] Fill in `.env.local` and add the family with `scripts/members.mjs`
- [x] Turn off public sign-ups in Supabase Auth settings (done December 14)
- [ ] First deploy to Vercel (`docs/DEPLOY.md`)
- [ ] Turn on GitHub secret scanning for the repo

## Notes

- Live site: not deployed yet.
