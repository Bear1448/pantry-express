import { supabase } from '../supabase'
import { importDraft } from '../importDraft'

export async function importRecipe(url: string, signal: AbortSignal) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return { error: 'Sign in to import recipes.' }
  const response = await fetch('/api/import-recipe', {
    method: 'POST',
    signal,
    headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
  const result = await response.json()
  if (!response.ok && typeof result?.error === 'string') return { error: result.error as string }
  return { draft: importDraft.parse(result) }
}
