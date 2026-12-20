import { StrictMode } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { RecipeImport } from './RecipeImport'
import { importRecipe } from '../lib/data/importRecipe'

vi.mock('../lib/supabase', () => ({ supabase: {} }))
vi.mock('../lib/me', () => ({
  useMe: () => ({ status: 'signed-in', me: { memberId: 'sam', householdId: 'h', displayName: 'Sam', role: 'cook', color: '#000' } }),
}))
vi.mock('../lib/data/items', () => ({ loadItems: vi.fn().mockResolvedValue([]) }))
vi.mock('../lib/data/stores', () => ({ loadStores: vi.fn().mockResolvedValue({ stores: [], categories: [] }) }))
vi.mock('../lib/data/importRecipe', () => ({ importRecipe: vi.fn() }))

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

it('offers a one-tap way through when a link import fails, and never dead-ends', async () => {
  vi.mocked(importRecipe).mockResolvedValue({ error: 'That site blocked us. Try pasting the recipe text.' })
  const user = userEvent.setup()
  render(<RecipeImport />, { wrapper })
  await user.type(screen.getByLabelText('Recipe link'), 'https://example.test/soup')
  await user.click(screen.getByRole('button', { name: 'Import' }))

  expect(await screen.findByText('That site blocked us. Try pasting the recipe text.')).toBeInTheDocument()
  const askButton = screen.getByRole('button', { name: 'Ask Claude to read it' })
  const pasteButton = screen.getByRole('button', { name: 'Paste recipe text' })

  await user.click(askButton)
  expect(screen.getByRole('heading', { name: 'Ask Claude to read it' })).toBeInTheDocument()
  expect((screen.getByLabelText('Prompt to paste into Claude') as HTMLTextAreaElement).value).toContain(
    'https://example.test/soup',
  )

  const answer = JSON.stringify({
    title: 'Tomato Soup', servings: 4, ingredients: ['4 tomatoes'], steps: ['Simmer'],
    totalMinutes: 20, imageUrl: null,
  })
  await user.click(screen.getByLabelText("Paste Claude's answer here"))
  await user.paste(answer)
  await user.click(screen.getByRole('button', { name: 'Check answer' }))

  expect(await screen.findByRole('heading', { name: 'Review recipe' })).toBeInTheDocument()
  expect(pasteButton).toBeDefined()
})

it('lets "Paste recipe text" from the error card switch straight to the paste form', async () => {
  vi.mocked(importRecipe).mockResolvedValue({ error: 'Try pasting the recipe text.' })
  const user = userEvent.setup()
  render(<RecipeImport />, { wrapper })
  await user.type(screen.getByLabelText('Recipe link'), 'https://example.test/soup')
  await user.click(screen.getByRole('button', { name: 'Import' }))

  await user.click(await screen.findByRole('button', { name: 'Paste recipe text' }))
  expect(screen.getByLabelText('Recipe text')).toBeInTheDocument()
})
