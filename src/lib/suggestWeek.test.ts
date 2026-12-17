import { describe, expect, it } from 'vitest'
import { suggestWeek, type SuggestEntry, type SuggestInput, type SuggestRecipe } from './suggestWeek'

const WEEK_START = '2026-12-13' // Sunday

function recipe(id: string, overrides: Partial<SuggestRecipe> = {}): SuggestRecipe {
  return { id, difficulty: 'medium', makes_leftovers: false, tags: [], score: 0, lastMade: null, itemIds: [], ...overrides }
}

function baseInput(overrides: Partial<SuggestInput> = {}): SuggestInput {
  return {
    weekStart: WEEK_START,
    entries: [],
    recipes: [],
    members: [],
    pantryHave: new Set(),
    lastTriedAt: new Map(),
    defaultHeadcount: 8,
    seed: 1,
    ...overrides,
  }
}

function entry(date: string, overrides: Partial<SuggestEntry> = {}): SuggestEntry {
  return { date, kind: null, recipe_id: null, cook_id: null, try_it: false, backup_cook_id: null, headcount: 8, ...overrides }
}

function dayOf(result: SuggestEntry[], date: string) {
  return result.find((e) => e.date === date)!
}

describe('suggestWeek rule 1: keep what is already there', () => {
  it('leaves planned days and set-meal nights exactly as given, with no eligible recipes to fill the rest', () => {
    const eatOut = entry('2026-12-13', { kind: 'eat_out' })
    const setMeal = entry('2026-12-14', { kind: 'recipe', recipe_id: 'taco-rotation', cook_id: 'cook-a' })
    const result = suggestWeek(baseInput({ entries: [eatOut, setMeal] }))
    expect(dayOf(result, '2026-12-13')).toEqual(eatOut)
    expect(dayOf(result, '2026-12-14')).toEqual(setMeal)
    // nothing eligible, so every other night stays blank rather than guessing
    for (const date of ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']) {
      expect(dayOf(result, date).kind).toBeNull()
    }
  })
})

describe('suggestWeek rule 2: fills blank nights', () => {
  it('prefers haven’t-had-in-a-while over an ordinary active recipe', () => {
    const stale = recipe('stale', { score: 1, lastMade: null })
    const ordinary = recipe('ordinary', { score: 0, lastMade: null })
    const result = suggestWeek(
      baseInput({
        entries: [entry('2026-12-14', { kind: 'skip' }), entry('2026-12-15', { kind: 'skip' }), entry('2026-12-16', { kind: 'skip' }), entry('2026-12-17', { kind: 'skip' }), entry('2026-12-18', { kind: 'skip' }), entry('2026-12-19', { kind: 'skip' })],
        recipes: [stale, ordinary],
      }),
    )
    expect(dayOf(result, '2026-12-13').recipe_id).toBe('stale')
  })

  it('falls back to another active recipe once nothing is stale-enough', () => {
    const ordinary = recipe('ordinary', { score: 0, lastMade: null })
    const result = suggestWeek(
      baseInput({
        entries: [entry('2026-12-14', { kind: 'skip' }), entry('2026-12-15', { kind: 'skip' }), entry('2026-12-16', { kind: 'skip' }), entry('2026-12-17', { kind: 'skip' }), entry('2026-12-18', { kind: 'skip' }), entry('2026-12-19', { kind: 'skip' })],
        recipes: [ordinary],
      }),
    )
    expect(dayOf(result, '2026-12-13').recipe_id).toBe('ordinary')
  })

  it('never picks a recipe cooked in the last 14 days', () => {
    const recent = recipe('recent', { score: 1, lastMade: '2026-12-05' }) // 8 days before week start
    const result = suggestWeek(
      baseInput({
        entries: [entry('2026-12-14', { kind: 'skip' }), entry('2026-12-15', { kind: 'skip' }), entry('2026-12-16', { kind: 'skip' }), entry('2026-12-17', { kind: 'skip' }), entry('2026-12-18', { kind: 'skip' }), entry('2026-12-19', { kind: 'skip' })],
        recipes: [recent],
      }),
    )
    expect(dayOf(result, '2026-12-13').kind).toBeNull()
  })

  it('never picks the same recipe twice in one week', () => {
    const onlyOne = recipe('only-one', { score: 1, lastMade: null })
    const result = suggestWeek(
      baseInput({
        entries: [entry('2026-12-16', { kind: 'skip' }), entry('2026-12-17', { kind: 'skip' }), entry('2026-12-18', { kind: 'skip' }), entry('2026-12-19', { kind: 'skip' })],
        recipes: [onlyOne],
      }),
    )
    expect(dayOf(result, '2026-12-13').recipe_id).toBe('only-one')
    expect(dayOf(result, '2026-12-14').kind).toBeNull()
    expect(dayOf(result, '2026-12-15').kind).toBeNull()
  })
})

