import { describe, expect, it } from 'vitest'
import { isValidPin, loginEmail, pinErrorMessage, pinRuleError, pinToPassword } from './pin'
import { pinToPassword as pinToPasswordScript } from '../../scripts/lib.mjs'

describe('pinToPassword', () => {
  it('stretches a pin with the suffix', () => {
    expect(pinToPassword('482913', 'our-suffix')).toBe('pin:482913:our-suffix')
  })

  it('agrees with the script version used by scripts/members.mjs', () => {
    expect(pinToPassword('482913', 'our-suffix')).toBe(pinToPasswordScript('482913', 'our-suffix'))
  })
})

describe('isValidPin', () => {
  it('accepts 4 to 6 digits', () => {
    expect(isValidPin('1234')).toBe(true)
    expect(isValidPin('12345')).toBe(true)
    expect(isValidPin('123456')).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isValidPin('123')).toBe(false)
    expect(isValidPin('1234567')).toBe(false)
    expect(isValidPin('12a4')).toBe(false)
    expect(isValidPin('')).toBe(false)
  })
})

describe('loginEmail', () => {
  it('plus-addresses the login slug onto the base email', () => {
    expect(loginEmail('sam', 'you@gmail.com')).toBe('you+sam@gmail.com')
  })

  it('throws for a base email with no @', () => {
    expect(() => loginEmail('sam', 'not-an-email')).toThrow()
  })
})

describe('pinRuleError', () => {
  it('accepts 4 to 6 digits for a cook or helper', () => {
    expect(pinRuleError('1234', 'cook')).toBe('')
    expect(pinRuleError('123456', 'helper')).toBe('')
  })

  it('rejects a bad format before checking role', () => {
    expect(pinRuleError('12a4', 'cook')).toBe('PIN must be 4 to 6 digits.')
    expect(pinRuleError('123', 'admin')).toBe('PIN must be 4 to 6 digits.')
  })

  it('requires an admin to use exactly 6 digits', () => {
    expect(pinRuleError('1234', 'admin')).toBe('Admins must use a 6-digit PIN.')
    expect(pinRuleError('482913', 'admin')).toBe('')
  })
})

describe('pinErrorMessage', () => {
  it('has no message when there is no error', () => {
    expect(pinErrorMessage(null)).toBe('')
    expect(pinErrorMessage(undefined)).toBe('')
  })

  it('is friendly about a wrong pin', () => {
    expect(pinErrorMessage({ status: 400 })).toBe("That PIN didn't work. Try again.")
  })

  it('is friendly about rate limiting', () => {
    expect(pinErrorMessage({ status: 429 })).toBe('Too many tries. Wait a minute and try again.')
  })

  it('falls back to a connection message for anything else', () => {
    expect(pinErrorMessage({ status: 500 })).toBe("Couldn't connect. Check your signal and try again.")
  })
})
