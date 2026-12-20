import { describe, expect, it } from 'vitest'
import { mergeList, type IngredientLine } from './mergeList'

function line(overrides: Partial<IngredientLine> & Pick<IngredientLine, 'recipe_id'>): IngredientLine {
  return { item_id: null, name: 'Onion', qty: 1, unit: 'each', date: '2026-12-21', ...overrides }
}

// These cases are the spec from prompts/06-shopping-list.md, plus by_date from the
// list-by-date step.
describe('mergeList', () => {
  it('adds the same item in the same unit', () => {
    const result = mergeList([
      line({ item_id: 'onion', name: 'Onion', qty: 2, unit: 'each', recipe_id: 'tacos' }),
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'each', recipe_id: 'soup' }),
    ])
    expect(result).toEqual([
      {
        item_id: 'onion',
        text: 'Onion',
        qty: 3,
        unit: 'each',
        from_recipe_ids: ['tacos', 'soup'],
        by_date: [{ date: '2026-12-21', qty: 3, unit: 'each' }],
      },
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
    // both lines share a date here, but don't share a unit, so that date's own entry is
    // null/null too -- same unit rules as the week's line.
    expect(result[0].by_date).toEqual([{ date: '2026-12-21', qty: null, unit: null }])
  })

  it('leaves an unmatched line alone, even when another line has the same name', () => {
    const result = mergeList([
      line({ item_id: null, name: 'a splash of fish sauce', qty: null, unit: null, recipe_id: 'pho', date: '2026-12-21' }),
      line({ item_id: null, name: 'a splash of fish sauce', qty: null, unit: null, recipe_id: 'pad-thai', date: '2026-12-23' }),
    ])
    expect(result).toEqual([
      {
        item_id: null,
        text: 'a splash of fish sauce',
        qty: null,
        unit: null,
        from_recipe_ids: ['pho'],
        by_date: [{ date: '2026-12-21', qty: null, unit: null }],
      },
      {
        item_id: null,
        text: 'a splash of fish sauce',
        qty: null,
        unit: null,
        from_recipe_ids: ['pad-thai'],
        by_date: [{ date: '2026-12-23', qty: null, unit: null }],
      },
    ])
  })

  it('just adds quantities that were already scaled to different headcounts', () => {
    // tacos was scaled for 6 people, soup for 4 -- mergeList doesn't rescale, only sums
    const result = mergeList([
      line({ item_id: 'onion', name: 'Onion', qty: 1.5, unit: 'cup', recipe_id: 'tacos' }),
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'cup', recipe_id: 'soup' }),
    ])
    expect(result).toEqual([
      {
        item_id: 'onion',
        text: 'Onion',
        qty: 2.5,
        unit: 'cup',
        from_recipe_ids: ['tacos', 'soup'],
        by_date: [{ date: '2026-12-21', qty: 2.5, unit: 'cup' }],
      },
    ])
  })

  it('rounds a counted unit up only after adding, not line by line', () => {
    const result = mergeList([
      line({ item_id: 'egg', name: 'Egg', qty: 1.5, unit: 'each', recipe_id: 'omelette' }),
      line({ item_id: 'egg', name: 'Egg', qty: 1, unit: 'each', recipe_id: 'fried-rice' }),
    ])
    // 1.5 + 1 = 2.5, rounded up once, not ceil(1.5) + ceil(1) = 3
    expect(result).toEqual([
      {
        item_id: 'egg',
        text: 'Egg',
        qty: 3,
        unit: 'each',
        from_recipe_ids: ['omelette', 'fried-rice'],
        by_date: [{ date: '2026-12-21', qty: 3, unit: 'each' }],
      },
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

  it('keeps each night on its own by_date entry when the same item is cooked on two nights', () => {
    const result = mergeList([
      line({ item_id: 'onion', name: 'Onion', qty: 1, unit: 'cup', recipe_id: 'tacos', date: '2026-12-21' }),
      line({ item_id: 'onion', name: 'Onion', qty: 2, unit: 'cup', recipe_id: 'soup', date: '2026-12-23' }),
    ])
    // the week total is still the sum of every night, not just the by_date entries added
    // back up after the fact
    expect(result[0].qty).toBe(3)
    expect(result[0].by_date).toEqual([
      { date: '2026-12-21', qty: 1, unit: 'cup' },
      { date: '2026-12-23', qty: 2, unit: 'cup' },
    ])
  })

  it('rounds a counted unit up per day entry too, not just the week total', () => {
    const result = mergeList([
      line({ item_id: 'egg', name: 'Egg', qty: 0.6, unit: 'each', recipe_id: 'omelette', date: '2026-12-21' }),
      line({ item_id: 'egg', name: 'Egg', qty: 0.6, unit: 'each', recipe_id: 'fried-rice', date: '2026-12-21' }),
      line({ item_id: 'egg', name: 'Egg', qty: 0.3, unit: 'each', recipe_id: 'pancakes', date: '2026-12-22' }),
    ])
    // 0.6 + 0.6 + 0.3 = 1.5, rounded once for the week total -> 2, but each day rounds on
    // its own: day one's 1.2 rounds to 2, day two's 0.3 rounds to 1 -- 2 + 1 = 3, not 2
    expect(result[0].qty).toBe(2)
    expect(result[0].by_date).toEqual([
      { date: '2026-12-21', qty: 2, unit: 'each' },
      { date: '2026-12-22', qty: 1, unit: 'each' },
    ])
  })

  it('keeps an unmatched line on its own single date', () => {
    const result = mergeList([line({ item_id: null, name: 'a splash of fish sauce', qty: null, unit: null, recipe_id: 'pho', date: '2026-12-23' })])
    expect(result[0].by_date).toEqual([{ date: '2026-12-23', qty: null, unit: null }])
  })
})
