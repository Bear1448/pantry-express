import template from '../../../prompts/ai/read-recipe-link.md?raw'
import { extractJson } from './copyPaste'
import { importDraft, type ImportDraft } from '../importDraft'

const FRIENDLY_ERROR = "That doesn't look like a recipe. Ask Claude to answer with the JSON only."

export function buildReadRecipeLinkPrompt(url: string): string {
  return template.replaceAll('{{url}}', url)
}

// The last-resort fallback on RecipeImport.tsx: a person pastes Claude's own answer about the
// page, in the same shape importDraft already checks (see prompts/ai/README.md), with the
// source URL supplied directly rather than trusted from the answer.
export function parseReadRecipeLinkAnswer(text: string, sourceUrl: string): ImportDraft {
  let json: unknown
  try {
    json = extractJson(text)
  } catch {
    throw new Error(FRIENDLY_ERROR)
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) throw new Error(FRIENDLY_ERROR)
  const result = importDraft.safeParse({ ...json, sourceUrl })
  if (!result.success) throw new Error(FRIENDLY_ERROR)
  return result.data
}
