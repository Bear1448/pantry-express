# Step 04: Import from a link

Read `AGENTS.md`, `docs/PLAN.md` (Recipe import) and `docs/STATUS.md`. Branch: `step-04-import`.

Goal: paste a recipe URL, get a filled-in recipe to review and save. No AI.

## `api/import-recipe.ts` (Vercel function)

- POST `{ url }`. Only signed-in members: verify the bearer token with Supabase (`auth.getUser`) and
  refuse anyone without a `members` row.
- Only `http(s)` URLs to public hosts: refuse localhost, private and link-local IP ranges, and anything that
  resolves to them. Follow at most 3 redirects, checking each hop. 10 second timeout, 2 MB cap.
- Pass the HTML to `readRecipeJsonLd()` (Jake's piece below), then return a normalized draft:
  title, servings, ingredient lines (raw text), steps, total minutes, image URL, source URL.
- Errors come back as short reasons the app can show: "That site blocked us. Try pasting the recipe text."

## Hand-written piece: `src/lib/jsonld.ts` (Jake)

Don't implement it. Write the types, the signature, a `// TODO(jake): ...` stub, and skipped tests that cover:

- a plain `Recipe` object in one `<script type="application/ld+json">`
- the recipe inside an `@graph` array next to `WebPage` and `Person` nodes
- `@type` as an array (`["Recipe", "NewsArticle"]`)
- `recipeInstructions` as strings, as `HowToStep` objects, and as `HowToSection`s holding steps
- `recipeYield` as `"4"`, `"4 servings"` and `["4", "4 servings"]`
- `totalTime: "PT1H20M"` → 80 minutes
- `image` as a string, an array, and an `ImageObject`
- a page with two ld+json blocks where only the second is a recipe
- a page with no recipe → `null`

Fixtures go in `src/lib/__fixtures__/` as small hand-written HTML files. Never copy pages from real sites.

## Screens

- **Recipes → Import link:** URL field, Import button, a loading state that can be cancelled.
- **Review:** the draft in the same form as Add / edit from step 03, with a banner "Check this over, then save".
  Source URL kept.
- **Paste text instead:** a big text box; lines under headings like "Ingredients" and "Directions" or
  "Instructions" split into the two lists (write and test this splitter yourself, `src/lib/splitRecipeText.ts`).

## Done when

Build and tests pass; a hand-written fixture page imports end to end in dev; blocked hosts are refused
(tests for the URL checks); STATUS and CHANGELOG updated; commits suggested; the step says it waits on Jake's reader.
