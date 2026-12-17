import { describe, expect, it } from 'vitest'
import { isHaventHadInAWhile } from './recipeStats'

const TODAY = '2026-12-17'

describe('isHaventHadInAWhile', () => {
  it('is false for a recipe never rated up', () => {
    expect(isHaventHadInAWhile({ score: 0, lastMade: null }, TODAY)).toBe(false)
    expect(isHaventHadInAWhile({ score: -1, lastMade: null }, TODAY)).toBe(false)
  })

  it('is true for a liked recipe never made', () => {
    expect(isHaventHadInAWhile({ score: 1, lastMade: null }, TODAY)).toBe(true)
  })

  it('is true once it has been 21 days or more', () => {
    expect(isHaventHadInAWhile({ score: 1, lastMade: '2026-11-26' }, TODAY)).toBe(true)
  })

  it('is false inside the 21-day window', () => {
    expect(isHaventHadInAWhile({ score: 1, lastMade: '2026-11-27' }, TODAY)).toBe(false)
  })
})
