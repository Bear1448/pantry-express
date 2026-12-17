import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { ThisWeek } from './ThisWeek'
import { nextDateKey, todayKey, weekDates, weekStartKey } from '../lib/week'

vi.mock('../lib/supabase', () => ({
  supabase: {},
}))

const { meMock, loadWeekPageMock, markCookedMock, savePlanEntryMock } = vi.hoisted(() => ({
  meMock: vi.fn(),
  loadWeekPageMock: vi.fn(),
  markCookedMock: vi.fn(),
  savePlanEntryMock: vi.fn(),
}))

vi.mock('../lib/me', () => ({
  useMe: meMock,
}))

vi.mock('../lib/cardFound', () => ({
  useCardLongPress: () => ({}),
}))

vi.mock('../lib/data/plan', () => ({
  loadWeekPage: loadWeekPageMock,
  markCooked: markCookedMock,
  savePlanEntry: savePlanEntryMock,
}))

function signedInAs(overrides: Partial<{ memberId: string; displayName: string; role: string }> = {}) {
  return {
    status: 'signed-in',
    me: {
      memberId: 'm1',
      householdId: 'h1',
      displayName: 'Riley',
      role: 'cook',
      color: '#2F7D4F',
      ...overrides,
    },
  }
}

function makeRecipe(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'r1',
    title: 'Weeknight Tacos',
    difficulty: 'easy',
    makes_leftovers: false,
    status: 'active',
    ...overrides,
  }
}

function makeMember(overrides: Partial<Record<string, unknown>> = {}) {
  return { id: 'm1', display_name: 'Riley', color: '#2F7D4F', role: 'cook', tries_cooking: false, ...overrides }
}

function makeEntry(date: string, weekStart: string, overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: `entry-${date}`,
    week_start: weekStart,
    date,
    kind: null,
    recipe_id: null,
    cook_id: null,
    try_it: false,
    backup_cook_id: null,
    headcount: 8,
    cooked_at: null,
    ...overrides,
  }
}

function blankWeek(weekStart: string) {
  return weekDates(weekStart).map((date) => makeEntry(date, weekStart))
}

function setPage(entries: ReturnType<typeof makeEntry>[], recipes: ReturnType<typeof makeRecipe>[] = [], members: ReturnType<typeof makeMember>[] = []) {
  loadWeekPageMock.mockImplementation(async () => ({ entries, recipes, members }))
}

beforeEach(() => {
  meMock.mockReset()
  loadWeekPageMock.mockReset()
  markCookedMock.mockReset()
  savePlanEntryMock.mockReset()
  meMock.mockReturnValue(signedInAs())
})

