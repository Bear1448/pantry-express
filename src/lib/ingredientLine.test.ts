import { describe, expect, it } from 'vitest'
import { parseIngredientLine } from './ingredientLine'

describe('parseIngredientLine', () => {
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

  // stuff real recipe sites and copy-pastes throw at it
  it.each([
    ['1½ cups milk', { qty: 1.5, unit: 'cup', name: 'milk', note: null }],
    ['1-1/2 cups flour', { qty: 1.5, unit: 'cup', name: 'flour', note: null }],
    ['2 to 3 tbsp olive oil', { qty: 3, unit: 'tbsp', name: 'olive oil', note: null }],
    ['a pinch of salt', { qty: 1, unit: 'pinch', name: 'salt', note: null }],
    ['2 T butter, melted', { qty: 2, unit: 'tbsp', name: 'butter', note: 'melted' }],
    ['1 t vanilla', { qty: 1, unit: 'tsp', name: 'vanilla', note: null }],
    ['- 3 Tbsp. soy sauce', { qty: 3, unit: 'tbsp', name: 'soy sauce', note: null }],
    ['1 cup finely chopped onion', { qty: 1, unit: 'cup', name: 'onion', note: 'finely chopped' }],
    ['2 large eggs, beaten', { qty: 2, unit: null, name: 'eggs', note: 'large, beaten' }],
    ['1 large can crushed tomatoes', { qty: 1, unit: 'can', name: 'crushed tomatoes', note: 'large' }],
    ['8 fl oz chicken broth', { qty: 8, unit: 'fl oz', name: 'chicken broth', note: null }],
    ['1/2 cup shredded cheddar (optional)', { qty: 0.5, unit: 'cup', name: 'cheddar', note: 'shredded, optional' }],
    ['fresh basil, for garnish', { qty: null, unit: null, name: 'fresh basil', note: 'for garnish' }],
    ['2 tomatoes', { qty: 2, unit: null, name: 'tomatoes', note: null }],
    ['a can of beans', { qty: 1, unit: 'can', name: 'beans', note: null }],
    ['an apple', { qty: null, unit: null, name: 'an apple', note: null }],
    ['  2   cups   rice  ', { qty: 2, unit: 'cup', name: 'rice', note: null }],
    ['1 1/0 cup sugar', { qty: null, unit: null, name: '1 1/0 cup sugar', note: null }],
  ])('handles %s', (input, expected) => {
    expect(parseIngredientLine(input)).toEqual(expected)
  })
})
