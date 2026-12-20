import { z } from 'zod'
import { webUrl } from './importDraft'
import { parseBulkLines } from './recipeLines'
import type { Item } from './data/items'
import type { RecipeIngredientFields } from './data/recipes'

const lines = z.array(z.string().trim().min(1)).min(1)

// supabase/seed/recipes.json's shape. Unlike a pasted AI answer (recipeDraftSchema), this is
// Jake's own curated file, so a bad field fails loudly instead of being coerced to a default.
export const seedRecipeSchema = z.object({
  title: z.string().trim().min(1),
  servings: z.int().min(1).max(50),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  makes_leftovers: z.boolean(),
  total_minutes: z.int().positive().max(2147483647).nullable().optional(),
  tags: z.array(z.string().trim().min(1)),
  ingredients: lines,
  steps: lines,
  notes: z.string().trim().nullable().optional(),
  source_url: webUrl.nullable().optional(),
})
export type SeedRecipe = z.infer<typeof seedRecipeSchema>

export const seedRecipesFile = z.array(seedRecipeSchema).min(1)

// A title already in the household (case-insensitive) is skipped, not duplicated, so the file
// is safe to rerun after Jake adds more recipes to it.
export function partitionNewRecipes(recipes: SeedRecipe[], existingTitles: string[]) {
  const existing = new Set(existingTitles.map((t) => t.toLowerCase()))
  const toAdd: SeedRecipe[] = []
  const skipped: string[] = []
  for (const recipe of recipes) {
    if (existing.has(recipe.title.toLowerCase())) skipped.push(recipe.title)
    else toAdd.push(recipe)
  }
  return { toAdd, skipped }
}

// Parses and matches ingredient lines the same way the recipe form does (parseBulkLines); never
// creates a new item, so an unmatched line comes back for Jake to add in Settings > Items or
// fix the match by hand.
export function ingredientLinesFor(ingredients: string[], items: Item[]) {
  const draftLines = parseBulkLines(ingredients.join('\n'), items)
  const lines: RecipeIngredientFields[] = draftLines.map(({ raw_text, qty, unit, note, item_id, optional }) => ({
    raw_text,
    qty,
    unit,
    note,
    item_id,
    optional,
  }))
  const unmatched = draftLines.filter((line) => !line.item_id).map((line) => line.raw_text)
  return { lines, unmatched }
}
