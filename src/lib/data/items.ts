import { supabase } from '../supabase'

export interface ItemFields {
  name: string
  aliases: string[]
  category_id: string
  usual_store_id: string | null
  default_unit: string
  is_staple: boolean
}
export type Item = ItemFields & { id: string }
const columns = 'id,name,aliases,category_id,usual_store_id,default_unit,is_staple'

export async function loadItems() {
  const items: Item[] = []
  const size = 500
  while (true) {
    const { data } = await supabase
      .from('items')
      .select(columns)
      .order('name')
      .order('id')
      .range(items.length, items.length + size - 1)
      .returns<Item[]>()
      .throwOnError()
    items.push(...data)
    if (data.length < size) return items
  }
}

export async function saveItem(household_id: string, fields: ItemFields, id?: string) {
  const table = supabase.from('items')
  const query = id ? table.update(fields).eq('id', id) : table.insert({ ...fields, household_id })
  const { data, error } = await query.select(columns).single<Item>()
  if (error?.code === '23505') {
    const { data: duplicate } = await supabase
      .from('items')
      .select(columns)
      .eq('name_key', fields.name.toLowerCase())
      .single<Item>()
      .throwOnError()
    return { duplicate }
  }
  if (error) throw error
  return { saved: data }
}
