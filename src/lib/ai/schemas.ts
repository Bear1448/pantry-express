import { z } from 'zod'

const lines = z.array(z.string().trim().min(1)).catch([])

// Matches prompts/ai/README.md's recipe shape. Answers come from a person pasting whatever
// Claude wrote, so every field tolerates a wrong type or a missing one rather than failing
// the whole answer over something cosmetic -- title and at least one ingredient and step are
// the only things that really matter.
export const recipeDraftSchema = z.object({
  title: z.string().trim().min(1),
  servings: z.int().min(1).max(50).catch(4),
  difficulty: z.enum(['easy', 'medium', 'hard']).catch('easy'),
  makes_leftovers: z.boolean().catch(false),
  total_minutes: z.int().positive().max(2147483647).nullable().catch(null),
  tags: z.array(z.string().trim().min(1)).catch([]),
  ingredients: lines.refine((v) => v.length > 0, 'Needs at least one ingredient'),
  steps: lines.refine((v) => v.length > 0, 'Needs at least one step'),
  notes: z.string().trim().nullable().catch(null),
})
export type RecipeDraft = z.infer<typeof recipeDraftSchema>

// plan-week.md answers with a week of these instead of one recipe.
export const planDraftSchema = z.object({
  nights: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        idea: z.string().trim().catch(''),
        recipe: recipeDraftSchema,
      }),
    )
    .min(1),
})
export type PlanDraft = z.infer<typeof planDraftSchema>
