import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RecipeForm } from './RecipeForm'

vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { meMock, loadItemsMock, loadStoresMock, loadRecipeMock, saveRecipeMock } = vi.hoisted(() => ({
  meMock: vi.fn(),
  loadItemsMock: vi.fn(),
  loadStoresMock: vi.fn(),
  loadRecipeMock: vi.fn(),
  saveRecipeMock: vi.fn(),
}))

vi.mock('../lib/me', () => ({ useMe: meMock }))
vi.mock('../lib/data/items', () => ({ loadItems: loadItemsMock }))
vi.mock('../lib/data/stores', () => ({ loadStores: loadStoresMock }))
vi.mock('../lib/data/recipes', async () => {
  const actual = await vi.importActual<typeof import('../lib/data/recipes')>('../lib/data/recipes')
  return { ...actual, loadRecipe: loadRecipeMock, saveRecipe: saveRecipeMock }
})

const recipe = {
  id: 'r1', title: 'Tomato soup', servings: 4, difficulty: 'easy' as const, makes_leftovers: false,
  tags: [], steps: ['Simmer', 'Blend'], notes: null, source: 'manual' as const, source_url: null,
  image_url: null, total_minutes: null, status: 'active' as const, created_by: null,
}
const ingredients = [
  { id: 'i1', recipe_id: 'r1', sort_order: 0, raw_text: '4 tomatoes', qty: 4, unit: null, item_id: null, note: null, optional: false },
  { id: 'i2', recipe_id: 'r1', sort_order: 1, raw_text: '1 cup stock', qty: 1, unit: 'cup', item_id: null, note: null, optional: false },
]

function renderEdit() {
  return render(
    <MemoryRouter initialEntries={['/recipes/r1/edit']}>
      <Routes>
        <Route path="/recipes/:id/edit" element={<RecipeForm />} />
        <Route path="/recipes/:id" element={<p>Recipe page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function renderNew() {
  return render(
    <MemoryRouter initialEntries={['/recipes/new']}>
      <Routes>
        <Route path="/recipes/new" element={<RecipeForm />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  meMock.mockReturnValue({ status: 'signed-in', me: { memberId: 'sam', householdId: 'h', displayName: 'Sam', role: 'cook', color: '#000' } })
  loadItemsMock.mockResolvedValue([])
  loadStoresMock.mockResolvedValue({ stores: [], categories: [] })
  loadRecipeMock.mockResolvedValue({ recipe, ingredients })
  saveRecipeMock.mockResolvedValue({ ...recipe, id: 'r1' })
})

afterEach(() => {
  vi.restoreAllMocks()
})

it('loads an existing recipe into editable ingredient and step rows', async () => {
  renderEdit()
  expect(await screen.findByDisplayValue('Tomato soup')).toBeInTheDocument()
  expect(screen.getByText('4 tomatoes')).toBeInTheDocument()
  expect(screen.getByText('1 cup stock')).toBeInTheDocument()
  expect((screen.getByLabelText('Step 1') as HTMLTextAreaElement).value).toBe('Simmer')
  expect((screen.getByLabelText('Step 2') as HTMLTextAreaElement).value).toBe('Blend')
})

it('reorders and removes ingredient rows', async () => {
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Tomato soup')

  const ingredientList = () => screen.getByRole('list', { name: 'Ingredient matches' })

  await user.click(screen.getByRole('button', { name: 'Move 4 tomatoes down' }))
  let rows = within(ingredientList()).getAllByRole('listitem')
  expect(rows[0]).toHaveTextContent('1 cup stock')
  expect(rows[1]).toHaveTextContent('4 tomatoes')

  await user.click(screen.getByRole('button', { name: 'Remove 1 cup stock' }))
  rows = within(ingredientList()).getAllByRole('listitem')
  expect(rows).toHaveLength(1)
  expect(screen.queryByText('1 cup stock')).not.toBeInTheDocument()
})

it('adds, reorders and removes step rows', async () => {
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Tomato soup')

  await user.click(screen.getByRole('button', { name: 'Add step' }))
  await user.type(screen.getByLabelText('Step 3'), 'Serve hot')
  expect((screen.getByLabelText('Step 3') as HTMLTextAreaElement).value).toBe('Serve hot')

  await user.click(screen.getByRole('button', { name: 'Move step 3 up' }))
  expect((screen.getByLabelText('Step 2') as HTMLTextAreaElement).value).toBe('Serve hot')
  expect((screen.getByLabelText('Step 3') as HTMLTextAreaElement).value).toBe('Blend')

  await user.click(screen.getByRole('button', { name: 'Remove step 1' }))
  expect((screen.getByLabelText('Step 1') as HTMLTextAreaElement).value).toBe('Serve hot')
  expect(screen.queryByLabelText('Step 3')).not.toBeInTheDocument()
})

it('fixes a wrong ingredient match', async () => {
  loadItemsMock.mockResolvedValue([{ id: 'item-tomato', name: 'Tomato', aliases: [], category_id: 'c1', usual_store_id: null, default_unit: 'each', is_staple: false }])
  loadRecipeMock.mockResolvedValue({
    recipe,
    ingredients: [{ ...ingredients[0], item_id: 'wrong-id' }],
  })
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Tomato soup')

  const select = screen.getByLabelText('Matched item for 4 tomatoes')
  await user.selectOptions(select, 'Tomato')
  expect((select as HTMLSelectElement).value).toBe('item-tomato')
})

it('warns before leaving with unsaved changes, and not when nothing changed', async () => {
  const confirmSpy = vi.spyOn(window, 'confirm')
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Tomato soup')

  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(confirmSpy).not.toHaveBeenCalled()
  expect(await screen.findByText('Recipe page')).toBeInTheDocument()

  renderEdit()
  await user.type(await screen.findByDisplayValue('Tomato soup'), ' with basil')
  confirmSpy.mockReturnValue(false)
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(confirmSpy).toHaveBeenCalled()
  expect(screen.getByDisplayValue('Tomato soup with basil')).toBeInTheDocument()

  confirmSpy.mockReturnValue(true)
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByDisplayValue('Tomato soup with basil')).not.toBeInTheDocument())
})

it('saves a new recipe with its steps and ingredient lines in order', async () => {
  const user = userEvent.setup()
  renderNew()
  await screen.findByPlaceholderText('Weeknight tacos')

  await user.type(screen.getByPlaceholderText('Weeknight tacos'), 'Garlic bread')
  await user.type(screen.getByLabelText(/^Ingredients/), '1 loaf bread')
  await user.click(screen.getByRole('button', { name: 'Add lines' }))
  await user.click(screen.getByRole('button', { name: 'Add step' }))
  await user.type(screen.getByLabelText('Step 1'), 'Toast it')
  await user.click(screen.getByRole('button', { name: 'Save recipe' }))

  await waitFor(() => expect(saveRecipeMock).toHaveBeenCalledTimes(1))
  const [fields, lines] = saveRecipeMock.mock.calls[0]
  expect(fields.title).toBe('Garlic bread')
  expect(fields.steps).toEqual(['Toast it'])
  expect(lines).toHaveLength(1)
  expect(lines[0].raw_text).toBe('1 loaf bread')
})
