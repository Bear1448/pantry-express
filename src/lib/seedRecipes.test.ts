import { expect, it } from 'vitest'
import { ingredientLinesFor, partitionNewRecipes, seedRecipesFile } from './seedRecipes'

const VALID = {
  title: 'Weeknight Tacos',
  servings: 6,
  difficulty: 'easy' as const,
  makes_leftovers: false,
  total_minutes: 30,
  tags: ['mexican', 'quick'],
  ingredients: ['1 lb ground beef', '12 corn tortillas'],
  steps: ['Brown the beef.', 'Serve in tortillas.'],
  notes: null,
  source_url: null,
}

it('accepts a recipe with every field, and one with only the required ones', () => {
  const result = seedRecipesFile.safeParse([VALID, {
    title: 'Sunday Pancakes',
    servings: 4,
    difficulty: 'easy',
    makes_leftovers: true,
    tags: [],
    ingredients: ['2 cups flour'],
    steps: ['Mix.', 'Cook.'],
  }])
  expect(result.success).toBe(true)
})

it('rejects a missing title, naming which entry', () => {
  const { success, error } = seedRecipesFile.safeParse([VALID, { ...VALID, title: '' }])
  expect(success).toBe(false)
  expect(error?.issues[0].path).toEqual([1, 'title'])
})

it('rejects a bad difficulty', () => {
  const { success } = seedRecipesFile.safeParse([{ ...VALID, difficulty: 'impossible' }])
  expect(success).toBe(false)
})

it('rejects an empty ingredients or steps list', () => {
  expect(seedRecipesFile.safeParse([{ ...VALID, ingredients: [] }]).success).toBe(false)
  expect(seedRecipesFile.safeParse([{ ...VALID, steps: [] }]).success).toBe(false)
})

it('rejects a source_url that is not http(s)', () => {
  expect(seedRecipesFile.safeParse([{ ...VALID, source_url: 'ftp://example.test/x' }]).success).toBe(false)
})

it('requires at least one recipe', () => {
  expect(seedRecipesFile.safeParse([]).success).toBe(false)
})

it('skips a title already in the household, case-insensitive, and keeps the rest', () => {
  const { toAdd, skipped } = partitionNewRecipes(
    seedRecipesFile.parse([VALID, { ...VALID, title: 'Sunday Pancakes' }]),
    ['weeknight tacos'],
  )
  expect(toAdd.map((r) => r.title)).toEqual(['Sunday Pancakes'])
  expect(skipped).toEqual(['Weeknight Tacos'])
})

it('matches ingredient lines against known items and reports the rest as unmatched', () => {
  const items = [{ id: '1', name: 'Ground beef', aliases: [], category_id: 'x', usual_store_id: null, default_unit: 'lb', is_staple: false }]
  const { lines, unmatched } = ingredientLinesFor(['1 lb ground beef', '12 corn tortillas'], items)
  expect(lines).toEqual([
    { raw_text: '1 lb ground beef', qty: 1, unit: 'lb', note: null, item_id: '1', optional: false },
    { raw_text: '12 corn tortillas', qty: 12, unit: null, note: null, item_id: null, optional: false },
  ])
  expect(unmatched).toEqual(['12 corn tortillas'])
})
