// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { jinaReaderCardText, jinaReaderPage } from './jinaReader'

afterEach(() => {
  vi.unstubAllGlobals()
})

const url = 'https://example.test/recipe'
const signal = AbortSignal.timeout(5000)

it('asks for html, and reports html back when that is what comes back', async () => {
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    expect(input).toBe('https://r.jina.ai/' + url)
    expect(new Headers(init?.headers).get('x-return-format')).toBe('html')
    return new Response('<html>ok</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  const result = await jinaReaderPage(url, signal)
  expect(result).toEqual({ format: 'html', body: '<html>ok</html>' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('falls back to text when the reader ignores the html request', async () => {
  vi.stubGlobal('fetch', async () => new Response('plain markdown', { headers: { 'content-type': 'text/plain' } }))
  const result = await jinaReaderPage(url, signal)
  expect(result).toEqual({ format: 'text', body: 'plain markdown' })
})

it('treats a missing content-type as text, not html', async () => {
  vi.stubGlobal('fetch', async () => new Response('plain markdown'))
  const result = await jinaReaderPage(url, signal)
  expect(result.format).toBe('text')
})

it('throws when the reader itself errors', async () => {
  vi.stubGlobal('fetch', async () => new Response('nope', { status: 503 }))
  await expect(jinaReaderPage(url, signal)).rejects.toThrow()
})

it('throws when the network request itself fails', async () => {
  vi.stubGlobal('fetch', async () => { throw new Error('network down') })
  await expect(jinaReaderPage(url, signal)).rejects.toThrow()
})

it('refuses a reply that is too large', async () => {
  vi.stubGlobal('fetch', async () => new Response('x'.repeat(2 * 1024 * 1024 + 1)))
  await expect(jinaReaderPage(url, signal)).rejects.toThrow('large')
})

it('jinaReaderCardText scopes the request to the recipe-card selectors and trims the body', async () => {
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    expect(input).toBe('https://r.jina.ai/' + url)
    expect(new Headers(init?.headers).get('x-target-selector')).toContain('wprm-recipe-container')
    return new Response('  Garlic Bread\nIngredients\n1 loaf bread\n\nDirections\nToast it.  \n')
  })
  vi.stubGlobal('fetch', fetchMock)
  const result = await jinaReaderCardText(url, signal)
  expect(result).toBe('Garlic Bread\nIngredients\n1 loaf bread\n\nDirections\nToast it.')
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('jinaReaderCardText returns null, not an empty string, when the selector matches nothing', async () => {
  vi.stubGlobal('fetch', async () => new Response('   \n  '))
  expect(await jinaReaderCardText(url, signal)).toBeNull()
})

it('jinaReaderCardText throws when the reader errors', async () => {
  vi.stubGlobal('fetch', async () => new Response('nope', { status: 503 }))
  await expect(jinaReaderCardText(url, signal)).rejects.toThrow()
})
