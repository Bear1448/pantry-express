import { parseBulkLines } from '../recipeLines'
import { todayKey, weekStartKey } from '../week'
import type { PlanDraft, RecipeDraft } from '../ai/schemas'
import { loadItems, type Item } from './items'
import { loadWeek, savePlanEntry } from './plan'
import { saveAiRecipeDraft } from './recipes'

// Ingredient lines go through the same parser and item matcher the recipe form uses
// (parseBulkLines); an ingredient that doesn't match an existing item is saved unmatched,
// same as any hand-typed recipe -- no "add a new item" step here, to keep Accept a single tap.
async function saveDraftRecipe(items: Item[], draft: RecipeDraft) {
  const lines = parseBulkLines(draft.ingredients.join('\n'), items).map(
    ({ raw_text, qty, unit, item_id, note, optional }) => ({ raw_text, qty, unit, item_id, note, optional }),
  )
  return saveAiRecipeDraft(
    {
      title: draft.title,
      servings: draft.servings,
      difficulty: draft.difficulty,
      makes_leftovers: draft.makes_leftovers,
      tags: draft.tags,
      steps: draft.steps,
      notes: draft.notes,
      total_minutes: draft.total_minutes,
    },
    lines,
  )
}

export async function acceptRecipeDraft(draft: RecipeDraft) {
  return saveDraftRecipe(await loadItems(), draft)
}

// A plan draft always answers for the open nights of the week the Ask screen built its
// prompt for -- today's week. Fills only the nights still blank (same reasoning as
// suggestWeek's rule 1): a night someone already planned since copying the prompt is left
// alone rather than overwritten.
export async function acceptPlanDraft(draft: PlanDraft) {
  const items = await loadItems()
  const weekStart = weekStartKey(todayKey())
  const entries = await loadWeek(weekStart)
  const filled = []
  for (const night of draft.nights) {
    const entry = entries.find((e) => e.date === night.date)
    if (!entry || entry.kind !== null) continue
    const recipe = await saveDraftRecipe(items, night.recipe)
    filled.push(await savePlanEntry(entry.id, { kind: 'recipe', recipe_id: recipe.id }))
  }
  return filled
}