describe('suggestWeek rule 3: prefers what is mostly on hand', () => {
  it('picks the recipe whose ingredients are more on hand in the pantry', () => {
    const wellStocked = recipe('well-stocked', { score: 1, itemIds: ['onion', 'garlic'] })
    const bare = recipe('bare', { score: 1, itemIds: ['saffron', 'truffle'] })
    for (const seed of [1, 2, 3, 4, 5]) {
      const result = suggestWeek(
        baseInput({
          entries: [entry('2026-12-14', { kind: 'skip' }), entry('2026-12-15', { kind: 'skip' }), entry('2026-12-16', { kind: 'skip' }), entry('2026-12-17', { kind: 'skip' }), entry('2026-12-18', { kind: 'skip' }), entry('2026-12-19', { kind: 'skip' })],
          recipes: [wellStocked, bare],
          pantryHave: new Set(['onion', 'garlic']),
          seed,
        }),
      )
      expect(dayOf(result, '2026-12-13').recipe_id).toBe('well-stocked')
    }
  })
})

describe('suggestWeek rule 4: shares cook nights', () => {
  it('spreads two blank nights across two cooks instead of loading up one', () => {
    const a = recipe('a', { score: 1 })
    const b = recipe('b', { score: 1 })
    const result = suggestWeek(
      baseInput({
        entries: [
          entry('2026-12-15', { kind: 'skip' }),
          entry('2026-12-16', { kind: 'skip' }),
          entry('2026-12-17', { kind: 'skip' }),
          entry('2026-12-18', { kind: 'skip' }),
          entry('2026-12-19', { kind: 'skip' }),
        ],
        recipes: [a, b],
        members: [
          { id: 'cook-a', role: 'cook', tries_cooking: false },
          { id: 'cook-b', role: 'cook', tries_cooking: false },
        ],
      }),
    )
    const cooks = [dayOf(result, '2026-12-13').cook_id, dayOf(result, '2026-12-14').cook_id]
    expect(new Set(cooks)).toEqual(new Set(['cook-a', 'cook-b']))
  })

  it('gives the next night to whoever already has fewer, not a coin flip', () => {
    const a = recipe('a', { score: 1 })
    const result = suggestWeek(
      baseInput({
        entries: [
          entry('2026-12-13', { kind: 'recipe', recipe_id: 'already-planned', cook_id: 'cook-a' }),
          entry('2026-12-15', { kind: 'skip' }),
          entry('2026-12-16', { kind: 'skip' }),
          entry('2026-12-17', { kind: 'skip' }),
          entry('2026-12-18', { kind: 'skip' }),
          entry('2026-12-19', { kind: 'skip' }),
        ],
        recipes: [a],
        members: [
          { id: 'cook-a', role: 'cook', tries_cooking: false },
          { id: 'cook-b', role: 'cook', tries_cooking: false },
        ],
      }),
    )
    expect(dayOf(result, '2026-12-14').cook_id).toBe('cook-b')
  })
})

