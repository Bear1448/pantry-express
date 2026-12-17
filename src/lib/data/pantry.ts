import { supabase } from '../supabase'
import { loadItems } from './items'
import { loadStores } from './stores'
import type { ListItem } from './list'

export type PantryStatus = 'have' | 'low' | 'out'

export interface PantryRow {
  id: string
  item_id: string
  status: PantryStatus
  updated_by: string | null
  updated_at: string
}

const columns = 'id,item_id,status,updated_by,updated_at'

export async function loadPantry() {
  const { data } = await supabase.from('pantry').select(columns).returns<PantryRow[]>().throwOnError()
  return data
}

export async function loadPantryPage() {
  const [items, pantry, { categories }] = await Promise.all([loadItems(), loadPantry(), loadStores()])
  return { items, pantry, categories }
}

export async function setPantryStatus(itemId: string, status: PantryStatus) {
  const { data } = await supabase
    .rpc('set_pantry_status', { p_item_id: itemId, p_status: status })
    .single<PantryRow>()
    .throwOnError()
  return data
}

// have -> low -> out -> have. An item with no pantry row yet reads as Have (the common case,
// especially for a staple that's never been touched), so the first tap moves it to Low rather
// than doing nothing.
const CYCLE: Record<PantryStatus, PantryStatus> = { have: 'low', low: 'out', out: 'have' }
export function nextStatus(status: PantryStatus | null): PantryStatus {
  return CYCLE[status ?? 'have']
}

export async function addLowToList(weekStart: string) {
  const { data } = await supabase
    .rpc('add_low_to_list', { p_week_start: weekStart })
    .returns<ListItem[]>()
    .throwOnError()
  return data
}
