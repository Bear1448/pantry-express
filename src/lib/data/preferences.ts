import { supabase } from '../supabase'

export interface PreferencesFields {
  likes: string
  dislikes: string
}
export type Preferences = PreferencesFields & { id: string; member_id: string }

const columns = 'id,member_id,likes,dislikes'

// Everyone in the household can read everyone's -- the copy-paste prompts need all of it --
// but preferences_write (the migration's RLS policy) only lets a member change their own.
export async function loadPreferences() {
  const { data } = await supabase.from('preferences').select(columns).returns<Preferences[]>().throwOnError()
  return data
}

export async function saveMyPreferences(household_id: string, member_id: string, fields: PreferencesFields) {
  const { data } = await supabase
    .from('preferences')
    .upsert({ household_id, member_id, ...fields }, { onConflict: 'member_id' })
    .select(columns)
    .single<Preferences>()
    .throwOnError()
  return data
}
