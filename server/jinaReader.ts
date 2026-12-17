import { PageError } from './recipePage.js'

const JINA_BASE = 'https://r.jina.ai/'
const tooBig = 'That page is too large. Try pasting the recipe text.'
const limit = 2 * 1024 * 1024

export interface JinaResult {
  // Jina Reader (free, no key) normally simplifies a page to markdown; asking for html keeps
  // the schema.org JSON-LD intact so the existing parser can still read it. A site that ignores
  // the format request gets the plain-text treatment instead -- same as Paste text.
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
