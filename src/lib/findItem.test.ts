import { it, expect } from 'vitest'
import { findItem } from './findItem'

const items = ['Onion', 'Green onion', 'Eggs', 'Tomato', 'Strawberries', 'Cookies', 'Asparagus'].map(
  (name) => ({ name, aliases: name === 'Green onion' ? ['Scallion'] : [] }),
)
it.each([
  ['  ONIONS ', 0],
  ['green   onions', 1],
  ['Scallions', 1],
  ['egg', 2],
  ['tomatoes', 3],
  ['strawberry', 4],
  ['cookie', 5],
  ['asparagus', 6],
] as const)('matches %s', (input, index) => {
  expect(findItem(input, items)).toBe(items[index])
})
it('prefers an exact name over an alias and ignores partial words', () => {
  const exact = { name: 'Scallion', aliases: [] }
  expect(findItem('scallion', [...items, exact])).toBe(exact)
  expect(findItem('on', items)).toBeUndefined()
  expect(findItem(' ', items)).toBeUndefined()
})
