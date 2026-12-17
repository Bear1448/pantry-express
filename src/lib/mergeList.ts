// One already-scaled ingredient line heading into this week's list, from one recipe night.
export interface IngredientLine {
  item_id: string | null
  // the raw ingredient text; used as the display name when there's no matched item
  name: string
  qty: number | null
  unit: string | null
  recipe_id: string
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
}

// Adds same-item, same-unit lines together (2 onion + 1 onion = 3 onion); an item whose
// lines don't share a unit keeps every amount, folded into text instead of qty/unit; a
// counted unit (scale.ts's isCounted) rounds up only once everything's been added, not line
// by line; an unmatched line (item_id null) is never merged, not even with another
// unmatched line for the same name. See mergeList.test.ts for the exact cases.
// TODO(jake): write the merge.
export function mergeList(_lines: IngredientLine[]): MergedLine[] {
  throw new Error('not implemented')
}
