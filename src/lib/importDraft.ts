import { z } from 'zod'

export const webUrl = z.url({ protocol: /^https?$/ }).refine((value) => {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return /^https?:\/\//.test(value) && !url.username && !url.password
})

const lines = z.array(z.string().trim().min(1))
export const importDraft = z.object({
  title: z.string().trim().min(1),
  servings: z.int().min(1).max(50).nullable().catch(null),
  ingredients: lines,
  steps: lines,
  totalMinutes: z.int().positive().max(2147483647).nullable().catch(null),
  imageUrl: webUrl.nullable().catch(null),
  sourceUrl: webUrl.nullable(),
})
export type ImportDraft = z.infer<typeof importDraft>
