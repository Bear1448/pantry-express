import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ShoppingList } from './ShoppingList'
import { todayKey, weekStartKey } from '../lib/week'

vi.mock('../lib/supabase', () => ({
  supabase: {},
}))

const {
  meMock,
  loadItemsMock,
  loadStoresMock,
  loadAislesMock,
  loadMembersMock,
  loadRecipesMock,
  loadPantryMock,
  setPantryStatusMock,
  loadListPageMock,
  loadListMock,
  addExtraMock,
  buildRecipeListMock,
  setCheckedMock,
  setHaveItMock,
  removeLineMock,
  subscribeToListMock,
  loadWithOfflineCacheMock,
  loadQueueMock,
  saveQueueMock,
} = vi.hoisted(() => ({
  meMock: vi.fn(),
  loadItemsMock: vi.fn(),
  loadStoresMock: vi.fn(),
  loadAislesMock: vi.fn(),
  loadMembersMock: vi.fn(),
  loadRecipesMock: vi.fn(),
  loadPantryMock: vi.fn(),
  setPantryStatusMock: vi.fn(),
  loadListPageMock: vi.fn(),
  loadListMock: vi.fn(),
  addExtraMock: vi.fn(),
  buildRecipeListMock: vi.fn(),
  setCheckedMock: vi.fn(),
  setHaveItMock: vi.fn(),
  removeLineMock: vi.fn(),
  subscribeToListMock: vi.fn(),
  loadWithOfflineCacheMock: vi.fn(),
  loadQueueMock: vi.fn(),
  saveQueueMock: vi.fn(),
}))

vi.mock('../lib/me', () => ({
  useMe: meMock,
}))
vi.mock('../lib/data/items', () => ({
  loadItems: loadItemsMock,
}))
vi.mock('../lib/data/stores', () => ({
  loadStores: loadStoresMock,
  loadAisles: loadAislesMock,
}))
vi.mock('../lib/data/members', () => ({
  loadMembers: loadMembersMock,
}))
vi.mock('../lib/data/recipes', () => ({
  loadRecipes: loadRecipesMock,
}))
vi.mock('../lib/data/pantry', () => ({
  loadPantry: loadPantryMock,
  setPantryStatus: setPantryStatusMock,
}))
vi.mock('../lib/data/list', () => ({
  loadListPage: loadListPageMock,
  loadList: loadListMock,
  addExtra: addExtraMock,
  buildRecipeList: buildRecipeListMock,
  setChecked: setCheckedMock,
  setHaveIt: setHaveItMock,
  removeLine: removeLineMock,
  subscribeToList: subscribeToListMock,
}))
vi.mock('../lib/offlineList', () => ({
  loadWithOfflineCache: loadWithOfflineCacheMock,
  loadQueue: loadQueueMock,
  saveQueue: saveQueueMock,
}))

function makeItem(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'onion',
    name: 'Onion',
    aliases: [],
    category_id: 'produce',
    usual_store_id: 'safeway',
    default_unit: 'each',
    is_staple: false,
    ...overrides,
  }
}

function makeLine(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'li1',
    item_id: 'onion',
    text: 'Onion',
    qty: 3,
    unit: 'each',
    store_id: null,
    source: 'recipe',
    from_recipe_ids: ['r1'],
    have_it: false,
    added_by: null,
    checked_by: null,
    checked_at: null,
    ...overrides,
  }
}

function setPage({
  lines = [makeLine()],
  items = [makeItem()],
  pantry = [],
}: {
  lines?: ReturnType<typeof makeLine>[]
  items?: ReturnType<typeof makeItem>[]
  pantry?: { id: string; item_id: string; status: string; updated_by: string | null; updated_at: string }[]
} = {}) {
  loadListPageMock.mockResolvedValue(lines)
  loadListMock.mockResolvedValue(lines)
  loadItemsMock.mockResolvedValue(items)
  loadStoresMock.mockResolvedValue({
    stores: [{ id: 'safeway', name: 'Safeway', sort_order: 1 }],
    categories: [{ id: 'produce', name: 'Produce', color: '#2E7D4A', sort_order: 1 }],
  })
  loadAislesMock.mockResolvedValue([{ category_id: 'produce', sort_order: 1 }])
  loadMembersMock.mockResolvedValue([{ id: 'm1', display_name: 'Sam', color: '#1E6B47', role: 'cook', tries_cooking: false }])
  loadRecipesMock.mockResolvedValue([{ id: 'r1', title: 'Weeknight Tacos' }])
  loadPantryMock.mockResolvedValue(pantry)
}

function renderList() {
  return render(
    <MemoryRouter>
      <ShoppingList />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  meMock.mockReset()
  loadItemsMock.mockReset()
  loadStoresMock.mockReset()
  loadAislesMock.mockReset()
  loadMembersMock.mockReset()
  loadRecipesMock.mockReset()
  loadPantryMock.mockReset()
  setPantryStatusMock.mockReset()
  loadListPageMock.mockReset()
  loadListMock.mockReset()
  addExtraMock.mockReset()
  buildRecipeListMock.mockReset()
  setCheckedMock.mockReset()
  setHaveItMock.mockReset()
  removeLineMock.mockReset()
  subscribeToListMock.mockReset()
  subscribeToListMock.mockReturnValue(() => {})
  loadWithOfflineCacheMock.mockReset()
  loadWithOfflineCacheMock.mockImplementation(async (_weekStart: string, load: () => Promise<unknown>) => ({
    data: await load(),
    offline: false,
  }))
  loadQueueMock.mockReset()
  loadQueueMock.mockResolvedValue([])
  saveQueueMock.mockReset()
  saveQueueMock.mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'onLine', { value: true, writable: true, configurable: true })
  meMock.mockReturnValue({
    status: 'signed-in',
    me: { memberId: 'm1', householdId: 'h1', displayName: 'Sam', role: 'cook', color: '#1E6B47' },
  })
})

