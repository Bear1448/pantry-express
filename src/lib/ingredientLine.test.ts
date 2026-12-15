import { describe, expect, it } from 'vitest'
import { parseIngredientLine } from './ingredientLine'

// Waiting on Jake's hand-written parser (AGENTS.md). Unskip once it's in.
describe.skip('parseIngredientLine', () => {
  it.each([
    ['2 cups chopped onion', { qty: 2, unit: 'cup', name: 'onion', note: 'chopped' }],
    ['1 1/2 tsp salt', { qty: 1.5, unit: 'tsp', name: 'salt', note: null }],
    ['½ cup sugar', { qty: 0.5, unit: 'cup', name: 'sugar', note: null }],
    ['1 (14 oz) can diced tomatoes', { qty: 1, unit: 'can', name: 'diced tomatoes', note: '14 oz' }],
    ['3-4 cloves garlic, minced', { qty: 4, unit: 'clove', name: 'garlic', note: 'minced' }],
    ['2 large eggs', { qty: 2, unit: null, name: 'eggs', note: 'large' }],
    ['1 lb ground beef', { qty: 1, unit: 'lb', name: 'ground beef', note: null }],
    ['salt and pepper to taste', { qty: null, unit: null, name: 'salt and pepper', note: 'to taste' }],
  ])('parses %s', (input, expected) => {
    expect(parseIngredientLine(input)).toEqual(expected)
  })
})
