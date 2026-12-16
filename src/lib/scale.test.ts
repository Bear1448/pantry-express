import { describe, expect, it } from 'vitest'
import { formatQty, isCounted, pluralUnit, scaleQty } from './scale'

describe('isCounted', () => {
  it('treats no unit as counted', () => {
    expect(isCounted(null)).toBe(true)
  })

  it('treats each, can and clove as counted', () => {
    expect(isCounted('each')).toBe(true)
    expect(isCounted('can')).toBe(true)
    expect(isCounted('clove')).toBe(true)
  })

  it('treats a measured unit as not counted', () => {
    expect(isCounted('cup')).toBe(false)
    expect(isCounted('lb')).toBe(false)
  })
})

describe('scaleQty', () => {
  it('scales up with the headcount to servings ratio', () => {
    expect(scaleQty(2, 4, 8)).toBe(4)
  })

  it('scales down', () => {
    expect(scaleQty(4, 8, 4)).toBe(2)
  })

  it('rounds counted things up', () => {
    expect(scaleQty(2, 4, 5, true)).toBe(3)
  })

  it('leaves an exact counted scale alone', () => {
    expect(scaleQty(2, 4, 8, true)).toBe(4)
  })

  it('never scales a counted thing below 1', () => {
    expect(scaleQty(1, 8, 1, true)).toBe(1)
  })

  it('handles a huge scale', () => {
    expect(scaleQty(10, 1, 50)).toBe(500)
  })

  it('keeps the original quantity when scaling fails', () => {
    expect(scaleQty(2, 0, 4)).toBe(2)
    expect(scaleQty(2, 0, 4, true)).toBe(2)
    expect(scaleQty(3, 4, NaN)).toBe(3)
    expect(scaleQty(1e308, 1, 2)).toBe(1e308)
    expect(scaleQty(1e308, 8, 8)).toBe(1e308)
    expect(scaleQty(Number.MIN_VALUE, 8, 1)).toBe(Number.MIN_VALUE)
  })
})

describe('formatQty', () => {
  it('shows whole numbers plain', () => {
    expect(formatQty(4)).toBe('4')
  })

  it('shows a friendly fraction', () => {
    expect(formatQty(0.333)).toBe('1/3')
    expect(formatQty(0.5)).toBe('1/2')
    expect(formatQty(0.75)).toBe('3/4')
    expect(formatQty(0.125)).toBe('1/8')
    expect(formatQty(0.667)).toBe('2/3')
  })

  it('combines a whole number and a fraction', () => {
    expect(formatQty(2.5)).toBe('2 1/2')
    expect(formatQty(1.25)).toBe('1 1/4')
  })

  it('rounds a near-whole scale instead of leaving a tiny fraction', () => {
    expect(formatQty(1.99)).toBe('2')
    expect(formatQty(2.01)).toBe('2')
  })

  it('falls back to a decimal when nothing close matches', () => {
    expect(formatQty(1.29)).toBe('1.29')
  })

  it('marks measured quantities below an eighth without rounding up', () => {
    expect(formatQty(scaleQty(1 / 8, 8, 1))).toBe('< 1/8')
    expect(formatQty(0.12499)).toBe('< 1/8')
    expect(formatQty(1 / 8)).toBe('1/8')
    expect(formatQty(scaleQty(1, 50, 1, true))).toBe('1')
  })

  it('lets the recipe show the original line for an invalid source quantity', () => {
    expect(formatQty(0)).toBe('0')
    expect(formatQty(-1)).toBe('0')
    expect(formatQty(NaN)).toBe('')
    expect(formatQty(Infinity)).toBe('')
  })

  it('shows a huge amount plain', () => {
    expect(formatQty(500)).toBe('500')
  })
})

describe('pluralUnit', () => {
  it('keeps the singular at one and below', () => {
    expect(pluralUnit('cup', 1)).toBe('cup')
    expect(pluralUnit('cup', 0.5)).toBe('cup')
  })

  it('pluralizes over one', () => {
    expect(pluralUnit('cup', 2)).toBe('cups')
    expect(pluralUnit('clove', 1.5)).toBe('cloves')
  })

  it('handles the -es and -ies endings', () => {
    expect(pluralUnit('box', 2)).toBe('boxes')
    expect(pluralUnit('pinch', 2)).toBe('pinches')
    expect(pluralUnit('dash', 2)).toBe('dashes')
    expect(pluralUnit('bunch', 2)).toBe('bunches')
  })

  it('never pluralizes abbreviations or each', () => {
    expect(pluralUnit('oz', 2)).toBe('oz')
    expect(pluralUnit('g', 2)).toBe('g')
    expect(pluralUnit('kg', 2)).toBe('kg')
    expect(pluralUnit('ml', 2)).toBe('ml')
    expect(pluralUnit('l', 2)).toBe('l')
    expect(pluralUnit('fl oz', 2)).toBe('fl oz')
    expect(pluralUnit('each', 2)).toBe('each')
  })
})
