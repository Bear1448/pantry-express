import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { ensureWeek } from './plan'

// A thin stand-in for supabase-js's query builder: every filter method returns the same
// object so calls can chain in any order, and the chain resolves via `then` like the real
// PostgrestBuilder does. Good enough to check what ensureWeek asks for and sends, without a
// real Postgres underneath.
function makeChain(data: unknown) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    in: () => chain,
    not: () => chain,
    lt: () => chain,
    order: () => chain,
    returns: () => chain,
    single: () => chain,
    throwOnError: () => chain,
    then: (resolve: (v: { data: unknown; error: null }) => void) => resolve({ data, error: null }),
  }
  return chain
}

const { fromMock, upsertMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  upsertMock: vi.fn(),
}))

vi.mock('../supabase', () => ({
  supabase: { from: fromMock },
}))

beforeEach(() => {
  fromMock.mockReset()
  upsertMock.mockReset()
  upsertMock.mockReturnValue(makeChain([]))
  // most of these fixtures predate this, so pin "today" ahead of them unless a test says otherwise
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 1, 1))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ensureWeek rotation', () => {
  it('still advances the rotation for a recipe that was planned but never marked cooked', async () => {
    const weekStart = '2026-03-01' // a Sunday
    fromMock.mockImplementation((table: string) => {
      if (table === 'set_meals') {
        return makeChain([{ id: 'sm1', weekday: 2, label: 'Taco Tuesday', recipe_ids: ['r1', 'r2'], active: true }])
      }
      if (table === 'recipes') {
        return makeChain([{ id: 'r1' }, { id: 'r2' }]) // both active
      }
      if (table === 'plan_entries') {
        // r1 was planned for a prior Tuesday but cooked_at was never set
        return { ...makeChain([{ recipe_id: 'r1', date: '2026-02-24' }]), upsert: upsertMock }
      }
      throw new Error(`unexpected table ${table}`)
    })

    await ensureWeek('h1', weekStart)

    expect(upsertMock).toHaveBeenCalledTimes(1)
    const [rows] = upsertMock.mock.calls[0] as [Array<{ date: string; recipe_id: string | null }>, unknown]
    const tuesday = rows.find((r) => r.date === '2026-03-03')
    // r1 already has a planned date, r2 has none at all, so r2 is the one still "owed" a turn
    expect(tuesday?.recipe_id).toBe('r2')
  })

  it('skips a rotation recipe that is no longer active', async () => {
    const weekStart = '2026-03-01'
    fromMock.mockImplementation((table: string) => {
      if (table === 'set_meals') {
        return makeChain([{ id: 'sm1', weekday: 2, label: 'Taco Tuesday', recipe_ids: ['r1', 'r2'], active: true }])
      }
      if (table === 'recipes') {
        return makeChain([{ id: 'r1' }]) // r2 has been retired or is still a draft
      }
      if (table === 'plan_entries') {
        return { ...makeChain([]), upsert: upsertMock }
      }
      throw new Error(`unexpected table ${table}`)
    })

    await ensureWeek('h1', weekStart)

    const [rows] = upsertMock.mock.calls[0] as [Array<{ date: string; recipe_id: string | null }>, unknown]
    const tuesday = rows.find((r) => r.date === '2026-03-03')
    expect(tuesday?.recipe_id).toBe('r1')
  })

  it("doesn't insert rows for a week that's entirely in the past", async () => {
    fromMock.mockImplementation((table: string) => {
      if (table === 'plan_entries') {
        return { ...makeChain([]), upsert: upsertMock }
      }
      throw new Error(`unexpected table ${table}`)
    })

    await ensureWeek('h1', '2020-01-05') // a long-past Sunday

    expect(upsertMock).not.toHaveBeenCalled()
  })
})
