import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RecipeDetail } from './RecipeDetail'

vi.mock('../lib/supabase', () => ({ supabase: {} }))
vi.mock('../lib/cardFound', () => ({ useCardLongPress: () => ({}) }))

const { meMock, loadRecipePageMock, retireRecipeMock } = vi.hoisted(() => ({
  meMock: vi.fn(),
  loadRecipePageMock: vi.fn(),
  retireRecipeMock: vi.fn(),
}))

vi.mock('../lib/me', () => ({ useMe: meMock }))
vi.mock('../lib/data/recipes', async () => {
  const actual = await vi.importActual<typeof import('../lib/data/recipes')>('../lib/data/recipes')
  return { ...actual, loadRecipePage: loadRecipePageMock, retireRecipe: retireRecipeMock }
})

const recipe = {
  id: 'r1', title: 'Tomato Soup', servings: 4, difficulty: 'easy' as const, makes_leftovers: false,
  tags: [], steps: ['Simmer'], notes: null, source: 'manual' as const, source_url: null,
  image_url: null, total_minutes: null, status: 'active' as const, created_by: null,
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/recipes/r1']}>
      <Routes>
        <Route path="/recipes/:id" element={<RecipeDetail />} />
        <Route path="/recipes" element={<p>Recipes list</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  loadRecipePageMock.mockResolvedValue({ recipe, ingredients: [], ratings: [], items: [], headcount: 4 })
  retireRecipeMock.mockResolvedValue(undefined)
  vi.spyOn(window, 'confirm')
})

afterEach(() => {
  vi.restoreAllMocks()
})

it('shows Edit, but not Delete, to a helper', async () => {
  meMock.mockReturnValue({ status: 'signed-in', me: { memberId: 'sam', householdId: 'h', displayName: 'Sam', role: 'helper', color: '#000' } })
  renderDetail()
  expect(await screen.findByRole('link', { name: 'Edit recipe' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Delete recipe/ })).not.toBeInTheDocument()
})

it('shows Edit and Delete to a cook, and deletes after confirming, naming the recipe', async () => {
  meMock.mockReturnValue({ status: 'signed-in', me: { memberId: 'riley', householdId: 'h', displayName: 'Riley', role: 'cook', color: '#000' } })
  vi.mocked(window.confirm).mockReturnValue(true)
  const user = userEvent.setup()
  renderDetail()

  const deleteButton = await screen.findByRole('button', { name: 'Delete recipe' })
  await user.click(deleteButton)

  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Tomato Soup'))
  await waitFor(() => expect(retireRecipeMock).toHaveBeenCalledWith('r1'))
  expect(await screen.findByText('Recipes list')).toBeInTheDocument()
})

it('does nothing if the delete confirm is cancelled', async () => {
  meMock.mockReturnValue({ status: 'signed-in', me: { memberId: 'morgan', householdId: 'h', displayName: 'Morgan', role: 'admin', color: '#000' } })
  vi.mocked(window.confirm).mockReturnValue(false)
  const user = userEvent.setup()
  renderDetail()

  const deleteButton = await screen.findByRole('button', { name: 'Delete recipe' })
  await user.click(deleteButton)

  expect(window.confirm).toHaveBeenCalled()
  expect(retireRecipeMock).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Delete recipe' })).toBeInTheDocument()
})
