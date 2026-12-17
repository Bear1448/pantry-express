import { supabase } from '../supabase'
import type { AiDraft } from '../ai/provider'

export type AiDraftStatus = 'new' | 'accepted' | 'dismissed'

export interface AiDraftRow {
  id: string
  kind: 'plan' | 'recipe'
  pasted_answer: string
  status: AiDraftStatus
  created_by: string | null
}

const columns = 'id,kind,pasted_answer,status,created_by'

// Recorded as soon as the pasted answer parses -- this is the "saves it as a draft" step in
// AGENTS.md's AI rules, not yet the plan or recipe box. Nothing reads `parsed` back (the
// caller already has the validated draft in hand); it's there so a person who checks the
// database later can see what actually got accepted.
export async function saveAiDraft(draft: AiDraft, pastedAnswer: string) {
  const { data } = await supabase
    .from('ai_drafts')
    .insert({ kind: draft.kind, pasted_answer: pastedAnswer, parsed: draft.value })
    .select(columns)
    .single<AiDraftRow>()
    .throwOnError()
  return data
}

export async function setAiDraftStatus(id: string, status: AiDraftStatus) {
  await supabase.from('ai_drafts').update({ status }).eq('id', id).throwOnError()
}
