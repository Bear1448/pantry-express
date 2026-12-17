// @vitest-environment node
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { createServer, type ViteDevServer } from 'vite'

let server: ViteDevServer
let endpoint: string

beforeAll(async () => {
  const original = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.origin === 'https://auth.test' && url.pathname === '/rest/v1/rpc/sign_in_roster') {
      return Response.json([])
    }
    if (url.hostname === '127.0.0.1') return original(input, init)
    throw new Error('Unexpected request')
  })
  server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    envDir: false,
  })
  server.config.env.VITE_SUPABASE_URL = 'https://auth.test'
  server.config.env.VITE_SUPABASE_ANON_KEY = 'test'
  await server.listen()
  endpoint = server.resolvedUrls!.local[0] + 'api/keep-alive'
})

afterAll(async () => {
  await server?.close()
  vi.unstubAllGlobals()
})

it('pings sign_in_roster with the publishable key and reports ok', async () => {
  const result = await fetch(endpoint)
  expect(result.status).toBe(200)
  expect(await result.json()).toEqual({ ok: true })
})

it('reports a friendly error if the ping fails', async () => {
  const server2 = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    envDir: false,
  })
  server2.config.env.VITE_SUPABASE_URL = 'https://unreachable.test'
  server2.config.env.VITE_SUPABASE_ANON_KEY = 'test'
  await server2.listen()
  const badEndpoint = server2.resolvedUrls!.local[0] + 'api/keep-alive'
  try {
    const result = await fetch(badEndpoint)
    expect(result.status).toBe(500)
    const body = (await result.json()) as { ok: boolean }
    expect(body.ok).toBe(false)
  } finally {
    await server2.close()
  }
})