describe('ShoppingList', () => {
  it('groups a line under its store and aisle, with its amount', async () => {
    setPage()
    renderList()
    await waitFor(() => expect(screen.getByText('Safeway')).toBeInTheDocument())
    expect(screen.getByText('Produce')).toBeInTheDocument()
    expect(screen.getByText('Onion')).toBeInTheDocument()
    expect(screen.getByText('3 each')).toBeInTheDocument()
    expect(screen.getByText('for Weeknight Tacos')).toBeInTheDocument()
  })

  it('checking a line off saves it and strikes it through', async () => {
    const user = userEvent.setup()
    setPage()
    setCheckedMock.mockResolvedValue(makeLine({ checked_at: '2026-01-01T00:00:00Z', checked_by: 'm1' }))
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Check Onion' }))

    expect(setCheckedMock).toHaveBeenCalledWith('li1', true)
    await waitFor(() => expect(screen.getByText('Onion')).toHaveClass('line-through'))
  })

  it('adding an extra saves it and shows it on the list', async () => {
    const user = userEvent.setup()
    setPage()
    addExtraMock.mockResolvedValue(makeLine({ id: 'li2', item_id: null, text: 'Birthday candles', qty: null, unit: null, source: 'extra', from_recipe_ids: [] }))
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())

    await user.type(screen.getByPlaceholderText('Add something'), 'Birthday candles')
    await user.click(screen.getByRole('button', { name: 'Add to list' }))

    expect(addExtraMock).toHaveBeenCalledWith(
      weekStartKey(todayKey()),
      expect.objectContaining({ text: 'Birthday candles', item_id: null }),
    )
    await waitFor(() => expect(screen.getByText('Birthday candles')).toBeInTheDocument())
  })

  it('Build list rebuilds the recipe lines for this week', async () => {
    const user = userEvent.setup()
    setPage()
    buildRecipeListMock.mockResolvedValue([])
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Build list' }))

    await waitFor(() => expect(buildRecipeListMock).toHaveBeenCalledWith(weekStartKey(todayKey())))
    expect(loadListMock).toHaveBeenCalled()
  })

  it('have it already saves without checking the line off', async () => {
    const user = userEvent.setup()
    setPage()
    setHaveItMock.mockResolvedValue(makeLine({ have_it: true }))
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Have it already' }))

    expect(setHaveItMock).toHaveBeenCalledWith('li1', true)
    expect(setCheckedMock).not.toHaveBeenCalled()
  })

  it('shop mode shows only what is left to buy, and can be closed', async () => {
    const user = userEvent.setup()
    setPage({
      lines: [makeLine({ id: 'li1', text: 'Onion' }), makeLine({ id: 'li2', text: 'Carrots', checked_at: '2026-01-01T00:00:00Z' })],
    })
    renderList()
    await waitFor(() => expect(screen.getByText('Safeway')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Shop' }))

    expect(screen.getByText('Onion')).toBeInTheDocument()
    expect(screen.queryByText('Carrots')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Done shopping' }))
    expect(screen.getByText('Build list')).toBeInTheDocument()
  })

  it('checking a line off while offline queues it and shows the banner', async () => {
    const user = userEvent.setup()
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true, configurable: true })
    setPage()
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())
    expect(screen.getByText(/Offline\./)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Check Onion' }))

    expect(setCheckedMock).not.toHaveBeenCalled()
    await waitFor(() => expect(saveQueueMock).toHaveBeenCalledWith([{ id: 'li1', checked: true }]))
    await waitFor(() => expect(screen.getByText('Onion')).toHaveClass('line-through'))
    expect(screen.getByText(/1 check-off will sync/)).toBeInTheDocument()
  })

  it('going back online replays the queue in order, then reloads the list', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true, configurable: true })
    setPage()
    loadQueueMock.mockResolvedValue([{ id: 'li1', checked: true }])
    renderList()
    await waitFor(() => expect(screen.getByText(/1 check-off will sync/)).toBeInTheDocument())

    setCheckedMock.mockResolvedValue(makeLine({ checked_at: '2026-01-01T00:00:00Z' }))
    Object.defineProperty(navigator, 'onLine', { value: true, writable: true, configurable: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(setCheckedMock).toHaveBeenCalledWith('li1', true))
    await waitFor(() => expect(saveQueueMock).toHaveBeenCalledWith([]))
    expect(loadListMock).toHaveBeenCalled()
  })

  it('building the list first checks staples still marked Have', async () => {
    const user = userEvent.setup()
    setPage({ items: [makeItem(), makeItem({ id: 'milk', name: 'Milk', is_staple: true })] })
    buildRecipeListMock.mockResolvedValue([])
    setPantryStatusMock.mockResolvedValue({
      id: 'p1',
      item_id: 'milk',
      status: 'low',
      updated_by: 'm1',
      updated_at: '2026-01-01T00:00:00Z',
    })
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Build list' }))

    expect(screen.getByText('Still have these?')).toBeInTheDocument()
    expect(screen.getByText('Milk')).toBeInTheDocument()
    expect(buildRecipeListMock).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Not anymore' }))
    expect(setPantryStatusMock).toHaveBeenCalledWith('milk', 'low')

    await user.click(screen.getByRole('button', { name: 'Looks good, build it' }))
    await waitFor(() => expect(buildRecipeListMock).toHaveBeenCalledWith(weekStartKey(todayKey())))
  })
})
