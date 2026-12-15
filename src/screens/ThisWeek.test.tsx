import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ThisWeek } from './ThisWeek'

vi.mock('../lib/me', () => ({
  useMe: () => ({
    status: 'signed-in',
    me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
  }),
}))

describe('ThisWeek', () => {
  it('greets the signed-in member by name', () => {
    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    expect(screen.getByText('Hey Riley!')).toBeInTheDocument()
  })
})
