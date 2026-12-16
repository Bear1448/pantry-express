import { expect, it } from 'vitest'
import { newItems, parseBulkLines } from './recipeLines'

it('matches quantities and notes by alias and plural without losing the line', () => {
  const items = [{ id: '1', name: 'Green onion', aliases: ['scallion'], category_id: 'produce',
    usual_store_id: null, default_unit: 'each', is_staple: false }]
  const [line] = parseBulkLines('1½ cups chopped scallions, rinsed', items)
  expect(line).toMatchObject({ raw_text: '1½ cups chopped scallions, rinsed', qty: 1.5,
    unit: 'cup', note: 'chopped, rinsed', item_id: '1' })
  expect(newItems([line])).toEqual([])
})

it('groups unknown names once and respects manual matches', () => {
  const lines = parseBulkLines('2 pears\n1 pear, sliced\nPEAR\n1 cup stock', [])
  lines[3].item_id = 'manual'
  expect(newItems(lines)).toEqual([{ name: 'pears', aliases: [], ids: lines.slice(0, 3).map((l) => l.id) }])
})

it.each(['1 1/0 cup sugar', '0 cups salt', '2', '???'])('keeps %s as text', (raw_text) => {
  const lines = parseBulkLines(raw_text, [])
  expect(lines[0]).toMatchObject({ raw_text, qty: null, unit: null, note: null, item_id: null })
  expect(newItems(lines)).toEqual([])
})
