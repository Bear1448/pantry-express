import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ShoppingList } from './ShoppingList'
import { todayKey, weekDates, weekStartKey } from '../lib/week'

vi.mock('../lib/supabase', () => ({
  supabase: {},
}))

const {
  meMock,
  loadItemsMock,
  loadMembersMock,
  loadRecipesMock,
  loadWeekMock,
  loadPantryMock,
  setPantryStatusMock,
  loadListPageMock,
  loadListMock,
  addExtraMock,
  buildRecipeListMock,
  setCheckedMock,
  removeLineMock,
  subscribeToListMock,
  loadWithOfflineCacheMock,
  loadQueueMock,
  saveQueueMock,
} = vi.hoisted(() => ({
  meMock: vi.fn(),
  loadItemsMock: vi.fn(),
  loadMembersMock: vi.fn(),
  loadRecipesMock: vi.fn(),
  loadWeekMock: vi.fn(),
  loadPantryMock: vi.fn(),
  setPantryStatusMock: vi.fn(),
  loadListPageMock: vi.fn(),
  loadListMock: vi.fn(),
  addExtraMock: vi.fn(),
  buildRecipeListMock: vi.fn(),
  setCheckedMock: vi.fn(),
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
vi.mock('../lib/data/members', () => ({
  loadMembers: loadMembersMock,
}))
vi.mock('../lib/data/recipes', () => ({
  loadRecipes: loadRecipesMock,
}))
vi.mock('../lib/data/plan', () => ({
  loadWeek: loadWeekMock,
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
  removeLine: removeLineMock,
  subscribeToList: subscribeToListMock,
}))
vi.mock('../lib/offlineList', () => ({
  loadWithOfflineCache: loadWithOfflineCacheMock,
  loadQueue: loadQueueMock,
  saveQueue: saveQueueMock,
}))

const dates = weekDates(weekStartKey(todayKey()))
const [sunday, monday, tuesday, wednesday, thursday] = dates

function makeItem(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'onion',
    name: 'Onion',
    aliases: [],
    category_id: 'produce',
    usual_store_id: null,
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
    source: 'recipe',
    recipe_id: 'r1',
    plan_date: tuesday,
    have_it: false,
    added_by: null,
    checked_by: null,
    checked_at: null,
    ...overrides,
  }
}

function makeEntry(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'e1',
    week_start: weekStartKey(todayKey()),
    date: tuesday,
    kind: 'recipe',
    recipe_id: 'r1',
    cook_id: null,
    try_it: false,
    backup_cook_id: null,
    headcount: 4,
    cooked_at: null,
    ...overrides,
  }
}

function setPage({
  lines = [makeLine()],
  items = [makeItem()],
  entries = [makeEntry()],
  pantry = [],
}: {
  lines?: ReturnType<typeof makeLine>[]
  items?: ReturnType<typeof makeItem>[]
  entries?: ReturnType<typeof makeEntry>[]
  pantry?: { id: string; item_id: string; status: string; updated_by: string | null; updated_at: string }[]
} = {}) {
  loadListPageMock.mockResolvedValue(lines)
  loadListMock.mockResolvedValue(lines)
  loadItemsMock.mockResolvedValue(items)
  loadMembersMock.mockResolvedValue([{ id: 'm1', display_name: 'Sam', color: '#1E6B47', role: 'cook', tries_cooking: false }])
  loadRecipesMock.mockResolvedValue([{ id: 'r1', title: 'Weeknight Tacos' }])
  loadWeekMock.mockResolvedValue(entries)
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
  loadMembersMock.mockReset()
  loadRecipesMock.mockReset()
  loadWeekMock.mockReset()
  loadPantryMock.mockReset()
  setPantryStatusMock.mockReset()
  loadListPageMock.mockReset()
  loadListMock.mockReset()
  addExtraMock.mockReset()
  buildRecipeListMock.mockReset()
  setCheckedMock.mockReset()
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
  it('groups a recipe night under its own heading, with the amount on the right', async () => {
    setPage()
    renderList()
    await waitFor(() => expect(screen.getByText('Weeknight Tacos')).toBeInTheDocument())
    expect(screen.getByText('Onion')).toBeInTheDocument()
    expect(screen.getByText('3 each')).toBeInTheDocument()
  })

  it('shows a non-recipe night as a muted line, and an unplanned night linking to This Week', async () => {
    setPage({
      entries: [
        makeEntry({ id: 'e1', date: tuesday, kind: 'recipe', recipe_id: 'r1' }),
        makeEntry({ id: 'e2', date: monday, kind: 'eat_out', recipe_id: null }),
        makeEntry({ id: 'e3', date: sunday, kind: 'leftovers', recipe_id: 'r1' }),
        makeEntry({ id: 'e4', date: wednesday, kind: 'skip', recipe_id: null }),
        makeEntry({ id: 'e5', date: thursday, kind: 'skip', recipe_id: null }),
        // friday and Saturday are left with no entry at all, so only one day reads "Nothing
        // planned" -- the thing this test is actually checking for.
      ],
    })
    renderList()
    await waitFor(() => expect(screen.getByText('Weeknight Tacos')).toBeInTheDocument())
    expect(screen.getByText('Eating out')).toBeInTheDocument()
    expect(screen.getByText('Leftovers: Weeknight Tacos')).toBeInTheDocument()
    expect(screen.getAllByText('No dinner planned')).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Nothing planned' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Nothing planned' })[0]).toHaveAttribute('href', '/week')
  })

  it('shows the normal error card instead of crashing when the list fails to load', async () => {
    setPage()
    loadListPageMock.mockRejectedValue(new Error('network down'))
    renderList()
    await waitFor(() => expect(screen.getByText(/couldn.t load this page/i)).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('checking a line off saves it and dims it in place', async () => {
    const user = userEvent.setup()
    setPage()
    setCheckedMock.mockResolvedValue(makeLine({ checked_at: '2026-01-01T00:00:00Z', checked_by: 'm1' }))
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Check Onion' }))

    expect(setCheckedMock).toHaveBeenCalledWith('li1', true)
    await waitFor(() => expect(screen.getByText('Onion')).toHaveClass('text-ink-2'))
  })

  it('adding an extra saves it and shows it under Extras', async () => {
    const user = userEvent.setup()
    setPage()
    addExtraMock.mockResolvedValue(
      makeLine({ id: 'li2', item_id: null, text: 'Birthday candles', qty: null, unit: null, source: 'extra', recipe_id: null, plan_date: null }),
    )
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())

    await user.type(screen.getByPlaceholderText('Add something'), 'Birthday candles')
    await user.click(screen.getByRole('button', { name: 'Add to list' }))

    expect(addExtraMock).toHaveBeenCalledWith(
      weekStartKey(todayKey()),
      expect.objectContaining({ text: 'Birthday candles', item_id: null }),
    )
    await waitFor(() => expect(screen.getByText('Extras')).toBeInTheDocument())
    expect(screen.getByText('Birthday candles')).toBeInTheDocument()
  })

  it('Build list rebuilds the recipe lines and keeps what was already covered', async () => {
    const user = userEvent.setup()
    setPage()
    buildRecipeListMock.mockResolvedValue([])
    loadListMock.mockResolvedValue([makeLine({ checked_at: '2026-01-01T00:00:00Z', checked_by: 'm1' })])
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Build list' }))

    await waitFor(() => expect(buildRecipeListMock).toHaveBeenCalledWith(weekStartKey(todayKey())))
    await waitFor(() => expect(screen.getByText('Onion')).toHaveClass('text-ink-2'))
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
    await waitFor(() => expect(screen.getByText('Onion')).toHaveClass('text-ink-2'))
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

  it('shifts the week when the arrows are tapped', async () => {
    const user = userEvent.setup()
    setPage()
    renderList()
    await waitFor(() => expect(screen.getByText('Onion')).toBeInTheDocument())
    const before = loadWeekMock.mock.calls.length

    await user.click(screen.getByRole('button', { name: 'Next week' }))

    await waitFor(() => expect(loadWeekMock.mock.calls.length).toBeGreaterThan(before))
  })
})
