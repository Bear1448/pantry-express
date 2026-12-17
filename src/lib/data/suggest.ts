import { suggestWeek, type SuggestInput } from '../suggestWeek'
import { loadWeek, loadLastTriedAt, savePlanEntry, type PlanEntry } from './plan'
import { loadRecipes, loadHeadcount } from './recipes'
import { loadMembers } from './members'
import { loadPantry } from './pantry'

export async function loadSuggestPage(householdId: string, weekStart: string) {
  const [entries, recipes, members, pantry, headcount] = await Promise.all([
    loadWeek(weekStart),
    loadRecipes(),
    loadMembers(),
    loadPantry(),
    loadHeadcount(householdId),
  ])
  const triers = members.filter((m) => m.tries_cooking)
  const lastTriedAt = await loadLastTriedAt(
    triers.map((m) => m.id),
    weekStart,
  )
  return { entries, recipes, members, pantry, headcount, lastTriedAt }
}

type SuggestData = Awaited<ReturnType<typeof loadSuggestPage>>

function toInput(weekStart: string, data: SuggestData, entries: PlanEntry[], seed: number): SuggestInput {
  return {
    weekStart,
    entries,
    recipes: data.recipes
      .filter((r) => r.status === 'active')
      .map((r) => ({
        id: r.id,
        difficulty: r.difficulty,
        makes_leftovers: r.makes_leftovers,
        tags: r.tags,
        score: r.score,
        lastMade: r.lastMade,
        itemIds: r.itemIds,
      })),
    members: data.members.map((m) => ({ id: m.id, role: m.role, tries_cooking: m.tries_cooking })),
    pantryHave: new Set(data.pantry.filter((p) => p.status === 'have').map((p) => p.item_id)),
    lastTriedAt: data.lastTriedAt,
    defaultHeadcount: data.headcount,
    seed,
  }
}

async function saveNight(entries: PlanEntry[], date: string, next: ReturnType<typeof suggestWeek>[number]) {
  const original = entries.find((e) => e.date === date)!
  return savePlanEntry(original.id, {
    kind: next.kind,
    recipe_id: next.recipe_id,
    cook_id: next.cook_id,
    try_it: next.try_it,
    backup_cook_id: next.backup_cook_id,
    headcount: next.headcount,
  })
}

// Suggest a week: only the nights that were actually blank get written back. Everything else
// goes into suggestWeek() anyway, so its cook-sharing count and "used this week" set stay
// right -- see src/lib/suggestWeek.ts for the rules themselves.
export async function applySuggestion(weekStart: string, data: SuggestData, seed: number) {
  const suggested = suggestWeek(toInput(weekStart, data, data.entries, seed))
  const updated: PlanEntry[] = []
  for (const next of suggested) {
    const original = data.entries.find((e) => e.date === next.date)
    if (original && original.kind === null && next.kind !== null) {
      updated.push(await saveNight(data.entries, next.date, next))
    }
  }
  return updated
}

// Re-roll one night: blank it out, suggest again with a fresh seed (everything else kept as
// it already is), and save only that night. For a night that's already a try-it night, use
// This Week's own day editor instead -- re-roll is for an ordinary recipe night.
export async function rerollNight(weekStart: string, data: SuggestData, date: string, seed: number) {
  const blanked = data.entries.map((e) =>
    e.date === date ? { ...e, kind: null, recipe_id: null, cook_id: null, try_it: false, backup_cook_id: null } : e,
  )
  const suggested = suggestWeek(toInput(weekStart, data, blanked, seed))
  const next = suggested.find((e) => e.date === date)!
  return saveNight(data.entries, date, next)
}
