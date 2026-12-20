import { supabase } from '../supabase'
import { isCounted, scaleQty } from '../scale'
import { mergeList, type DateAmount, type IngredientLine } from '../mergeList'
import { loadWeek } from './plan'
import { loadRecipe } from './recipes'

export type { DateAmount }
export type ListSource = 'recipe' | 'staple' | 'extra' | 'low'

export interface ListItemFields {
  item_id: string | null
  text: string
  qty: number | null
  unit: string | null
  store_id: string | null
  source: ListSource
  from_recipe_ids: string[]
  have_it: boolean
  // the earliest night a recipe line is needed for (rebuild_recipe_list works this out from
  // by_date); null for staples, extras and low-stock lines, which have no night of their own.
  needed_on: string | null
  by_date: DateAmount[]
}
export type ListItem = ListItemFields & {
  id: string
  added_by: string | null
  checked_by: string | null
  checked_at: string | null
}

const columns =
  'id,item_id,text,qty,unit,store_id,source,from_recipe_ids,have_it,needed_on,by_date,added_by,checked_by,checked_at'

export async function loadList(weekStart: string) {
  const { data } = await supabase
    .from('list_items')
    .select(columns)
    .eq('week_start', weekStart)
    .order('text')
    .returns<ListItem[]>()
    .throwOnError()
  // throwOnError() only throws when the query reports an error; a request that comes back
  // with neither rows nor an error (seen in practice on a flaky connection) left this
  // resolving with undefined, which crashed the screen downstream instead of showing its
  // normal error card -- fail loudly here instead of passing bad data on.
  if (!data) throw new Error("Couldn't load the list.")
  return data
}

// Every staple gets a line for the week unless someone's already removed it; safe to call
// every time the screen opens, since the migration's partial unique index turns a repeat
// into a no-op.
export async function ensureStaples(weekStart: string) {
  await supabase.rpc('ensure_staples', { p_week_start: weekStart }).throwOnError()
}

export async function loadListPage(weekStart: string) {
  await ensureStaples(weekStart)
  return loadList(weekStart)
}

export async function addExtra(
  weekStart: string,
  fields: { item_id: string | null; text: string; qty: number | null; unit: string | null },
) {
  const { data } = await supabase
    .from('list_items')
    .insert({ week_start: weekStart, source: 'extra', from_recipe_ids: [], have_it: false, ...fields })
    .select(columns)
    .single<ListItem>()
    .throwOnError()
  return data
}

export async function setChecked(id: string, checked: boolean) {
  const { data } = await supabase
    .from('list_items')
    .update({ checked_at: checked ? new Date().toISOString() : null })
    .eq('id', id)
    .select(columns)
    .single<ListItem>()
    .throwOnError()
  return data
}

export async function setHaveIt(id: string, have_it: boolean) {
  const { data } = await supabase
    .from('list_items')
    .update({ have_it })
    .eq('id', id)
    .select(columns)
    .single<ListItem>()
    .throwOnError()
  return data
}

export async function removeLine(id: string) {
  await supabase.from('list_items').delete().eq('id', id).throwOnError()
}

// Tells the caller to reload the week's list on any change -- another phone's check-off,
// add, or build -- rather than trying to patch one row in from a realtime payload, which is
// simpler and can't drift from what's actually in the database.
export function subscribeToList(weekStart: string, onChange: () => void) {
  const channel = supabase
    .channel(`list-items-${weekStart}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'list_items', filter: `week_start=eq.${weekStart}` },
      onChange,
    )
    .subscribe()
  return () => void supabase.removeChannel(channel)
}

// Scales every still-to-cook recipe night's ingredients to its headcount, merges them
// (mergeList.ts), and replaces this week's recipe lines in one transaction. Leftovers,
// eat out, skip and unplanned nights never contribute, and a night already marked cooked
// is skipped too, so rebuilding after cooking doesn't buy that recipe again.
export async function buildRecipeList(weekStart: string) {
  const entries = await loadWeek(weekStart)
  const nights = entries.filter((e) => e.kind === 'recipe' && e.recipe_id && !e.cooked_at)
  const recipeIds = [...new Set(nights.map((n) => n.recipe_id as string))]
  const loaded = await Promise.all(recipeIds.map((id) => loadRecipe(id)))
  const byRecipeId = new Map(loaded.map(({ recipe, ingredients }) => [recipe.id, { recipe, ingredients }]))

  const lines: IngredientLine[] = nights.flatMap((night) => {
    const found = byRecipeId.get(night.recipe_id as string)
    if (!found) return []
    const { recipe, ingredients } = found
    return ingredients.map((ing) => ({
      item_id: ing.item_id,
      name: ing.raw_text,
      qty: ing.qty == null ? null : scaleQty(ing.qty, recipe.servings, night.headcount, isCounted(ing.unit)),
      unit: ing.unit,
      recipe_id: night.recipe_id as string,
      date: night.date,
    }))
  })

  const merged = mergeList(lines)
  const { data } = await supabase
    .rpc('rebuild_recipe_list', {
      p_week_start: weekStart,
      p_lines: merged.map(({ item_id, text, qty, unit, from_recipe_ids, by_date }) => ({
        item_id,
        text,
        qty,
        unit,
        from_recipe_ids,
        by_date: by_date ?? [],
      })),
    })
    .returns<ListItem[]>()
    .throwOnError()
  if (!data) throw new Error("Couldn't build the list.")
  return data
}
