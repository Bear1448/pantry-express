import { describe, expect, it } from 'vitest'
import { readRecipeJsonLd } from './jsonld'
import soup from './__fixtures__/soup.html?raw'
import rice from './__fixtures__/rice.html?raw'
import toast from './__fixtures__/toast.html?raw'
import empty from './__fixtures__/empty.html?raw'
import messy from './__fixtures__/messy.html?raw'

describe('readRecipeJsonLd', () => {
  it('skips broken JSON, decodes text and handles a missing ingredient list', () => {
    expect(readRecipeJsonLd(messy)).toEqual({
      title: 'Mac & cheese', ingredients: [], servings: 6, totalMinutes: 1501,
      steps: ['Mix ½ cup & stir', 'Wait …'], imageUrl: null,
    })
  })
  it.each([['PT2S', 1], ['PT120S', 2], ['P2D', 2880], ['PT1M0.5S', 2], ['soon', null]] as const)(
    'converts %s to whole minutes', (duration, expected) => {
      expect(readRecipeJsonLd(soup.replace('PT1H20M', duration))?.totalMinutes).toBe(expected)
    },
  )
  it('decodes ingredient entities and ignores blank lines', () => {
    expect(readRecipeJsonLd(soup.replace('"4 tomatoes"', '"  ", "&#189; cup peas &amp; beans"'))?.ingredients)
      .toEqual(['½ cup peas & beans', '1 cup stock'])
  })
  it('reads a plain recipe with string steps, numeric yield and ISO duration', () => {
    expect(readRecipeJsonLd(soup)).toEqual({
      title: 'Tomato soup', servings: 4, ingredients: ['4 tomatoes', '1 cup stock'],
      steps: ['Simmer', 'Blend'], totalMinutes: 80, imageUrl: 'https://example.test/soup.jpg',
    })
  })
  it('finds HowToSteps in a graph and reads a servings label and image array', () => {
    expect(readRecipeJsonLd(rice)).toEqual({
      title: 'Lemon rice', servings: 4, ingredients: ['Rice', '1 lemon'],
      steps: ['Cook rice', 'Add lemon'], totalMinutes: null, imageUrl: 'https://example.test/rice.jpg',
    })
  })
  it('checks the second block, flattens sections and handles array types, array yields and ImageObject', () => {
    expect(readRecipeJsonLd(toast)).toEqual({
      title: 'Jam toast', servings: 4, ingredients: ['4 slices bread', 'Jam'],
      steps: ['Toast bread', 'Spread jam'], totalMinutes: null, imageUrl: 'https://example.test/toast.jpg',
    })
  })
  it('returns null without a recipe', () => {
    expect(readRecipeJsonLd(empty)).toBeNull()
  })
})
