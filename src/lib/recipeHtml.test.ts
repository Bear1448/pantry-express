import { describe, expect, it } from 'vitest'
import { readRecipeCard, readRecipeHtml, readRecipeMicrodata } from './recipeHtml'
import microdata from './__fixtures__/microdata.html?raw'
import wprm from './__fixtures__/wprm.html?raw'
import tasty from './__fixtures__/tasty.html?raw'
import mediavine from './__fixtures__/mediavine.html?raw'
import empty from './__fixtures__/empty.html?raw'

describe('readRecipeMicrodata', () => {
  it('reads name, ingredients and HowToStep instructions, skipping a nested author entity', () => {
    expect(readRecipeMicrodata(microdata)).toEqual({
      title: 'Lemon Chicken',
      servings: 4,
      ingredients: ['2 chicken breasts', '1 lemon'],
      steps: ['Season the chicken.', 'Add lemon and roast.'],
      totalMinutes: 45,
      imageUrl: 'https://example.test/chicken.jpg',
    })
  })
  it('returns null without a Recipe itemscope', () => {
    expect(readRecipeMicrodata(empty)).toBeNull()
  })
})

describe('readRecipeCard', () => {
  it('reads WP Recipe Maker markup, using its own title and dropping a blank ingredient line', () => {
    expect(readRecipeCard(wprm)).toEqual({
      title: 'Garlic Noodles',
      servings: null,
      ingredients: ['8 oz noodles', '3 cloves garlic'],
      steps: ['Boil the noodles.', 'Fry garlic and toss.'],
      totalMinutes: null,
      imageUrl: null,
    })
  })
  it('reads Tasty Recipes markup', () => {
    expect(readRecipeCard(tasty)).toEqual({
      title: 'Skillet Cornbread',
      servings: null,
      ingredients: ['1 cup cornmeal', '2 eggs'],
      steps: ['Mix the batter.', 'Bake at 425F.'],
      totalMinutes: null,
      imageUrl: null,
    })
  })
  it('reads Mediavine Create markup, falling back to the page h1 for a title', () => {
    expect(readRecipeCard(mediavine)).toEqual({
      title: 'Weeknight Beef Stir Fry',
      servings: null,
      ingredients: ['1 lb beef, sliced', '2 tbsp soy sauce'],
      steps: ['Sear the beef.', 'Add sauce and vegetables.'],
      totalMinutes: null,
      imageUrl: null,
    })
  })
  it('returns null without any recipe-card markup', () => {
    expect(readRecipeCard(empty)).toBeNull()
  })
})

describe('readRecipeHtml', () => {
  it('prefers microdata over a recipe-card plugin when both are present', () => {
    expect(readRecipeHtml(microdata)?.title).toBe('Lemon Chicken')
  })
  it('falls back to a recipe-card plugin when there is no microdata', () => {
    expect(readRecipeHtml(wprm)?.title).toBe('Garlic Noodles')
  })
  it('returns null when neither finds anything', () => {
    expect(readRecipeHtml(empty)).toBeNull()
  })
})
