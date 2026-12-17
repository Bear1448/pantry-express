import { supabase } from '../supabase'
import { pickRotationRecipe, todayKey, weekDates } from '../week'
import { loadRecipes } from './recipes'
import { loadMembers } from './members'

export type PlanKind = 'recipe' | 'leftovers' | 'eat_out' | 'skip'

export interface PlanEntryFields {
  date: string
  kind: PlanKind | null
  recipe_id: string | null
  cook_id: string | null
  try_it: boolean
  backup_cook_id: string | null
  headcount: number
}
export type PlanEntry = PlanEntryFields & { id: string; week_start: string; cooked_at: string | null }

export interface SetMealFields {
  weekday: number
  label: string
  recipe_ids: string[]
  active: boolean
}
export type SetMeal = SetMealFields & { id: string }

const planColumns = 'id,week_start,date,kind,recipe_id,cook_id,try_it,backup_cook_id,headcount,cooked_at'
const setMealColumns = 'id,weekday,label,recipe_ids,active'

export async function loadWeek(weekStart: string) {
  const { data } = await supabase
    .from('plan_entries')
    .select(planColumns)
    .eq('week_start', weekStart)
    .order('date')
    .returns<PlanEntry[]>()
    .throwOnError()
  return data
}

export async function loadSetMeals() {
  const { data } = await supabase
    .from('set_meals')
    .select(setMealColumns)
    .order('weekday')
    .returns<SetMeal[]>()
    .throwOnError()
  return data
}

// Last date each recipe was actually planned (kind 'recipe') before this week, whether or not
// anyone tapped Mark cooked -- a rotation needs to move on even if cooked_at never gets set.
// Never-planned recipes still get a null entry so pickRotationRecipe can tell "never made" from
// "no data yet".
async function loadLastPlanned(recipeIds: string[], weekStart: string) {
  const lastPlanned = new Map<string, string | null>(recipeIds.map((id) => [id, null]))
  if (recipeIds.length === 0) return lastPlanned
  const { data } = await supabase
    .from('plan_entries')
    .select('recipe_id,date')
    .in('recipe_id', recipeIds)
    .eq('kind', 'recipe')
    .lt('date', weekStart)
    .order('date', { ascending: false })
    .returns<{ recipe_id: string; date: string }[]>()
    .throwOnError()
  // descending order means the first row seen for a recipe is its most recent planned date
  for (const row of data) {
    if (lastPlanned.get(row.recipe_id) === null) lastPlanned.set(row.recipe_id, row.date)
  }
  return lastPlanned
}

// Last date each member had a try-it night before this week, for suggestWeek's rotation --
// same shape and reasoning as loadLastPlanned above, just keyed by cook_id on a try_it row
// instead of recipe_id.
export async function loadLastTriedAt(memberIds: string[], weekStart: string) {
  const lastTried = new Map<string, string | null>(memberIds.map((id) => [id, null]))
  if (memberIds.length === 0) return lastTried
  const { data } = await supabase
    .from('plan_entries')
    .select('cook_id,date')
    .in('cook_id', memberIds)
    .eq('try_it', true)
    .lt('date', weekStart)
    .order('date', { ascending: false })
    .returns<{ cook_id: string; date: string }[]>()
    .throwOnError()
  for (const row of data) {
    if (lastTried.get(row.cook_id) === null) lastTried.set(row.cook_id, row.date)
  }
  return lastTried
}

// A set meal can keep pointing at a recipe that's since been retired or is still an AI draft;
// only an active recipe can actually fill a night.
async function loadActiveRecipeIds(recipeIds: string[]) {
  if (recipeIds.length === 0) return new Set<string>()
  const { data } = await supabase
    .from('recipes')
    .select('id')
    .in('id', recipeIds)
    .eq('status', 'active')
    .returns<{ id: string }[]>()
    .throwOnError()
  return new Set(data.map((r) => r.id))
}

// Creates any missing rows for the week: set-meal days get their rotation's least-recently-made
// recipe, other days start blank. Safe if two phones open the same week at once, since it's
// insert-with-on-conflict-do-nothing followed by a fresh read, never a blind overwrite.
export async function ensureWeek(householdId: string, weekStart: string) {
  const dates = weekDates(weekStart)
  // a week that's entirely history has nothing left to plan; don't create rows nobody ever opened
  if (dates[dates.length - 1] < todayKey()) return loadWeek(weekStart)
  const setMeals = (await loadSetMeals()).filter((m) => m.active)
  const allRecipeIds = [...new Set(setMeals.flatMap((m) => m.recipe_ids))]
  const [lastPlanned, activeIds] = await Promise.all([
    loadLastPlanned(allRecipeIds, weekStart),
    loadActiveRecipeIds(allRecipeIds),
  ])
  const rows = dates.map((date, weekday) => {
    const meal = setMeals.find((m) => m.weekday === weekday)
    const eligibleIds = meal ? meal.recipe_ids.filter((id) => activeIds.has(id)) : []
    const recipeId = eligibleIds.length > 0 ? pickRotationRecipe(eligibleIds, lastPlanned) : null
    return {
      household_id: householdId,
      week_start: weekStart,
      date,
      kind: recipeId ? ('recipe' as const) : null,
      recipe_id: recipeId,
    }
  })
  await supabase
    .from('plan_entries')
    .upsert(rows, { onConflict: 'household_id,date,slot', ignoreDuplicates: true })
    .throwOnError()
  return loadWeek(weekStart)
}

export async function loadWeekPage(householdId: string, weekStart: string) {
  const [entries, recipes, members] = await Promise.all([
    ensureWeek(householdId, weekStart),
    loadRecipes(),
    loadMembers(),
  ])
  return { entries, recipes, members }
}

// Recent dinners, newest first, for the Ask screen's {{recent}} placeholder. Nulls out
// recipe_id in the filter so a leftovers or eat-out night (recipe_id can still be set on a
// leftovers row) is never silently dropped from the list by accident.
export async function loadRecentCookedRecipeIds(sinceDate: string) {
  const { data } = await supabase
    .from('plan_entries')
    .select('recipe_id,date')
    .not('recipe_id', 'is', null)
    .not('cooked_at', 'is', null)
    .gte('date', sinceDate)
    .order('date', { ascending: false })
    .returns<{ recipe_id: string; date: string }[]>()
    .throwOnError()
  return data
}

export async function savePlanEntry(id: string, fields: Partial<PlanEntryFields>) {
  const { data } = await supabase
    .from('plan_entries')
    .update(fields)
    .eq('id', id)
    .select(planColumns)
    .single<PlanEntry>()
    .throwOnError()
  return data
}

export async function markCooked(id: string) {
  const { data } = await supabase
    .from('plan_entries')
    .update({ cooked_at: new Date().toISOString() })
    .eq('id', id)
    .select(planColumns)
    .single<PlanEntry>()
    .throwOnError()
  return data
}

export async function saveSetMeal(household_id: string, fields: SetMealFields, id?: string) {
  const table = supabase.from('set_meals')
  const query = id ? table.update(fields).eq('id', id) : table.insert({ ...fields, household_id })
  const { data } = await query.select(setMealColumns).single<SetMeal>().throwOnError()
  return data
}
