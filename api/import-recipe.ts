import type { IncomingMessage, ServerResponse } from 'node:http'
import { isMember } from '../src/lib/data/importMember.js'
import { importDraft, webUrl } from '../src/lib/importDraft.js'
import { PageError } from '../server/recipePage.js'
import { importRecipeLayered } from '../server/importLayers.js'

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

    const { recipe, directError } = await importRecipeLayered(url.data)
    const draft = importDraft.safeParse({ ...recipe, sourceUrl: url.data })
    if (!draft.success) return send(422, { error: directError?.message ?? 'No recipe found. Try pasting the recipe text.' })
    send(200, draft.data)
  } catch (error) {
    send(422, { error: error instanceof PageError ? error.message : 'Couldn’t read that page. Try pasting the recipe text.' })
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleImport(req, res, process.env)
}
