// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { createServer, type ViteDevServer } from 'vite'
import { unsafe } from './recipePage'

let server: ViteDevServer
let endpoint: string
let jinaRequests: string[]
const fixture = readFileSync('src/lib/__fixtures__/soup.html', 'utf8')
const source = 'https://example.test/soup'
const parsed = {
  title: 'Tomato soup', servings: 4, ingredients: ['4 tomatoes', '1 cup stock'],
  steps: ['Simmer', 'Blend'], totalMinutes: 80, imageUrl: 'https://example.test/soup.jpg',
}

// Sites the direct fetch can't handle (blocked, or no JSON-LD at all), one it can't handle
// either way, and one that's unsafe regardless of who fetches it -- each exercises a different
// branch of the Jina reader fallback in api/import-recipe.ts.
const blockedSource = 'https://example.test/blocked'
const emptySource = 'https://example.test/empty'
const bothFailSource = 'https://example.test/both-fail'
const unsafeSource = 'https://unsafe.example.test/page'
const jinaText = 'Garlic Bread\nIngredients\n1 loaf bread\n2 cloves garlic\nDirections\nToast it.'

beforeAll(async () => {
  const original = globalThis.fetch
  jinaRequests = []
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
    if (url.origin === 'https://r.jina.ai') {
      const target = url.pathname.slice(1) + url.search
      jinaRequests.push(target)
      if (target === blockedSource) return new Response(fixture, { headers: { 'content-type': 'text/html; charset=utf-8' } })
      if (target === emptySource) return new Response(jinaText, { headers: { 'content-type': 'text/plain; charset=utf-8' } })
      return new Response('no luck either', { status: 503 })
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
          export const unsafe = ${JSON.stringify(unsafe)}
          export async function recipePage(url) {
            if (url === ${JSON.stringify(source)}) return ${JSON.stringify(fixture)}
            if (url === ${JSON.stringify(blockedSource)}) throw new PageError('That site blocked us. Try pasting the recipe text.')
            if (url === ${JSON.stringify(emptySource)}) return '<html><body>No recipe here.</body></html>'
            if (url === ${JSON.stringify(bothFailSource)}) throw new PageError('That site took too long. Try pasting the recipe text.')
            if (url === ${JSON.stringify(unsafeSource)}) throw new PageError(unsafe)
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

it('falls back to the Jina reader, asking for html, when the direct fetch is blocked', async () => {
  const result = await post('member', blockedSource)
  expect(result.status).toBe(200)
  expect(await result.json()).toEqual({ ...parsed, sourceUrl: blockedSource })
  expect(jinaRequests).toContain(blockedSource)
})

it('falls back to the Jina reader, and parses it like Paste text, when the page has no JSON-LD', async () => {
  const result = await post('member', emptySource)
  expect(result.status).toBe(200)
  expect(await result.json()).toEqual({
    title: 'Garlic Bread', servings: null, ingredients: ['1 loaf bread', '2 cloves garlic'],
    steps: ['Toast it.'], totalMinutes: null, imageUrl: null, sourceUrl: emptySource,
  })
  expect(jinaRequests).toContain(emptySource)
})

it('reports the direct fetch\'s own error when the Jina reader fails too', async () => {
  const result = await post('member', bothFailSource)
  expect(result.status).toBe(422)
  expect(await result.json()).toEqual({ error: 'That site took too long. Try pasting the recipe text.' })
  expect(jinaRequests).toContain(bothFailSource)
})

it('never asks the Jina reader to fetch a URL our own safety checks already refused', async () => {
  const before = jinaRequests.length
  const result = await post('member', unsafeSource)
  expect(result.status).toBe(422)
  expect(await result.json()).toEqual({ error: unsafe })
  expect(jinaRequests.length).toBe(before)
})
