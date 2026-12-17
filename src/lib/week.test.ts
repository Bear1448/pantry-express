import { describe, expect, it } from 'vitest'
import { fromDateKey, nextDateKey, pickRotationRecipe, shiftDateKey, shiftWeek, toDateKey, weekDates, weekStartKey } from './week'

describe('toDateKey / fromDateKey', () => {
  it('round-trips a date', () => {
    expect(toDateKey(fromDateKey('2026-03-05'))).toBe('2026-03-05')
  })

  it('pads single-digit months and days', () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('weekStartKey', () => {
  it('leaves a Sunday alone', () => {
    expect(weekStartKey('2026-12-13')).toBe('2026-12-13')
  })

  it('finds the Sunday before any other day', () => {
    expect(weekStartKey('2026-12-19')).toBe('2026-12-13') // Saturday
    expect(weekStartKey('2026-12-16')).toBe('2026-12-13') // Wednesday
  })

  it('crosses a month boundary', () => {
    expect(weekStartKey('2026-04-01')).toBe('2026-03-29') // Wednesday, week starts the Sunday before
  })

  it('crosses a year boundary', () => {
    expect(weekStartKey('2027-01-01')).toBe('2026-12-27')
  })
})

describe('weekDates', () => {
  it('lists seven dates starting from the given Sunday', () => {
    expect(weekDates('2026-12-13')).toEqual([
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
    ])
  })

  it('crosses a month boundary', () => {
    expect(weekDates('2026-02-22')).toEqual([
      '2026-02-22',
      '2026-02-23',
      '2026-02-24',
      '2026-02-25',
      '2026-02-26',
      '2026-02-27',
      '2026-02-28',
    ])
  })

  it('crosses a year boundary', () => {
    expect(weekDates('2026-12-27')).toEqual([
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
  })
})

describe('shiftWeek', () => {
  it('moves forward a week', () => {
    expect(shiftWeek('2026-12-13', 1)).toBe('2026-12-20')
  })

  it('moves back a week across a year boundary', () => {
    expect(shiftWeek('2026-12-27', -1)).toBe('2026-12-20')
    expect(shiftWeek('2027-01-03', -1)).toBe('2026-12-27')
  })

  it('zero is a no-op', () => {
    expect(shiftWeek('2026-12-13', 0)).toBe('2026-12-13')
  })
})

describe('nextDateKey', () => {
  it('moves forward a day, crossing a month', () => {
    expect(nextDateKey('2026-02-28')).toBe('2026-03-01')
  })

  it('crosses a year', () => {
    expect(nextDateKey('2026-12-31')).toBe('2027-01-01')
  })
})

describe('shiftDateKey', () => {
  it('moves forward, crossing a month', () => {
    expect(shiftDateKey('2026-02-27', 3)).toBe('2026-03-02')
  })

  it('moves backward, crossing a year', () => {
    expect(shiftDateKey('2027-01-02', -5)).toBe('2026-12-28')
  })

  it('zero is a no-op', () => {
    expect(shiftDateKey('2026-12-13', 0)).toBe('2026-12-13')
  })
})

describe('pickRotationRecipe', () => {
  it('returns null for an empty rotation', () => {
    expect(pickRotationRecipe([], new Map())).toBeNull()
  })

  it('picks the only recipe', () => {
    expect(pickRotationRecipe(['a'], new Map())).toBe('a')
  })

  it('prefers a recipe never made over one that has been', () => {
    const lastCooked = new Map([
      ['a', '2026-11-01'],
      ['b', null],
    ])
    expect(pickRotationRecipe(['a', 'b'], lastCooked)).toBe('b')
  })

  it('prefers the one made longer ago', () => {
    const lastCooked = new Map([
      ['a', '2026-11-20'],
      ['b', '2026-11-01'],
    ])
    expect(pickRotationRecipe(['a', 'b'], lastCooked)).toBe('b')
  })

  it('keeps the first recipe on a tie, including never-made ties', () => {
    expect(pickRotationRecipe(['a', 'b'], new Map())).toBe('a')
    const lastCooked = new Map([
      ['a', '2026-11-01'],
      ['b', '2026-11-01'],
    ])
    expect(pickRotationRecipe(['a', 'b'], lastCooked)).toBe('a')
  })

  it('picks from a rotation of more than two', () => {
    const lastCooked = new Map([
      ['a', '2026-11-20'],
      ['b', '2026-11-01'],
      ['c', null],
    ])
    expect(pickRotationRecipe(['a', 'b', 'c'], lastCooked)).toBe('c')
  })
})
