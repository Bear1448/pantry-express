import { supabase } from '../supabase'
import { isCounted, scaleQty } from '../scale'
import { loadWeek } from './plan'
import { loadRecipe } from './recipes'
import { loadItems } from './items'

export type ListSource = 'recipe' | 'staple' | 'extra' | 'low'

export interface ListItemFields {
  item_id: string | null
  text: string
  qty: number | null
  unit: string | null
  source: ListSource
  // which night and recipe a line is for; null for staples, extras and low-stock lines,
  // which have no night of their own
  recipe_id: string | null
  plan_date: string | null
  have_it: boolean
}
export type ListItem = ListItemFields & {
  id: string
  added_by: string | null
  checked_by: string | null
  checked_at: string | null
}

const columns = 'id,item_id,text,qty,unit,source,recipe_id,plan_date,have_it,added_by,checked_by,checked_at'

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
    .insert({ week_start: weekStart, source: 'extra', recipe_id: null, plan_date: null, have_it: false, ...fields })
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

// Scales every still-to-cook recipe night's ingredients to its headcount and replaces this
// week's recipe lines in one transaction: one row per night per ingredient, no merging
// across nights or recipes (that's what the List screen's own night-by-night layout wants --
// see mergeList.ts for the older, week-wide merge this step stopped using here). Leftovers,
// eat out, skip and unplanned nights never contribute, and a night already marked cooked is
// skipped too, so rebuilding after cooking doesn't buy that recipe again.
export async function buildRecipeList(weekStart: string) {
  const [entries, items] = await Promise.all([loadWeek(weekStart), loadItems()])
  const nights = entries.filter((e) => e.kind === 'recipe' && e.recipe_id && !e.cooked_at)
  const recipeIds = [...new Set(nights.map((n) => n.recipe_id as string))]
  const loaded = await Promise.all(recipeIds.map((id) => loadRecipe(id)))
  const byRecipeId = new Map(loaded.map(({ recipe, ingredients }) => [recipe.id, { recipe, ingredients }]))
  const itemName = new Map(items.map((i) => [i.id, i.name]))

  const lines = nights.flatMap((night) => {
    const found = byRecipeId.get(night.recipe_id as string)
    if (!found) return []
    const { recipe, ingredients } = found
    return ingredients.map((ing) => ({
      item_id: ing.item_id,
      // the matched item's catalog name, not the raw recipe text -- an unmatched line still
      // falls back to its raw_text, same as before
      text: ing.item_id ? (itemName.get(ing.item_id) ?? ing.raw_text) : ing.raw_text,
      qty: ing.qty == null ? null : scaleQty(ing.qty, recipe.servings, night.headcount, isCounted(ing.unit)),
      unit: ing.unit,
      recipe_id: night.recipe_id as string,
      plan_date: night.date,
    }))
  })

  const { data } = await supabase
    .rpc('rebuild_recipe_list', { p_week_start: weekStart, p_lines: lines })
    .returns<ListItem[]>()
    .throwOnError()
  if (!data) throw new Error("Couldn't build the list.")
  return data
}
