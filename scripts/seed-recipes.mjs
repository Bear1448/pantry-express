// Adds recipes from supabase/seed/recipes.json in bulk, skipping any title already in the
// household. Needs a TypeScript-aware runner (the parser and matcher it reuses from src/lib/
// import each other without file extensions, which plain Node can't resolve), so run it as:
//   npx tsx --env-file=.env.local scripts/seed-recipes.mjs
import { serviceClient } from './lib.mjs'
import { ingredientLinesFor, partitionNewRecipes, seedRecipesFile } from '../src/lib/seedRecipes.ts'
import recipes from '../supabase/seed/recipes.json' with { type: 'json' }

const parsed = seedRecipesFile.safeParse(recipes)
if (!parsed.success) {
  for (const issue of parsed.error.issues) {
    const [index, ...rest] = issue.path
    const title = typeof index === 'number' ? recipes[index]?.title || `entry ${index + 1}` : 'recipes.json'
    const field = rest.length ? ` (${rest.join('.')})` : ''
    console.error(`${title}: ${issue.message}${field}`)
  }
  process.exit(1)
}

const db = serviceClient()
const { data: households } = await db.from('households').select('id').limit(2).throwOnError()
if (households.length !== 1) throw new Error('Expected exactly one household.')
const household_id = households[0].id

const { data: existing } = await db.from('recipes').select('title').eq('household_id', household_id).throwOnError()
const { toAdd, skipped } = partitionNewRecipes(parsed.data, existing.map((r) => r.title))

const items = []
while (true) {
  const { data } = await db
    .from('items')
    .select('id,name,aliases')
    .eq('household_id', household_id)
    .order('id')
    .range(items.length, items.length + 499)
    .throwOnError()
  items.push(...data)
  if (data.length < 500) break
}

const unmatchedByRecipe = []
for (const recipe of toAdd) {
  const { lines, unmatched } = ingredientLinesFor(recipe.ingredients, items)
  await db
    .rpc('seed_recipe', {
      p_household_id: household_id,
      p_title: recipe.title,
      p_servings: recipe.servings,
      p_difficulty: recipe.difficulty,
      p_makes_leftovers: recipe.makes_leftovers,
      p_total_minutes: recipe.total_minutes ?? null,
      p_tags: recipe.tags,
      p_steps: recipe.steps,
      p_notes: recipe.notes ?? null,
      p_source_url: recipe.source_url ?? null,
      p_lines: lines,
    })
    .throwOnError()
  if (unmatched.length) unmatchedByRecipe.push({ title: recipe.title, unmatched })
}

console.log('Added %d recipe%s, skipped %d (already there).', toAdd.length, toAdd.length === 1 ? '' : 's', skipped.length)
if (unmatchedByRecipe.length) {
  console.log('\nUnmatched ingredient lines (add these in Settings > Items, or fix the match in the app):')
  for (const { title, unmatched } of unmatchedByRecipe) {
    console.log(`  ${title}:`)
    for (const line of unmatched) console.log(`    - ${line}`)
  }
}
