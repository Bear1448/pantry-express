import type { PlanDraft, RecipeDraft } from './schemas'

export type AiJobId = 'plan-week' | 'new-recipe' | 'try-it-recipe' | 'use-it-up' | 'clean-recipe-text'

// Keys match the {{placeholders}} in prompts/ai/*.md exactly, so buildPrompt can fill a
// template with a plain string replace and never needs a translation table.
export interface AiContext {
  headcount: string
  likes: string
  dislikes: string
  have: string
  recent: string
  set_meals: string
  open_nights: string
  use_up: string
  request: string
  pasted_text: string
}

export type AiDraft = { kind: 'recipe'; value: RecipeDraft } | { kind: 'plan'; value: PlanDraft }

// copyPaste.ts is the only implementation for now (see AGENTS.md's AI rules): a paid or local
// engine could implement the same interface later without touching the Ask screen.
export interface AiProvider {
  buildPrompt(job: AiJobId, context: AiContext): string
  // Throws a plain, friendly message (never a parser's own wording) when the pasted text
  // doesn't hold a usable answer.
  parseAnswer(job: AiJobId, text: string): AiDraft
}
