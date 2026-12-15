export interface ParsedIngredientLine {
  qty: number | null
  unit: string | null
  name: string
  note: string | null
}

// TODO(jake): parse a raw ingredient line into qty, unit, name and note (see ingredientLine.test.ts).
export function parseIngredientLine(_line: string): ParsedIngredientLine {
  throw new Error('parseIngredientLine is not implemented yet')
}
