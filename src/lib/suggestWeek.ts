import { isHaventHadInAWhile } from './recipeStats'
import { pickRotationRecipe, shiftDateKey, weekDates } from './week'

export type PlanKind = 'recipe' | 'leftovers' | 'eat_out' | 'skip'

export interface SuggestEntry {
  date: string
  kind: PlanKind | null
  recipe_id: string | null
  cook_id: string | null
  try_it: boolean
  backup_cook_id: string | null
  headcount: number
}

export interface SuggestRecipe {
  id: string
  difficulty: 'easy' | 'medium' | 'hard'
  makes_leftovers: boolean
  tags: string[]
  score: number
  lastMade: string | null
  // the household's grocery items this recipe's ingredients matched, deduped -- used only to
  // judge how much of it is already on hand, never to merge or shop
  itemIds: string[]
}

export interface SuggestMember {
  id: string
  role: 'admin' | 'cook' | 'helper'
  tries_cooking: boolean
}

export interface SuggestInput {
  weekStart: string
  entries: SuggestEntry[]
  recipes: SuggestRecipe[]
  members: SuggestMember[]
  pantryHave: ReadonlySet<string>
  // member id -> the last date (before this week) they had a try-it night, or null if never
  lastTriedAt: ReadonlyMap<string, string | null>
  defaultHeadcount: number
  seed: number
}

const RECENT_DAYS = 14

function cookedRecently(recipe: SuggestRecipe, weekStart: string): boolean {
  return recipe.lastMade !== null && recipe.lastMade >= shiftDateKey(weekStart, -RECENT_DAYS)
}

function pantryMatch(recipe: SuggestRecipe, pantryHave: ReadonlySet<string>): number {
  if (recipe.itemIds.length === 0) return 0
  return recipe.itemIds.filter((id) => pantryHave.has(id)).length / recipe.itemIds.length
}

// mulberry32: a small seeded PRNG, so the same seed always suggests the same week and tests
// don't depend on Math.random.
function makeRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pickOne<T>(items: T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]
}

// Ties broken by the seeded random, so a repeat suggestion doesn't always land on the same
// alphabetically-first recipe.
function bestMatch(pool: SuggestRecipe[], pantryHave: ReadonlySet<string>, random: () => number): SuggestRecipe | undefined {
  if (pool.length === 0) return undefined
  const best = Math.max(...pool.map((r) => pantryMatch(r, pantryHave)))
  return pickOne(
    pool.filter((r) => pantryMatch(r, pantryHave) === best),
    random,
  )
}

function leastBusyCook(cookCounts: Map<string, number>, random: () => number): string | undefined {
  if (cookCounts.size === 0) return undefined
  const fewest = Math.min(...cookCounts.values())
  return pickOne(
    [...cookCounts.entries()].filter(([, n]) => n === fewest).map(([id]) => id),
    random,
  )
}

function blankEntry(date: string, headcount: number): SuggestEntry {
  return { date, kind: null, recipe_id: null, cook_id: null, try_it: false, backup_cook_id: null, headcount }
}

// Fills the week's still-blank nights by plain rules (see prompts/08-free-helpers.md):
// 1. anything already planned, including a set meal's rotation pick, is left exactly as is.
// 2. the rest come from "haven't had in a while" first, then any other eligible recipe; a
//    recipe cooked in the last 14 days, or already picked for this week, is never eligible.
// 3. among what's eligible, the recipe with the most of its ingredients already on hand wins.
// 4. the cook with the fewest nights so far gets the next one.
// 5. a makes_leftovers pick fills the next blank night with its own leftovers, not a new pick.
// 6. exactly one night (if any filled night qualifies) becomes a try-it night: the
//    least-recently-tried member with tries_cooking takes it with an easy recipe, and that
//    night's own cook becomes their backup.
export function suggestWeek(input: SuggestInput): SuggestEntry[] {
  const { weekStart, entries, recipes, members, pantryHave, lastTriedAt, defaultHeadcount, seed } = input
  const random = makeRandom(seed)
  const dates = weekDates(weekStart)
  const byDate = new Map(entries.map((e) => [e.date, e]))

  const usedThisWeek = new Set(entries.filter((e) => e.recipe_id).map((e) => e.recipe_id as string))
  const cookCounts = new Map(members.filter((m) => m.role === 'cook' || m.role === 'admin').map((m) => [m.id, 0]))
  for (const e of entries) {
    if (e.cook_id && cookCounts.has(e.cook_id)) cookCounts.set(e.cook_id, (cookCounts.get(e.cook_id) ?? 0) + 1)
  }

  const result = new Map<string, SuggestEntry>()

  for (const date of dates) {
    const existing = byDate.get(date)
    if (existing?.kind) {
      result.set(date, existing)
      continue
    }

    const previous = result.get(shiftDateKey(date, -1))
    const previousRecipe =
      previous?.kind === 'recipe' && !previous.try_it ? recipes.find((r) => r.id === previous.recipe_id) : undefined
    if (previousRecipe?.makes_leftovers) {
      result.set(date, {
        ...blankEntry(date, previous!.headcount),
        kind: 'leftovers',
        recipe_id: previous!.recipe_id,
        cook_id: previous!.cook_id,
      })
      continue
    }

    const eligible = recipes.filter((r) => !usedThisWeek.has(r.id) && !cookedRecently(r, weekStart))
    const haventHad = eligible.filter((r) => isHaventHadInAWhile(r, weekStart))
    const chosen = bestMatch(haventHad.length ? haventHad : eligible, pantryHave, random)
    if (!chosen) {
      result.set(date, blankEntry(date, defaultHeadcount))
      continue
    }
    usedThisWeek.add(chosen.id)
    const cookId = leastBusyCook(cookCounts, random)
    if (cookId) cookCounts.set(cookId, (cookCounts.get(cookId) ?? 0) + 1)
    result.set(date, { ...blankEntry(date, defaultHeadcount), kind: 'recipe', recipe_id: chosen.id, cook_id: cookId ?? null })
  }

  const triers = members.filter((m) => m.tries_cooking)
  const tryItCandidates = dates.map((d) => result.get(d)!).filter((e) => e.kind === 'recipe' && !e.try_it)
  if (triers.length > 0 && tryItCandidates.length > 0) {
    const night = pickOne(tryItCandidates, random)
    usedThisWeek.delete(night.recipe_id as string)
    const easyPool = recipes.filter(
      (r) => r.id !== night.recipe_id && !usedThisWeek.has(r.id) && !cookedRecently(r, weekStart) && r.difficulty === 'easy',
    )
    const tagged = easyPool.filter((r) => r.tags.includes('try-it'))
    const easyRecipe = bestMatch(tagged.length ? tagged : easyPool, pantryHave, random)
    const trierId = pickRotationRecipe(
      triers.map((m) => m.id),
      lastTriedAt,
    )
    if (easyRecipe && trierId) {
      result.set(night.date, { ...night, recipe_id: easyRecipe.id, try_it: true, backup_cook_id: night.cook_id, cook_id: trierId })
    } else {
      usedThisWeek.add(night.recipe_id as string)
    }
  }

  return dates.map((d) => result.get(d)!)
}
