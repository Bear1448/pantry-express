import { describe, expect, it } from 'vitest'
import { contrastWithWhite, memberColorForWhiteText } from './memberColor'
import { contrastWithWhite as contrastWithWhiteScript } from '../../scripts/lib.mjs'

describe('contrastWithWhite', () => {
  it('agrees with the script version used by scripts/members.mjs', () => {
    expect(contrastWithWhite('#FFE9A8')).toBeCloseTo(contrastWithWhiteScript('#FFE9A8'), 5)
  })

  it('is low for a pale color and high for a dark one', () => {
    expect(contrastWithWhite('#FFE9A8')).toBeLessThan(4.5)
    expect(contrastWithWhite('#18211C')).toBeGreaterThan(4.5)
  })
})

describe('memberColorForWhiteText', () => {
  it('leaves a color alone once it already passes 4.5:1', () => {
    expect(memberColorForWhiteText('#1E6B47')).toBe('#1E6B47')
  })

  it('darkens a pale color like #FFE9A8 until white text passes 4.5:1', () => {
    const safe = memberColorForWhiteText('#FFE9A8')
    expect(safe).not.toBe('#FFE9A8')
    expect(contrastWithWhite(safe)).toBeGreaterThanOrEqual(4.5)
  })
})
