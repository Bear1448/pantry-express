import { describe, expect, it } from 'vitest'
import { mergeList, type IngredientLine } from './mergeList'

function line(overrides: Partial<IngredientLine> & Pick<IngredientLine, 'recipe_id'>): IngredientLine {
  return { item_id: null, name: 'Onion', qty: 1, unit: 'each', ...overrides }
}

// mergeList is Jake's to write (see AGENTS.md). These cases are the spec from
// prompts/06-shopping-list.md; unskip once it's implemented.
describe.skip('mergeList', () => {
  it('adds the same item in the same unit', () => {
    const result = mergeList([
      line({ item_id: 'onion', name: 'Onion', qty: 2, unit: 'each', recipe_id: 'tacos' }),
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'each', recipe_id: 'soup' }),
    ])
    expect(result).toEqual([
      { item_id: 'onion', text: 'Onion', qty: 3, unit: 'each', from_recipe_ids: ['tacos', 'soup'] },
    ])
  })

  it('keeps both amounts on one line when the units do not convert', () => {
    const result = mergeList([
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'each', recipe_id: 'tacos' }),
      line({ item_id: 'onion', name: 'Onion', qty: 2, unit: 'cup', recipe_id: 'soup' }),
    ])
    expect(result).toHaveLength(1)
    expect(result[0].item_id).toBe('onion')
    expect(result[0].qty).toBeNull()
    expect(result[0].unit).toBeNull()
    expect(result[0].text).toContain('1')
    expect(result[0].text).toContain('2 cup')
    expect(result[0].from_recipe_ids).toEqual(['tacos', 'soup'])
  })

  it('leaves an unmatched line alone, even when another line has the same name', () => {
    const result = mergeList([
      line({ item_id: null, name: 'a splash of fish sauce', qty: null, unit: null, recipe_id: 'pho' }),
      line({ item_id: null, name: 'a splash of fish sauce', qty: null, unit: null, recipe_id: 'pad-thai' }),
    ])
    expect(result).toEqual([
      { item_id: null, text: 'a splash of fish sauce', qty: null, unit: null, from_recipe_ids: ['pho'] },
      { item_id: null, text: 'a splash of fish sauce', qty: null, unit: null, from_recipe_ids: ['pad-thai'] },
    ])
  })

  it('just adds quantities that were already scaled to different headcounts', () => {
    // tacos was scaled for 6 people, soup for 4 -- mergeList doesn't rescale, only sums
    const result = mergeList([
      line({ item_id: 'onion', name: 'Onion', qty: 1.5, unit: 'cup', recipe_id: 'tacos' }),
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'cup', recipe_id: 'soup' }),
    ])
    expect(result).toEqual([
      { item_id: 'onion', text: 'Onion', qty: 2.5, unit: 'cup', from_recipe_ids: ['tacos', 'soup'] },
    ])
  })

  it('rounds a counted unit up only after adding, not line by line', () => {
    const result = mergeList([
      line({ item_id: 'egg', name: 'Egg', qty: 1.5, unit: 'each', recipe_id: 'omelette' }),
      line({ item_id: 'egg', name: 'Egg', qty: 1, unit: 'each', recipe_id: 'fried-rice' }),
    ])
    // 1.5 + 1 = 2.5, rounded up once, not ceil(1.5) + ceil(1) = 3
    expect(result).toEqual([
      { item_id: 'egg', text: 'Egg', qty: 3, unit: 'each', from_recipe_ids: ['omelette', 'fried-rice'] },
    ])
  })

  it('remembers every recipe a merged line came from', () => {
    const result = mergeList([
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'each', recipe_id: 'tacos' }),
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'each', recipe_id: 'soup' }),
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'each', recipe_id: 'fajitas' }),
    ])
    expect(result[0].from_recipe_ids).toEqual(['tacos', 'soup', 'fajitas'])
  })
})
