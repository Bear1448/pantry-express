import { supabase } from '../supabase'

export type CardTargetKind = 'pantry_item' | 'recipe' | 'plan_entry'
export type PeekResult = 'found' | 'yours' | 'nothing'

// The app never learns the spot -- this is the only question it ever asks about the card.
export async function peekCard(kind: CardTargetKind, id: string) {
  const { data } = await supabase.rpc('peek', { p_kind: kind, p_id: id }).throwOnError()
  return data as PeekResult
}

export interface MyCard {
  found_at: string
  used_at: string | null
}

export async function loadMyCard() {
  const { data } = await supabase.rpc('my_card', {}).throwOnError()
  return (data as MyCard[])[0] ?? null
}

export interface HouseholdCard {
  found_by: string
  found_at: string
  used_at: string | null
  used_by: string | null
}

export async function loadHouseholdCards() {
  const { data } = await supabase.rpc('household_cards', {}).throwOnError()
  return data as HouseholdCard[]
}

export async function markCardUsed() {
  const { data } = await supabase.rpc('mark_card_used', {}).throwOnError()
  return (data as HouseholdCard[])[0] ?? null
}
