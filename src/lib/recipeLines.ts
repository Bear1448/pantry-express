import { parseIngredientLine } from './ingredientLine'
import { findItem } from './findItem'
import type { Item } from './data/items'
import type { RecipeIngredientFields } from './data/recipes'

export type DraftLine = RecipeIngredientFields & { id: string; candidate?: string }

export function parseBulkLines(text: string, items: Item[]): DraftLine[] {
  return text.split(/\r\n?|\n/).map((s) => s.trim()).filter(Boolean).map((raw_text) => {
    const line: DraftLine = {
      id: crypto.randomUUID(), raw_text, qty: null, unit: null, note: null, item_id: null, optional: false,
    }
    const { qty, unit, note, name } = parseIngredientLine(raw_text)
    // The parser returns the original line as its name for a broken fraction.
    if ((qty !== null && qty <= 0) || !/\p{L}/u.test(name) || (qty === null && /^\d/.test(name))) return line
    const match = findItem(name, items)
    return { ...line, qty, unit, note, item_id: match?.id ?? null, candidate: match ? undefined : name }
  })
}

export function newItems(lines: DraftLine[]) {
  const groups: { name: string; aliases: string[]; ids: string[] }[] = []
  for (const { candidate, item_id, id } of lines) {
    if (item_id || !candidate) continue
    const existing = findItem(candidate, groups)
    if (existing) existing.ids.push(id)
    else groups.push({ name: candidate, aliases: [], ids: [id] })
  }
  return groups
}
