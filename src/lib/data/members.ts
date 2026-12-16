import { supabase } from '../supabase'
import type { Role } from '../me'

export interface MemberSummary {
  id: string
  display_name: string
  color: string
  role: Role
  tries_cooking: boolean
}

const columns = 'id,display_name,color,role,tries_cooking'

export async function loadMembers() {
  const { data } = await supabase
    .from('members')
    .select(columns)
    .order('sort_order')
    .returns<MemberSummary[]>()
    .throwOnError()
  return data
}

export async function setTriesCooking(id: string, tries_cooking: boolean) {
  const { data } = await supabase
    .from('members')
    .update({ tries_cooking })
    .eq('id', id)
    .select(columns)
    .single<MemberSummary>()
    .throwOnError()
  return data
}
