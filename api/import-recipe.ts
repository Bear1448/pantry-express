import type { IncomingMessage, ServerResponse } from 'node:http'
import { isMember } from '../src/lib/data/importMember.js'
import { importDraft, webUrl } from '../src/lib/importDraft.js'
import { readRecipeJsonLd, type ParsedRecipe } from '../src/lib/jsonld.js'
import { splitRecipeText } from '../src/lib/splitRecipeText.js'
import { PageError, recipePage, unsafe } from '../server/recipePage.js'
import { jinaReaderPage } from '../server/jinaReader.js'

// Jina gives back a simplified format without servings/time/image fields -- same shape the
// Paste text screen builds by hand from splitRecipeText.
function fromPlainText(text: string): ParsedRecipe | null {
  const parts = splitRecipeText(text)
  return parts && { ...parts, servings: null, totalMinutes: null, imageUrl: null }
}

async function body(req: IncomingMessage & { body?: unknown }) {
  if (req.body !== undefined) return req.body
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 16384) return null
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}

export async function handleImport(req: IncomingMessage, res: ServerResponse, env: NodeJS.ProcessEnv) {
  function send(status: number, data: unknown) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  if (req.method !== 'POST') return send(405, { error: 'Use POST.' })
  const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1]
  try {
    if (!token || !await isMember(token, env)) return send(401, { error: 'Sign in to import recipes.' })
    const input = await body(req).catch(() => null)
    const url = webUrl.safeParse(input?.url)
    if (!url.success) return send(400, { error: 'Enter a full http:// or https:// link.' })

    let parsed: ParsedRecipe | null = null
    let directError: PageError | null = null
    try {
      parsed = readRecipeJsonLd(await recipePage(url.data))
    } catch (error) {
      // the URL itself being unsafe is the one failure the Jina fallback can't fix -- it would
      // just be asking someone else to fetch the same disallowed address
      if (error instanceof PageError && error.message === unsafe) throw error
      if (error instanceof PageError) directError = error
      console.error('handleImport: direct fetch failed, trying the Jina reader fallback for', url.data)
    }

    if (!parsed) {
      try {
        // the function has a 20s budget total; the direct attempt above already used up to 10s,
        // so this gets a shorter leash rather than the same one
        const reader = await jinaReaderPage(url.data, AbortSignal.timeout(7_000))
        parsed = reader.format === 'html' ? readRecipeJsonLd(reader.body) : fromPlainText(reader.body)
      } catch {
        console.error('handleImport: the Jina reader fallback found nothing either for', url.data)
      }
    }

    const draft = importDraft.safeParse({ ...parsed, sourceUrl: url.data })
    if (!draft.success) return send(422, { error: directError?.message ?? 'No recipe found. Try pasting the recipe text.' })
    send(200, draft.data)
  } catch (error) {
    send(422, { error: error instanceof PageError ? error.message : 'Couldn’t read that page. Try pasting the recipe text.' })
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleImport(req, res, process.env)
}
