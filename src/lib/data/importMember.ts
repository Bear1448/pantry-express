import { createClient } from '@supabase/supabase-js'

export async function isMember(token: string, env: Record<string, string | undefined>) {
  const client = createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { data: { user }, error } = await client.auth.getUser(token)
  if (error || !user) return false
  const member = await client.from('members').select('id').eq('user_id', user.id).maybeSingle()
  return !member.error && !!member.data
}
