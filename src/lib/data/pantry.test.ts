import { describe, expect, it } from 'vitest'
import { nextStatus } from './pantry'

describe('nextStatus', () => {
  it('cycles have -> low -> out -> have', () => {
    expect(nextStatus('have')).toBe('low')
    expect(nextStatus('low')).toBe('out')
    expect(nextStatus('out')).toBe('have')
  })

  it('treats no pantry row yet as Have, so the first tap moves to Low', () => {
    expect(nextStatus(null)).toBe('low')
  })
})
