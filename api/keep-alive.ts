import type { IncomingMessage, ServerResponse } from 'node:http'
import { createClient } from '@supabase/supabase-js'

// A daily Vercel cron hits this so the free Supabase project never pauses over a quiet week.
// It only ever needs the publishable key -- sign_in_roster() is already open to anon, since
// the sign-in screen calls it before anyone's signed in.
export async function handleKeepAlive(res: ServerResponse, env: NodeJS.ProcessEnv) {
  function send(status: number, data: unknown) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  try {
    const client = createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { error } = await client.rpc('sign_in_roster')
    if (error) throw error
    send(200, { ok: true })
  } catch (error) {
    send(500, { ok: false, error: error instanceof Error ? error.message : 'Keep-alive ping failed.' })
  }
}

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  return handleKeepAlive(res, process.env)
}