describe('suggestWeek rule 5: offers leftovers the next night', () => {
  it('fills the night after a makes_leftovers pick with its leftovers, not a new recipe', () => {
    const stew = recipe('stew', { score: 1, makes_leftovers: true })
    const result = suggestWeek(
      baseInput({
        entries: [entry('2026-12-16', { kind: 'skip' }), entry('2026-12-17', { kind: 'skip' }), entry('2026-12-18', { kind: 'skip' }), entry('2026-12-19', { kind: 'skip' })],
        recipes: [stew],
        members: [{ id: 'cook-a', role: 'cook', tries_cooking: false }],
      }),
    )
    const first = dayOf(result, '2026-12-13')
    const second = dayOf(result, '2026-12-14')
    expect(first.recipe_id).toBe('stew')
    expect(second.kind).toBe('leftovers')
    expect(second.recipe_id).toBe('stew')
    expect(second.cook_id).toBe(first.cook_id)
  })

  it('does not offer leftovers from a try-it night', () => {
    const stew = recipe('stew', { score: 1, makes_leftovers: true })
    const result = suggestWeek(
      baseInput({
        entries: [
          entry('2026-12-13', { kind: 'recipe', recipe_id: 'stew', try_it: true, cook_id: 'teen', backup_cook_id: 'cook-a' }),
          entry('2026-12-15', { kind: 'skip' }),
          entry('2026-12-16', { kind: 'skip' }),
          entry('2026-12-17', { kind: 'skip' }),
          entry('2026-12-18', { kind: 'skip' }),
          entry('2026-12-19', { kind: 'skip' }),
        ],
        recipes: [stew],
      }),
    )
    expect(dayOf(result, '2026-12-14').kind).toBeNull()
  })
})

describe('suggestWeek rule 6: one try-it night', () => {
  it('turns exactly one filled night into a try-it night for the least-recently-tried member', () => {
    // main is the only haven't-had-in-a-while recipe, so the regular fill is forced to pick
    // it, leaving the easy, try-it-tagged recipe free for the conversion step below.
    const main = recipe('main', { score: 1, difficulty: 'medium' })
    const easy = recipe('easy', { score: 0, difficulty: 'easy', tags: ['try-it'] })
    const result = suggestWeek(
      baseInput({
        entries: [
          entry('2026-12-14', { kind: 'skip' }),
          entry('2026-12-15', { kind: 'skip' }),
          entry('2026-12-16', { kind: 'skip' }),
          entry('2026-12-17', { kind: 'skip' }),
          entry('2026-12-18', { kind: 'skip' }),
          entry('2026-12-19', { kind: 'skip' }),
        ],
        recipes: [main, easy],
        members: [
          { id: 'cook-a', role: 'cook', tries_cooking: false },
          { id: 'teen-a', role: 'helper', tries_cooking: true },
          { id: 'teen-b', role: 'helper', tries_cooking: true },
        ],
        lastTriedAt: new Map([
          ['teen-a', '2026-11-01'],
          ['teen-b', null],
        ]),
      }),
    )
    const tryItNights = result.filter((e) => e.try_it)
    expect(tryItNights).toHaveLength(1)
    expect(tryItNights[0].cook_id).toBe('teen-b') // never tried beats tried a month ago
    expect(tryItNights[0].backup_cook_id).not.toBeNull()
    const picked = [main, easy].find((r) => r.id === tryItNights[0].recipe_id)
    expect(picked?.difficulty).toBe('easy')
  })

  it('adds no try-it night when nobody has tries_cooking', () => {
    const main = recipe('main', { score: 1 })
    const result = suggestWeek(
      baseInput({
        entries: [entry('2026-12-14', { kind: 'skip' }), entry('2026-12-15', { kind: 'skip' }), entry('2026-12-16', { kind: 'skip' }), entry('2026-12-17', { kind: 'skip' }), entry('2026-12-18', { kind: 'skip' }), entry('2026-12-19', { kind: 'skip' })],
        recipes: [main],
        members: [{ id: 'cook-a', role: 'cook', tries_cooking: false }],
      }),
    )
    expect(result.some((e) => e.try_it)).toBe(false)
  })
})

describe('suggestWeek determinism', () => {
  it('suggests the same week again for the same seed', () => {
    const recipes = [recipe('a', { score: 1 }), recipe('b', { score: 1 }), recipe('c', { score: 1 })]
    const members = [
      { id: 'cook-a', role: 'cook' as const, tries_cooking: false },
      { id: 'cook-b', role: 'cook' as const, tries_cooking: false },
    ]
    const input = baseInput({ recipes, members, seed: 42 })
    expect(suggestWeek(input)).toEqual(suggestWeek(input))
  })
})