describe('ThisWeek', () => {
  it('greets the signed-in member by name', async () => {
    setPage(blankWeek(weekStartKey(todayKey())))
    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    expect(screen.getByText('Hey Riley!')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/Week of/)).toBeInTheDocument())
  })

  it('shows a row for each day of the week', async () => {
    setPage(blankWeek(weekStartKey(todayKey())))
    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    // one per day row, plus one more on the Tonight card for today
    await waitFor(() => expect(screen.getAllByText('No cook yet')).toHaveLength(8))
  })

  it('shows a Tonight card for today', async () => {
    setPage(blankWeek(weekStartKey(todayKey())))
    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    const today = todayKey()
    const weekStart = weekStartKey(today)
    await waitFor(() => expect(screen.getByText(/Week of/)).toBeInTheDocument())
    expect(weekStart <= today).toBe(true)
    expect(screen.getByText(/TONIGHT ·/)).toBeInTheDocument()
  })

  it('marking tonight cooked, then accepting the offer, turns tomorrow into leftovers', async () => {
    const user = userEvent.setup()
    const weekStart = weekStartKey(todayKey())
    const today = todayKey()
    const tomorrow = nextDateKey(today)
    const entries = weekDates(weekStart).map((date) => {
      if (date === today) {
        return makeEntry(date, weekStart, { kind: 'recipe', recipe_id: 'r1', cook_id: 'm1' })
      }
      return makeEntry(date, weekStart)
    })
    setPage(entries, [makeRecipe({ makes_leftovers: true })], [makeMember()])
    markCookedMock.mockResolvedValue({ ...entries.find((e) => e.date === today), cooked_at: '2026-01-01T00:00:00Z' })
    savePlanEntryMock.mockResolvedValue({
      ...entries.find((e) => e.date === tomorrow),
      kind: 'leftovers',
      recipe_id: 'r1',
    })

    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText(/TONIGHT ·/)).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Mark cooked' }))

    await waitFor(() => expect(screen.getByText('Turn tonight into a leftovers night?')).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Yes' }))

    await waitFor(() =>
      expect(savePlanEntryMock).toHaveBeenCalledWith(`entry-${tomorrow}`, { kind: 'leftovers', recipe_id: 'r1' }),
    )
    expect(screen.getByText('Leftovers: Weeknight Tacos')).toBeInTheDocument()
  })

  it('does not offer leftovers to a helper, even after their own try-it night is cooked', async () => {
    const user = userEvent.setup()
    const weekStart = weekStartKey(todayKey())
    const today = todayKey()
    const entries = weekDates(weekStart).map((date) => {
      if (date === today) {
        return makeEntry(date, weekStart, {
          kind: 'recipe',
          recipe_id: 'r1',
          try_it: true,
          cook_id: 'm1',
          backup_cook_id: 'm2',
        })
      }
      return makeEntry(date, weekStart)
    })
    meMock.mockReturnValue(signedInAs({ role: 'helper' }))
    setPage(
      entries,
      [makeRecipe({ makes_leftovers: true })],
      [makeMember(), makeMember({ id: 'm2', display_name: 'Sam', role: 'admin' })],
    )
    markCookedMock.mockResolvedValue({ ...entries.find((e) => e.date === today), cooked_at: '2026-01-01T00:00:00Z' })

    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText(/TONIGHT ·/)).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Mark cooked' }))

    await waitFor(() => expect(markCookedMock).toHaveBeenCalled())
    expect(screen.queryByText(/leftovers night/)).not.toBeInTheDocument()
  })

  it('My nights filters to the member\'s own cook or backup-cook nights', async () => {
    const user = userEvent.setup()
    const weekStart = weekStartKey(todayKey())
    const [d0, d1, d2] = weekDates(weekStart)
    const entries = weekDates(weekStart).map((date) => {
      if (date === d0) return makeEntry(date, weekStart, { kind: 'recipe', recipe_id: 'mine', cook_id: 'm1' })
      if (date === d1) return makeEntry(date, weekStart, { kind: 'recipe', recipe_id: 'other', cook_id: 'm2' })
      if (date === d2) {
        return makeEntry(date, weekStart, {
          kind: 'recipe',
          recipe_id: 'backup',
          try_it: true,
          cook_id: 'm2',
          backup_cook_id: 'm1',
        })
      }
      return makeEntry(date, weekStart)
    })
    setPage(
      entries,
      [
        makeRecipe({ id: 'mine', title: 'Mine Night' }),
        makeRecipe({ id: 'other', title: 'Other Night' }),
        makeRecipe({ id: 'backup', title: 'Backup Night' }),
      ],
      [makeMember(), makeMember({ id: 'm2', display_name: 'Sam', role: 'admin' })],
    )

    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText('Mine Night')).toBeInTheDocument())
    expect(screen.getByText('Other Night')).toBeInTheDocument()
    expect(screen.getByText('Backup Night')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'My nights' }))

    expect(screen.getByText('Mine Night')).toBeInTheDocument()
    expect(screen.getByText('Backup Night')).toBeInTheDocument()
    expect(screen.queryByText('Other Night')).not.toBeInTheDocument()
  })

  it('a helper sees a read-only day sheet, except on their own night', async () => {
    const user = userEvent.setup()
    const weekStart = weekStartKey(todayKey())
    const [d0, d1] = weekDates(weekStart)
    const entries = weekDates(weekStart).map((date) => {
      if (date === d0) return makeEntry(date, weekStart, { kind: 'recipe', recipe_id: 'r1', cook_id: 'm2' })
      if (date === d1) return makeEntry(date, weekStart, { kind: 'recipe', recipe_id: 'r1', cook_id: 'm1' })
      return makeEntry(date, weekStart)
    })
    meMock.mockReturnValue(signedInAs({ role: 'helper' }))
    setPage(entries, [makeRecipe()], [makeMember(), makeMember({ id: 'm2', display_name: 'Sam', role: 'admin' })])

    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText(/Week of/)).toBeInTheDocument())
    const rows = screen.getAllByRole('button', { name: /Weeknight Tacos/ })

    await user.click(rows[0])
    expect(screen.getByText('Only cooks and admins can change the plan.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close' }))

    await user.click(rows[1])
    expect(screen.queryByText('Only cooks and admins can change the plan.')).not.toBeInTheDocument()
  })

  it('a try-it night needs a backup cook before it can be saved', async () => {
    const user = userEvent.setup()
    const weekStart = weekStartKey(todayKey())
    const entries = blankWeek(weekStart)
    setPage(
      entries,
      [makeRecipe()],
      [makeMember(), makeMember({ id: 'm3', display_name: 'Jamie', role: 'helper', tries_cooking: true })],
    )

    render(
      <MemoryRouter>
        <ThisWeek />
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText(/Week of/)).toBeInTheDocument())
    await user.click(screen.getAllByRole('button', { name: /No cook yet/ })[0])
    await user.click(screen.getByRole('button', { name: 'Recipe' }))
    await user.selectOptions(screen.getByLabelText(/^Recipe$/), 'r1')
    await user.click(screen.getByLabelText('Try-it night'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByText('Pick a backup cook.')).toBeInTheDocument()
    expect(savePlanEntryMock).not.toHaveBeenCalled()
  })
})
