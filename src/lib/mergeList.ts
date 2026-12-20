import { formatQty, isCounted } from './scale'

// One already-scaled ingredient line heading into this week's list, from one recipe night.
export interface IngredientLine {
  item_id: string | null
  // the raw ingredient text; used as the display name when there's no matched item
  name: string
  qty: number | null
  unit: string | null
  recipe_id: string
  // the plan night this line is for, so the list can say what's needed through which day
  date: string
}

// One night's own amount within a MergedLine, in date order. Same unit rules as the line
// itself: null/null when that night's own lines don't agree on a unit.
export interface DateAmount {
  date: string
  qty: number | null
  unit: string | null
}

// One line ready to write to list_items (rebuild_recipe_list in the migration does the
// actual write). qty and unit hold a single number when every line for that item agrees on
// a unit (after the spelling cleanup ingredientLine.ts already did -- no real unit
// conversion in v1, see docs/PLAN.md's Hard problems table). When they don't agree, qty and
// unit come back null and text spells out every amount instead, the way an unparsed
// ingredient line would. A line with no matched item (item_id null) never merges with
// anything else, so its own qty and unit always survive untouched.
export interface MergedLine {
  item_id: string | null
  text: string
  qty: number | null
  unit: string | null
  from_recipe_ids: string[]
  by_date: DateAmount[]
}

// No unit on a group's lines (or "", never happens) is its own group, same as any other
// unit string -- two lines with no unit at all still add together.
const NO_UNIT = '\u0000'

// Sums a group of lines that all share one unit. A counted unit (scale.ts's isCounted)
// rounds up only here, once everything's added, never per line -- and never below 1, same
// as scaleQty. Returns null when nothing in the group had a quantity at all.
function sumGroup(lines: IngredientLine[], unit: string | null): number | null {
  const qtys = lines.map((l) => l.qty).filter((q): q is number => q != null)
  if (qtys.length === 0) return null
  const total = qtys.reduce((a, b) => a + b, 0)
  return isCounted(unit) ? Math.max(1, Math.ceil(total - 1e-9)) : total
}

// One by_date entry per distinct date among this item's lines, in date order -- a counted
// unit rounds up separately for each date, not by summing the already-rounded week total.
function byDate(itemLines: IngredientLine[]): DateAmount[] {
  const dates = [...new Set(itemLines.map((l) => l.date))].sort()
  return dates.map((date) => {
    const dateLines = itemLines.filter((l) => l.date === date)
    const unitKeys = [...new Set(dateLines.map((l) => l.unit ?? NO_UNIT))]
    if (unitKeys.length !== 1) return { date, qty: null, unit: null }
    const unit = unitKeys[0] === NO_UNIT ? null : unitKeys[0]
    return { date, qty: sumGroup(dateLines, unit), unit }
  })
}

// Adds same-item, same-unit lines together (2 onion + 1 onion = 3 onion); an item whose
// lines don't share a unit keeps every amount, folded into text instead of qty/unit; a
// counted unit (scale.ts's isCounted) rounds up only once everything's been added, not line
// by line; an unmatched line (item_id null) is never merged, not even with another
// unmatched line for the same name. See mergeList.test.ts for the exact cases.
export function mergeList(lines: IngredientLine[]): MergedLine[] {
  // Keeps each group (one per matched item, one per unmatched line) at the position it
  // first appeared, the same order recipes showed up in the plan.
  const order: ({ kind: 'unmatched'; line: IngredientLine } | { kind: 'matched'; item_id: string; lines: IngredientLine[] })[] = []
  const byItemId = new Map<string, { kind: 'matched'; item_id: string; lines: IngredientLine[] }>()

  for (const line of lines) {
    if (line.item_id === null) {
      order.push({ kind: 'unmatched', line })
      continue
    }
    const existing = byItemId.get(line.item_id)
    if (existing) {
      existing.lines.push(line)
    } else {
      const group = { kind: 'matched' as const, item_id: line.item_id, lines: [line] }
      byItemId.set(line.item_id, group)
      order.push(group)
    }
  }

  return order.map((entry) => {
    if (entry.kind === 'unmatched') {
      const { item_id, name, qty, unit, recipe_id, date } = entry.line
      return { item_id, text: name, qty, unit, from_recipe_ids: [recipe_id], by_date: [{ date, qty, unit }] }
    }

    const { item_id, lines: itemLines } = entry
    const name = itemLines[0].name
    const from_recipe_ids = itemLines.map((l) => l.recipe_id)
    const unitKeys = [...new Set(itemLines.map((l) => l.unit ?? NO_UNIT))]

    if (unitKeys.length === 1) {
      const unit = unitKeys[0] === NO_UNIT ? null : unitKeys[0]
      return { item_id, text: name, qty: sumGroup(itemLines, unit), unit, from_recipe_ids, by_date: byDate(itemLines) }
    }

    const parts = unitKeys.map((key) => {
      const unit = key === NO_UNIT ? null : key
      const subgroup = itemLines.filter((l) => (l.unit ?? NO_UNIT) === key)
      const sum = sumGroup(subgroup, unit)
      const amount = sum == null ? '' : formatQty(sum)
      return unit ? `${amount} ${unit}`.trim() : amount
    })
    return {
      item_id,
      text: `${name}: ${parts.join(' + ')}`,
      qty: null,
      unit: null,
      from_recipe_ids,
      by_date: byDate(itemLines),
    }
  })
}
