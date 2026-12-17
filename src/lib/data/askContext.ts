import type { AiContext } from '../ai/provider'
import { shiftDateKey, todayKey, weekStartKey } from '../week'
import { loadMembers } from './members'
import { loadPreferences } from './preferences'
import { loadPantry } from './pantry'
import { loadItems } from './items'
import { loadSetMeals, loadWeek, loadRecentCookedRecipeIds } from './plan'
import { loadHeadcount, loadRecipes } from './recipes'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const RECENT_DAYS = 28

export type AskContext = Omit<AiContext, 'use_up' | 'request' | 'pasted_text'>

// Everything the copy-paste templates need, gathered once per visit to the Ask screen. Each
// placeholder is a plain string, already formatted for dropping straight into a template --
// see prompts/ai/README.md for what each one is.
export async function loadAskContext(householdId: string): Promise<AskContext> {
  const today = todayKey()
  const weekStart = weekStartKey(today)
  const [members, preferences, pantry, items, setMeals, entries, headcount, recentRows, recipes] = await Promise.all([
    loadMembers(),
    loadPreferences(),
    loadPantry(),
    loadItems(),
    loadSetMeals(),
    loadWeek(weekStart),
    loadHeadcount(householdId),
    loadRecentCookedRecipeIds(shiftDateKey(today, -RECENT_DAYS)),
    loadRecipes(),
  ])

  function listPreference(pick: (likes: string, dislikes: string) => string) {
    return members
      .map((m) => {
        const pref = preferences.find((p) => p.member_id === m.id)
        const value = pref ? pick(pref.likes, pref.dislikes).trim() : ''
        return value ? `${m.display_name}: ${value}` : null
      })
      .filter((line): line is string => line !== null)
      .join('\n')
  }

  const have = pantry
    .filter((p) => p.status === 'have')
    .map((p) => items.find((i) => i.id === p.item_id)?.name)
    .filter((name): name is string => Boolean(name))
    .join(', ')

  const seen = new Set<string>()
  const recent = recentRows
    .filter((row) => (seen.has(row.recipe_id) ? false : seen.add(row.recipe_id)))
    .map((row) => recipes.find((r) => r.id === row.recipe_id)?.title)
    .filter((title): title is string => Boolean(title))
    .join(', ')

  const set_meals = setMeals
    .filter((m) => m.active)
    .map((m) => `${WEEKDAYS[m.weekday]}: ${m.label}`)
    .join('\n')

  const open_nights = entries
    .filter((e) => e.kind === null)
    .map((e) => e.date)
    .join(', ')

  return {
    headcount: String(headcount),
    likes: listPreference((likes) => likes),
    dislikes: listPreference((_, dislikes) => dislikes),
    have,
    recent,
    set_meals,
    open_nights,
  }
}
