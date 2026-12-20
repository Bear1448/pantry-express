# Import test URLs

Ten popular recipe sites and blog platforms, for `node scripts/try-import.mjs` (with no arguments,
it reads every link below). They cover the big recipe-publisher sites plus the three WordPress
recipe-card plugins `src/lib/recipeHtml.ts` reads when a page has no usable JSON-LD.

Recipe sites move things around and change their anti-bot rules often -- if one of these starts
failing where it used to pass, that's useful information on its own (see `docs/STATUS.md`), not
necessarily a bug. Swap a link for a current one on the same site rather than deleting the row.

| Site | Kind | URL |
| --- | --- | --- |
| Allrecipes | recipe publisher | https://www.allrecipes.com/recipe/10813/best-chocolate-chip-cookies/ |
| Food Network | recipe publisher | https://www.foodnetwork.com/recipes/food-network-kitchen/classic-chicken-parmesan-recipe-2111683 |
| NYT Cooking | recipe publisher | https://cooking.nytimes.com/recipes/1017817-chocolate-chip-cookies |
| Serious Eats | recipe publisher | https://www.seriouseats.com/the-best-chocolate-chip-cookies-recipe |
| Budget Bytes | recipe publisher | https://www.budgetbytes.com/greek-chicken-stew/ |
| Natasha's Kitchen | WP Recipe Maker blog | https://natashaskitchen.com/soft-chocolate-chip-cookies-recipe/ |
| Pinch of Yum | Tasty Recipes blog | https://pinchofyum.com/?p=24125 |
| The Recipe Critic | Mediavine Create blog | https://therecipecritic.com/garlic-butter-chicken/ |
| BBC Good Food | recipe publisher | https://www.bbcgoodfood.com/recipes/chewy-chocolate-chip-cookies |
| Delish | recipe publisher | https://www.delish.com/cooking/recipe-ideas/a50605/chocolate-chip-cookies-recipe/ |
