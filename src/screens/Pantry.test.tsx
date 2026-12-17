import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { Pantry } from './Pantry'

vi.mock('../lib/supabase', () => ({
  supabase: {},
}))

const { meMock, loadPantryPageMock, setPantryStatusMock, addLowToListMock } = vi.hoisted(() => ({
  meMock: vi.fn(),
  loadPantryPageMock: vi.fn(),
  setPantryStatusMock: vi.fn(),
  addLowToListMock: vi.fn(),
}))

vi.mock('../lib/me', () => ({
  useMe: meMock,
}))
vi.mock('../lib/cardFound', () => ({
  useCardLongPress: () => ({}),
}))
vi.mock('../lib/data/pantry', async () => {
  const actual = await vi.importActual<typeof import('../lib/data/pantry')>('../lib/data/pantry')
  return {
    ...actual,
    loadPantryPage: loadPantryPageMock,
    setPantryStatus: setPantryStatusMock,
    addLowToList: addLowToListMock,
  }
})

function makeItem(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'milk',
    name: 'Milk',
    aliases: [],
    category_id: 'dairy',
    usual_store_id: null,
    default_unit: 'gallon',
    is_staple: true,
    ...overrides,
  }
}

function setPage({
  items = [makeItem()],
  pantry = [],
}: {
  items?: ReturnType<typeof makeItem>[]
  pantry?: { id: string; item_id: string; status: string; updated_by: string | null; updated_at: string }[]
} = {}) {
  loadPantryPageMock.mockResolvedValue({
    items,
    pantry,
    categories: [{ id: 'dairy', name: 'Dairy and eggs', color: '#3A72C4', sort_order: 3 }],
  })
}

function renderPantry() {
  return render(
    <MemoryRouter>
      <Pantry />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  meMock.mockReset()
  loadPantryPageMock.mockReset()
  setPantryStatusMock.mockReset()
  addLowToListMock.mockReset()
  meMock.mockReturnValue({
    status: 'signed-in',
    me: { memberId: 'm1', householdId: 'h1', displayName: 'Sam', role: 'cook', color: '#1E6B47' },
  })
})

describe('Pantry', () => {
  it('shows a staple as Have by default, with no pantry row yet', async () => {
    setPage()
    renderPantry()
    await waitFor(() => expect(screen.getByText('Milk')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Milk: Have. Tap to change.' })).toBeInTheDocument()
  })

  it('tapping a chip cycles its status', async () => {
    const user = userEvent.setup()
    setPage()
    setPantryStatusMock.mockResolvedValue({ id: 'p1', item_id: 'milk', status: 'low', updated_by: 'm1', updated_at: '2026-01-01' })
    renderPantry()
    await waitFor(() => expect(screen.getByText('Milk')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Milk: Have. Tap to change.' }))

    expect(setPantryStatusMock).toHaveBeenCalledWith('milk', 'low')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Milk: Low. Tap to change.' })).toBeInTheDocument())
  })

  it('groups a tracked, non-staple item under its category', async () => {
    setPage({
      items: [makeItem({ id: 'eggs', name: 'Eggs', is_staple: false })],
      pantry: [{ id: 'p1', item_id: 'eggs', status: 'low', updated_by: null, updated_at: '2026-01-01' }],
    })
    renderPantry()
    await waitFor(() => expect(screen.getByText('Eggs')).toBeInTheDocument())
    expect(screen.getByText('Dairy and eggs')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Eggs: Low. Tap to change.' })).toBeInTheDocument()
  })

  it('Add Low and Out to the list adds this week’s lines', async () => {
    const user = userEvent.setup()
    setPage()
    addLowToListMock.mockResolvedValue([])
    renderPantry()
    await waitFor(() => expect(screen.getByText('Milk')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Add Low and Out to the list' }))

    await waitFor(() => expect(addLowToListMock).toHaveBeenCalled())
    expect(screen.getByText(/Added to this week/)).toBeInTheDocument()
  })
})
