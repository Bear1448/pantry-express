import { StrictMode } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { RecipeImport } from './RecipeImport'

vi.mock('../lib/supabase', () => ({ supabase: {} }))
vi.mock('../lib/me', () => ({
  useMe: () => ({ status: 'signed-in', me: { memberId: 'sam', householdId: 'h', displayName: 'Sam', role: 'cook', color: '#000' } }),
}))
vi.mock('../lib/data/items', () => ({ loadItems: vi.fn().mockResolvedValue([]) }))
vi.mock('../lib/data/stores', () => ({ loadStores: vi.fn().mockResolvedValue({ stores: [], categories: [] }) }))

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <StrictMode>
      <MemoryRouter>{children}</MemoryRouter>
    </StrictMode>
  )
}

it('shows exactly one set of ingredients and steps after pasting a typical recipe', async () => {
  const user = userEvent.setup()
  render(<RecipeImport />, { wrapper })
  await user.click(screen.getByRole('button', { name: 'Paste text instead' }))
  await user.click(screen.getByLabelText('Recipe text'))
  await user.paste('Tomato soup\n\nIngredients\n4 tomatoes\n1 cup stock\n\nInstructions\nSimmer\nBlend')
  await user.click(screen.getByRole('button', { name: 'Review recipe' }))

  expect(await screen.findByRole('heading', { name: 'Review recipe' })).toBeInTheDocument()
  expect(screen.getAllByText('4 tomatoes')).toHaveLength(1)
  expect(screen.getAllByText('1 cup stock')).toHaveLength(1)
  expect((screen.getByLabelText('Step 1') as HTMLTextAreaElement).value).toBe('Simmer')
  expect((screen.getByLabelText('Step 2') as HTMLTextAreaElement).value).toBe('Blend')
  expect(screen.queryByLabelText('Step 3')).not.toBeInTheDocument()
})
