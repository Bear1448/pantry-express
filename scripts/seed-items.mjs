import { serviceClient } from './lib.mjs'
import items from '../supabase/seed/items.json' with { type: 'json' }

const db = serviceClient()
const { data: households } = await db.from('households').select('id').limit(2).throwOnError()
if (households.length !== 1) throw new Error('Expected exactly one household.')
const household_id = households[0].id
const { data: categories } = await db
  .from('categories')
  .select('id,name')
  .eq('household_id', household_id)
  .throwOnError()

const rows = items.map(({ category, ...item }) => {
  const match = categories.find((c) => c.name === category)
  if (!match) throw new Error('Missing category: ' + category)
  return { ...item, household_id, category_id: match.id }
})

const { data } = await db
  .from('items')
  .upsert(rows, {
    onConflict: 'household_id,name_key',
    ignoreDuplicates: true,
  })
  .select('id')
  .throwOnError()
console.log('Added %d items, skipped %d.', data.length, rows.length - data.length)
