import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { Settings } from './Settings'

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { signOut: vi.fn() } },
}))

vi.mock('../lib/me', () => ({
  useMe: () => ({
    status: 'signed-in',
    me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
  }),
}))

describe('Settings', () => {
  it('hides the Cards section when the member has no cards', () => {
    render(
      <MemoryRouter>
        <Settings />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('heading', { name: 'Cards' })).not.toBeInTheDocument()
  })
})
