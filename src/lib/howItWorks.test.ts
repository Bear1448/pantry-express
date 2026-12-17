import { beforeEach, describe, expect, it } from 'vitest'
import { hasSeenHowItWorks, markHowItWorksSeen } from './howItWorks'

beforeEach(() => {
  localStorage.clear()
})

describe('hasSeenHowItWorks', () => {
  it('is false for a member who has never seen it', () => {
    expect(hasSeenHowItWorks('member-1')).toBe(false)
  })

  it('is true once that member has been marked', () => {
    markHowItWorksSeen('member-1')
    expect(hasSeenHowItWorks('member-1')).toBe(true)
  })

  it('is scoped per member, not shared across the whole device', () => {
    markHowItWorksSeen('member-1')
    expect(hasSeenHowItWorks('member-2')).toBe(false)
  })
})
