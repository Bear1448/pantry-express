// Common fractions we're willing to round a scaled quantity to, closest match wins.
const FRACTIONS: Array<[number, string]> = [
  [1 / 8, '1/8'],
  [1 / 4, '1/4'],
  [1 / 3, '1/3'],
  [3 / 8, '3/8'],
  [1 / 2, '1/2'],
  [5 / 8, '5/8'],
  [2 / 3, '2/3'],
  [3 / 4, '3/4'],
  [7 / 8, '7/8'],
]
const TOLERANCE = 0.03

// Units that count whole things rather than measure them, so they round up (3 eggs, not 2.5)
// and never show a fraction. "each" covers any ingredient saved with no unit at all.
export const COUNTED_UNITS = ['each', 'can', 'clove', 'slice', 'piece', 'pinch', 'stick', 'sprig']

export function isCounted(unit: string | null): boolean {
  return !unit || COUNTED_UNITS.includes(unit.toLowerCase())
}

// Scales a recipe quantity written for `servings` up or down to `headcount`. The ratio is
// worked out first so a wonky servings/headcount pair can't throw the multiplication off.
// Counted things (eggs, cans, cloves) round up and never land below 1: nobody wants 2.5 eggs,
// and "0 cans" isn't a real amount either.
export function scaleQty(qty: number, servings: number, headcount: number, counted = false): number {
  const scaled = qty * (headcount / servings)
  if (!Number.isFinite(scaled) || (scaled === 0 && qty > 0)) return qty
  return counted ? Math.max(1, Math.ceil(scaled - 1e-9)) : scaled
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value)) return ''
  if (value <= 0) return '0'
  if (value < 1 / 8) return '< 1/8'
  let whole = Math.floor(value + 1e-9)
  let remainder = value - whole
  if (remainder > 1 - TOLERANCE) {
    whole += 1
    remainder = 0
  } else if (remainder < TOLERANCE) {
    remainder = 0
  }
  if (remainder === 0) return String(whole)
  const closest = FRACTIONS.reduce((best, candidate) =>
    Math.abs(candidate[0] - remainder) < Math.abs(best[0] - remainder) ? candidate : best,
  )
  if (Math.abs(closest[0] - remainder) <= TOLERANCE) {
    return whole > 0 ? `${whole} ${closest[1]}` : closest[1]
  }
  return String(Math.round(value * 100) / 100)
}

// Abbreviations and metric units read the same either way ("2 oz", not "2 ozs").
const UNIT_NO_PLURAL = new Set(['oz', 'g', 'kg', 'ml', 'l', 'fl oz', 'each'])

function pluralizeWord(word: string): string {
  if (/[^aeiou]y$/i.test(word)) return word.slice(0, -1) + 'ies'
  if (/(?:s|x|z|ch|sh)$/i.test(word)) return word + 'es'
  return word + 's'
}

// "2 cups", not "2 cup". amount is the already-scaled quantity, not the recipe's original.
export function pluralUnit(unit: string, amount: number): string {
  if (amount <= 1 || UNIT_NO_PLURAL.has(unit)) return unit
  return pluralizeWord(unit)
}
