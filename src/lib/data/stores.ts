import { supabase } from '../supabase'

export type Store = { id: string; name: string; sort_order: number }
export type Category = Store & { color: string }
type Aisle = { category_id: string; sort_order: number }

export async function loadStores() {
  const [stores, categories] = await Promise.all([
    supabase
      .from('stores')
      .select('id,name,sort_order')
      .order('sort_order')
      .returns<Store[]>()
      .throwOnError(),
    supabase
      .from('categories')
      .select('id,name,color,sort_order')
      .order('sort_order')
      .returns<Category[]>()
      .throwOnError(),
  ])
  return { stores: stores.data, categories: categories.data }
}

export async function loadAisles(store: string) {
  const { data } = await supabase
    .from('store_aisles')
    .select('category_id,sort_order')
    .eq('store_id', store)
    .order('sort_order')
    .returns<Aisle[]>()
    .throwOnError()
  return data
}

export async function swapAisles(store: string, first: Aisle, second: Aisle) {
  await supabase
    .rpc('swap_aisles', {
      shop: store,
      first_category: first.category_id,
      second_category: second.category_id,
      first_position: first.sort_order,
    })
    .throwOnError()
}
