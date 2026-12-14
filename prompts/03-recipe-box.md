# Step 03: Recipe box

Read `AGENTS.md`, `docs/PLAN.md` and `docs/STATUS.md`. Branch: `step-03-recipes`.

Goal: add, view, edit, rate and scale recipes by hand. Import from links is step 04.

## Database

New migration with RLS like the others.

- `recipes`: title, source (`url` / `manual` / `ai`), source_url, servings, steps `jsonb` (array of strings),
  tags `text[]`, difficulty (`easy` / `medium` / `hard`), makes_leftovers boolean, image_url, notes,
  status (`draft` / `active` / `retired`), created_by.
- `recipe_ingredients`: recipe_id, sort_order, raw_text, qty `numeric` (nullable), unit (nullable),
  item_id (nullable until matched), note ("chopped"), optional boolean.
- `ratings`: recipe_id, member_id, score (`-1` or `1`), note, cooked_on date. One rating per member per cooked_on.

## Hand-written piece: `src/lib/ingredientLine.ts` (Jake)

Don't implement it. Write the types, the signature, a `// TODO(jake): ...` stub that throws, and these cases in
`ingredientLine.test.ts` inside `describe.skip`:

| Input | qty | unit | name | note |
| --- | --- | --- | --- | --- |
| `2 cups chopped onion` | 2 | cup | onion | chopped |
| `1 1/2 tsp salt` | 1.5 | tsp | salt | |
| `½ cup sugar` | 0.5 | cup | sugar | |
| `1 (14 oz) can diced tomatoes` | 1 | can | diced tomatoes | 14 oz |
| `3-4 cloves garlic, minced` | 4 | clove | garlic | minced |
| `2 large eggs` | 2 | | eggs | large |
| `1 lb ground beef` | 1 | lb | ground beef | |
| `salt and pepper to taste` | | | salt and pepper | to taste |

Until Jake's version lands, the form saves lines with only `raw_text` and lets you pick the item by hand.
Say clearly at the end that the step is waiting on this piece.

## Code you do write

- `src/lib/scale.ts`: scale a quantity by `headcount / servings` and show it as a friendly fraction
  (0.333 → "1/3", 2.5 → "2 1/2"); counted things round up (2.5 eggs → 3). Tests.
- `src/lib/data/recipes.ts`: typed helpers.

## Screens

- **Recipes:** search, tag chips, filters (Make again: rated up; New: never cooked; AI drafts). Cards show
  title, difficulty, times made later (step 08 fills that in).
- **Recipe:** ingredients with a servings stepper (defaults to the household headcount), steps, notes,
  thumbs up or down with an optional note, Edit.
- **Add / edit:** title, servings, difficulty, makes leftovers, tags, ingredients pasted one per line (each line
  shows its parsed item once the parser exists; unknown items ask for a category once and get added to `items`),
  steps one per line, notes.

## Done when

Build and tests pass (skipped parser tests are fine); a recipe for 4 shows correct amounts at 8; ratings save;
STATUS and CHANGELOG updated; commits suggested.
