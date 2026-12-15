import { expect, it } from 'vitest'
import { categoryTextColor } from './categoryColor'

it.each([
  ['#2E7D4A', 'text-white'],
  ['#C2412D', 'text-white'],
  ['#3A72C4', 'text-white'],
  ['#9A5F12', 'text-white'],
  ['#B3366F', 'text-white'],
  ['#2C7F8F', 'text-white'],
  ['#8A6F4E', 'text-white'],
  ['#B9E769', 'text-ink'],
  ['#F4C552', 'text-ink'],
  ['#F7A8C4', 'text-ink'],
  ['#8EC9F2', 'text-ink'],
  ['#7A4FB0', 'text-white'],
  ['#C3B1FA', 'text-ink'],
  ['#5E6862', 'text-white'],
  ['#767676', 'text-white'],
  ['#777777', 'text-ink'],
])('chooses the category text for %s', (color, expected) => {
  expect(categoryTextColor(color)).toBe(expected)
})
