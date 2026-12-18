import { supabase } from '../supabase'
import { loadItems } from './items'

export type RecipeSource = 'url' | 'manual' | 'ai'
export type Difficulty = 'easy' | 'medium' | 'hard'
export type RecipeStatus = 'draft' | 'active' | 'retired'

export interface RecipeFields {
  title: string
  servings: number
  difficulty: Difficulty
  makes_leftovers: boolean
  tags: string[]
  steps: string[]
  notes: string | null
}
export type Recipe = RecipeFields & {
  id: string
  source: RecipeSource
  source_url: string | null
  image_url: string | null
  total_minutes: number | null
  status: RecipeStatus
  created_by: string | null
}

export interface RecipeIngredientFields {
  raw_text: string
  qty: number | null
  unit: string | null
  item_id: string | null
  note: string | null
  optional: boolean
}
export type RecipeIngredient = RecipeIngredientFields & { id: string; recipe_id: string; sort_order: number }

export interface Rating {
  id: string
  recipe_id: string
  member_id: string
  score: 1 | -1
  note: string | null
  cooked_on: string
}

const recipeColumns =
  'id,title,servings,difficulty,makes_leftovers,tags,steps,notes,source,source_url,image_url,total_minutes,status,created_by'
const ingredientColumns = 'id,recipe_id,sort_order,raw_text,qty,unit,item_id,note,optional'
const ratingColumns = 'id,recipe_id,member_id,score,note,cooked_on'

interface RecipeStatsRow {
  recipe_id: string
  times_made: number
  last_made: string | null
  score: number
}

// Retired recipes don't show up in normal browsing at all yet (no step builds that screen);
// drafts (AI answers waiting on Accept) only show through the AI drafts filter. recipe_stats
// (a view, step 08) gives times made, last made and the family's score; itemIds -- every
// ingredient line's matched item, deduped -- feeds suggestWeek's "mostly on hand" rule and
// nothing else, so an unmatched line just leaves the list short.
export async function loadRecipes() {
  const [{ data: recipes }, { data: stats }, { data: ingredients }] = await Promise.all([
    supabase
      .from('recipes')
      .select(recipeColumns)
      .in('status', ['active', 'draft'])
      .order('title')
      .returns<Recipe[]>()
      .throwOnError(),
    supabase.from('recipe_stats').select('recipe_id,times_made,last_made,score').returns<RecipeStatsRow[]>().throwOnError(),
    supabase.from('recipe_ingredients').select('recipe_id,item_id').not('item_id', 'is', null).returns<{ recipe_id: string; item_id: string }[]>().throwOnError(),
  ])
  return recipes.map((recipe) => {
    const recipeStats = stats.find((s) => s.recipe_id === recipe.id)
    const itemIds = [...new Set(ingredients.filter((i) => i.recipe_id === recipe.id).map((i) => i.item_id))]
    return {
      ...recipe,
      timesMade: recipeStats?.times_made ?? 0,
      lastMade: recipeStats?.last_made ?? null,
      score: recipeStats?.score ?? 0,
      itemIds,
    }
  })
}

export async function loadRecipe(id: string) {
  const [{ data: recipe }, { data: ingredients }, { data: ratings }] = await Promise.all([
    supabase.from('recipes').select(recipeColumns).eq('id', id).single<Recipe>().throwOnError(),
    supabase
      .from('recipe_ingredients')
      .select(ingredientColumns)
      .eq('recipe_id', id)
      .order('sort_order')
      .returns<RecipeIngredient[]>()
      .throwOnError(),
    supabase
      .from('ratings')
      .select(ratingColumns)
      .eq('recipe_id', id)
      .order('cooked_on', { ascending: false })
      .returns<Rating[]>()
      .throwOnError(),
  ])
  return { recipe, ingredients, ratings }
}

export async function loadHeadcount(household_id: string) {
  const { data } = await supabase
    .from('households')
    .select('default_headcount')
    .eq('id', household_id)
    .single<{ default_headcount: number }>()
    .throwOnError()
  return data.default_headcount
}

export async function loadRecipePage(id: string, household_id: string) {
  const [{ recipe, ingredients, ratings }, items, headcount] = await Promise.all([
    loadRecipe(id),
    loadItems(),
    loadHeadcount(household_id),
  ])
  return { recipe, ingredients, ratings, items, headcount }
}

// Saves the recipe and replaces its whole ingredient list in one call (see save_recipe_with_items() in
// the migration): household and created_by come from the session, never from the client.
export async function saveRecipe(
  fields: RecipeFields,
  lines: (RecipeIngredientFields & { new_item?: { name: string; category_id: string } })[],
  id?: string,
  imported?: { sourceUrl: string; imageUrl: string | null; totalMinutes: number | null },
) {
  const { data } = await supabase
    .rpc('save_recipe_with_items', {
      p_id: id ?? null,
      p_source_url: imported?.sourceUrl ?? null,
      p_image_url: imported?.imageUrl ?? null,
      p_total_minutes: imported?.totalMinutes ?? null,
      p_title: fields.title,
      p_servings: fields.servings,
      p_difficulty: fields.difficulty,
      p_makes_leftovers: fields.makes_leftovers,
      p_tags: fields.tags,
      p_steps: fields.steps,
      p_notes: fields.notes,
      p_lines: lines,
    })
    .single<Recipe>()
    .throwOnError()
  return data
}

// Accepting an AI draft: save_ai_recipe() (the migration's one write path for this) always
// creates a brand new recipe, source 'ai' and status 'draft' -- it never edits an existing one.
export async function saveAiRecipeDraft(fields: RecipeFields & { total_minutes: number | null }, lines: RecipeIngredientFields[]) {
  const { data } = await supabase
    .rpc('save_ai_recipe', {
      p_title: fields.title,
      p_servings: fields.servings,
      p_difficulty: fields.difficulty,
      p_makes_leftovers: fields.makes_leftovers,
      p_tags: fields.tags,
      p_steps: fields.steps,
      p_notes: fields.notes,
      p_lines: lines,
      p_total_minutes: fields.total_minutes,
    })
    .single<Recipe>()
    .throwOnError()
  return data
}

// The app's "delete": there's no delete grant on recipes, so this calls retire_recipe()
// (sets status 'retired' and clears any uncooked night still pointing at it) instead.
// Cook/admin only -- the database rejects anyone else.
export async function retireRecipe(id: string) {
  await supabase.rpc('retire_recipe', { p_id: id }).throwOnError()
}

export async function rate(
  household_id: string,
  recipe_id: string,
  member_id: string,
  score: 1 | -1,
  note: string | null,
  cooked_on: string,
) {
  const { data } = await supabase
    .from('ratings')
    .upsert({ household_id, recipe_id, member_id, score, note, cooked_on }, { onConflict: 'recipe_id,member_id,cooked_on' })
    .select(ratingColumns)
    .single<Rating>()
    .throwOnError()
  return data
}
