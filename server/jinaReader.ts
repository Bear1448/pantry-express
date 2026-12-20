import { PageError } from './recipePage.js'

const JINA_BASE = 'https://r.jina.ai/'
const tooBig = 'That page is too large. Try pasting the recipe text.'
const limit = 2 * 1024 * 1024

// The container classes the big WordPress recipe-card plugins wrap a recipe in (see
// src/lib/recipeHtml.ts for the finer-grained selectors used once we have the markup), plus
// a plain schema.org Recipe itemscope -- scopes Jina's markdown conversion to just the card,
// so ads and a life story never make it into the plain-text fallback.
const RECIPE_CARD_SELECTOR = '.wprm-recipe-container, .tasty-recipes, .mv-create-card, [itemtype*="schema.org/Recipe"]'

export interface JinaResult {
  // Jina Reader (free, no key) normally simplifies a page to markdown; asking for html keeps
  // the schema.org JSON-LD and microdata intact so the existing readers can still read it. A
  // site that ignores the format request gets the plain-text treatment instead.
  format: 'html' | 'text'
  body: string
}

// Many recipe sites block requests from datacenter IPs (Vercel's included) regardless of
// headers -- this asks Jina's reader service to fetch the page from its own infrastructure
// instead, as a fallback once the direct fetch has already failed or come up empty.
export async function jinaReaderPage(url: string, signal: AbortSignal): Promise<JinaResult> {
  let response: Response
  try {
    response = await fetch(JINA_BASE + url, {
      signal,
      headers: { 'X-Return-Format': 'html', Accept: 'text/html' },
    })
  } catch (error) {
    console.error('jinaReaderPage: request failed for', url, error instanceof Error ? error.message : error)
    throw new PageError('Try pasting the recipe text.')
  }
  if (!response.ok) {
    console.error(`jinaReaderPage: ${url} returned status ${response.status}`)
    throw new PageError('Try pasting the recipe text.')
  }
  const body = await response.text()
  if (body.length > limit) {
    console.error(`jinaReaderPage: ${url} came back too large`)
    throw new PageError(tooBig)
  }
  const contentType = response.headers.get('content-type') ?? ''
  return { format: contentType.includes('html') ? 'html' : 'text', body }
}

// The last-resort fallback: markdown of just the recipe card, for splitRecipeText (the same
// parser Paste text uses). Returns null, rather than throwing, when the selector matched
// nothing -- that's "not found", not a request failure, and the caller shouldn't run
// splitRecipeText on a whole page it never asked Jina to send.
export async function jinaReaderCardText(url: string, signal: AbortSignal): Promise<string | null> {
  let response: Response
  try {
    response = await fetch(JINA_BASE + url, {
      signal,
      headers: { 'X-Target-Selector': RECIPE_CARD_SELECTOR, Accept: 'text/plain' },
    })
  } catch (error) {
    console.error('jinaReaderCardText: request failed for', url, error instanceof Error ? error.message : error)
    throw new PageError('Try pasting the recipe text.')
  }
  if (!response.ok) {
    console.error(`jinaReaderCardText: ${url} returned status ${response.status}`)
    throw new PageError('Try pasting the recipe text.')
  }
  const body = await response.text()
  if (body.length > limit) {
    console.error(`jinaReaderCardText: ${url} came back too large`)
    throw new PageError(tooBig)
  }
  const trimmed = body.trim()
  if (!trimmed) console.error(`jinaReaderCardText: the recipe-card selector matched nothing on ${url}`)
  return trimmed || null
}
