// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { createServer, type ViteDevServer } from 'vite'

let server: ViteDevServer
let endpoint: string
const fixture = readFileSync('src/lib/__fixtures__/soup.html', 'utf8')
const source = 'https://example.test/soup'
const parsed = {
  title: 'Tomato soup', servings: 4, ingredients: ['4 tomatoes', '1 cup stock'],
  steps: ['Simmer', 'Blend'], totalMinutes: 80, imageUrl: 'https://example.test/soup.jpg',
}

beforeAll(async () => {
  const original = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.origin === 'https://auth.test') {
      const token = new Headers(init?.headers).get('authorization')
      if (url.pathname === '/auth/v1/user') {
        if (token === 'Bearer invalid') return Response.json({ message: 'invalid' }, { status: 401 })
        return Response.json({ id: 'sam' })
      }
      if (url.pathname === '/rest/v1/members' && url.searchParams.get('user_id') === 'eq.sam')
        return Response.json(token === 'Bearer member' ? [{ id: 'sam' }] : [])
    }
    if (url.hostname === '127.0.0.1') return original(input, init)
    throw new Error('Unexpected request')
  })
  server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    envDir: false,
    plugins: [{
      name: 'fixture-import',
      enforce: 'pre',
      load(id) {
        if (id.endsWith('/server/recipePage.ts')) return `
          export class PageError extends Error {}
          export async function recipePage(url) {
            if (url === ${JSON.stringify(source)}) return ${JSON.stringify(fixture)}
            throw new PageError('Unexpected site')
          }`
      },
    }],
  })
  server.config.env.VITE_SUPABASE_URL = 'https://auth.test'
  server.config.env.VITE_SUPABASE_ANON_KEY = 'test'
  await server.listen()
  endpoint = server.resolvedUrls!.local[0] + 'api/import-recipe'
})

afterAll(async () => {
  await server?.close()
  vi.unstubAllGlobals()
})

function post(token: string, url = source) {
  return fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
}

it('serves the Vite route and checks membership before importing', async () => {
  expect((await fetch(endpoint)).status).toBe(405)
  for (const token of ['', 'invalid', 'outsider']) expect((await post(token)).status).toBe(401)
  expect((await post('member', 'broken')).status).toBe(400)
  const result = await post('member')
  expect(await result.json()).toEqual({ ...parsed, sourceUrl: source })
})
