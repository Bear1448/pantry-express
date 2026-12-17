import planWeekTemplate from '../../../prompts/ai/plan-week.md?raw'
import newRecipeTemplate from '../../../prompts/ai/new-recipe.md?raw'
import tryItRecipeTemplate from '../../../prompts/ai/try-it-recipe.md?raw'
import useItUpTemplate from '../../../prompts/ai/use-it-up.md?raw'
import cleanRecipeTextTemplate from '../../../prompts/ai/clean-recipe-text.md?raw'
import { planDraftSchema, recipeDraftSchema } from './schemas'
import type { AiContext, AiDraft, AiJobId, AiProvider } from './provider'

const TEMPLATES: Record<AiJobId, string> = {
  'plan-week': planWeekTemplate,
  'new-recipe': newRecipeTemplate,
  'try-it-recipe': tryItRecipeTemplate,
  'use-it-up': useItUpTemplate,
  'clean-recipe-text': cleanRecipeTextTemplate,
}

const RECIPE_ERROR = "That doesn't look like a recipe. Ask Claude to answer with the JSON only."
const PLAN_ERROR = "That doesn't look like a week plan. Ask Claude to answer with the JSON only."

function fill(template: string, context: AiContext): string {
  return template.replace(/\{\{(\w+)\}\}/g, (whole, key: string) => {
    const value = (context as unknown as Record<string, string>)[key]
    return value ?? whole
  })
}

// Pulls the first JSON object out of a pasted answer: Claude often wraps it in a code fence,
// or adds a sentence before or after it. Scans by hand, tracking string literals and escapes,
// rather than a regex, since a regex can't balance nested braces.
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const source = fenced ? fenced[1] : text
  const start = source.indexOf('{')
  if (start === -1) throw new Error('No JSON object in the answer.')
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < source.length; i++) {
    const ch = source[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return JSON.parse(source.slice(start, i + 1))
    }
  }
  throw new Error('The JSON object in the answer never closes.')
}

export const copyPaste: AiProvider = {
  buildPrompt(job, context) {
    return fill(TEMPLATES[job], context)
  },

  parseAnswer(job, text): AiDraft {
    const friendlyError = job === 'plan-week' ? PLAN_ERROR : RECIPE_ERROR
    let json: unknown
    try {
      json = extractJson(text)
    } catch {
      throw new Error(friendlyError)
    }
    if (job === 'plan-week') {
      const result = planDraftSchema.safeParse(json)
      if (!result.success) throw new Error(friendlyError)
      return { kind: 'plan', value: result.data }
    }
    const result = recipeDraftSchema.safeParse(json)
    if (!result.success) throw new Error(friendlyError)
    return { kind: 'recipe', value: result.data }
  },
}
