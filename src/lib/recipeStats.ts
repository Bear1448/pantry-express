import { shiftDateKey } from './week'

export interface RecipeStats {
  score: number
  lastMade: string | null
}

const STALE_DAYS = 21

// Shared by the Recipes screen's filter chip and suggestWeek's rule 2: a recipe the family
// still likes (ever rated up more than down) but hasn't had in three weeks or more.
export function isHaventHadInAWhile(recipe: RecipeStats, today: string): boolean {
  if (recipe.score <= 0) return false
  return recipe.lastMade === null || recipe.lastMade <= shiftDateKey(today, -STALE_DAYS)
}
