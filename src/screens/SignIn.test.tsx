import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MeProvider } from '../lib/me'
import { SignIn } from './SignIn'

const { mockSupabase, authStateCallbacks } = vi.hoisted(() => {
  const authStateCallbacks: Array<(event: string, session: unknown) => void> = []

  const mockSupabase = {
    auth: {
      onAuthStateChange: vi.fn((cb: (event: string, session: unknown) => void) => {
        authStateCallbacks.push(cb)
        cb('INITIAL_SESSION', null)
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      }),
      signInWithPassword: vi.fn(async () => {
        authStateCallbacks.forEach((cb) => cb('SIGNED_IN', { user: { id: 'user-1' } }))
        return { error: null }
      }),
    },
    rpc: vi.fn(async (name: string) => {
      if (name === 'sign_in_roster') {
        return {
          data: [{ id: 'm1', display_name: 'Riley', login_slug: 'riley', color: '#2F7D4F', sort_order: 0 }],
          error: null,
        }
      }
      return { data: null, error: null }
    }),
    from: vi.fn(() => {
      const builder = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn(async () => ({
          data: { id: 'm1', household_id: 'h1', display_name: 'Riley', role: 'cook', color: '#2F7D4F' },
          error: null,
        })),
      }
      return builder
    }),
  }

  return { mockSupabase, authStateCallbacks }
})

vi.mock('../lib/supabase', () => ({ supabase: mockSupabase }))

function renderSignIn() {
  return render(
    <MemoryRouter initialEntries={['/signin']}>
      <MeProvider>
        <Routes>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/week" element={<div>This Week</div>} />
        </Routes>
      </MeProvider>
    </MemoryRouter>,
  )
}

describe('SignIn', () => {
  beforeEach(() => {
    authStateCallbacks.length = 0
    vi.stubEnv('VITE_LOGIN_EMAIL', 'you@example.test')
    vi.stubEnv('VITE_PIN_SUFFIX', 'test-suffix')
  })

  it('shows name tiles from the roster', async () => {
    renderSignIn()
    expect(await screen.findByRole('button', { name: 'Riley' })).toBeInTheDocument()
  })

  it('signs in and routes to This Week', async () => {
    const user = userEvent.setup()
    renderSignIn()

    await user.click(await screen.findByRole('button', { name: 'Riley' }))
    for (const digit of ['1', '2', '3', '4']) {
      await user.click(screen.getByRole('button', { name: digit }))
    }
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('This Week')).toBeInTheDocument()
  })
})
