import { describe, expect, it, vi, beforeEach } from 'vitest'
import { loadList, buildRecipeList } from './list'

// A thin stand-in for supabase-js's query builder, same shape as plan.test.ts's -- chains in
// any order and resolves via `then` like the real PostgrestBuilder does.
function makeChain(data: unknown, error: unknown = null) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    range: () => chain,
    single: () => chain,
    returns: () => chain,
    throwOnError: () => chain,
    then: (resolve: (v: { data: unknown; error: unknown }) => void) => resolve({ data, error }),
  }
  return chain
}

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }))

vi.mock('../supabase', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}))

beforeEach(() => {
  fromMock.mockReset()
  rpcMock.mockReset()
})

describe('loadList', () => {
  it('returns the rows on a normal load', async () => {
    fromMock.mockReturnValue(makeChain([{ id: 'li1' }]))
    await expect(loadList('2026-12-13')).resolves.toEqual([{ id: 'li1' }])
  })

  // throwOnError() only throws when the query reports an error; a request that comes back
  // with neither rows nor an error (seen on a flaky connection in production) must still fail
  // loudly here, rather than silently handing undefined on to the screen, which crashed on
  // its own .length check instead of showing the normal "couldn't load" card.
  it("throws instead of resolving with undefined when the query reports no error but no data either", async () => {
    fromMock.mockReturnValue(makeChain(undefined))
    await expect(loadList('2026-12-13')).rejects.toThrow()
  })
})

describe('buildRecipeList', () => {
  it('scales each night and sends one line per night per ingredient, using the matched item\'s name over raw text', async () => {
    fromMock.mockImplementation((table: string) => {
      if (table === 'plan_entries') {
        return makeChain([
          {
            id: 'e1',
            week_start: '2026-12-13',
            date: '2026-12-16',
            kind: 'recipe',
            recipe_id: 'r1',
            cook_id: null,
            try_it: false,
            backup_cook_id: null,
            headcount: 8,
            cooked_at: null,
          },
        ])
      }
      if (table === 'recipes') return makeChain({ id: 'r1', servings: 4 })
      if (table === 'recipe_ingredients') {
        return makeChain([
          { id: 'ri1', recipe_id: 'r1', sort_order: 0, raw_text: '1 lb ground beef', qty: 1, unit: 'lb', item_id: 'item-beef', note: null, optional: false },
          { id: 'ri2', recipe_id: 'r1', sort_order: 1, raw_text: '1 cup shredded cheese', qty: 1, unit: 'cup', item_id: null, note: null, optional: true },
        ])
      }
      if (table === 'ratings') return makeChain([])
      if (table === 'items') {
        return makeChain([
          { id: 'item-beef', name: 'Ground beef', aliases: [], category_id: 'c1', usual_store_id: null, default_unit: 'lb', is_staple: false },
        ])
      }
      throw new Error(`unexpected table ${table}`)
    })
    rpcMock.mockReturnValue(makeChain([]))

    await buildRecipeList('2026-12-13')

    expect(rpcMock).toHaveBeenCalledWith('rebuild_recipe_list', {
      p_week_start: '2026-12-13',
      p_lines: [
        { item_id: 'item-beef', text: 'Ground beef', qty: 2, unit: 'lb', recipe_id: 'r1', plan_date: '2026-12-16' },
        { item_id: null, text: '1 cup shredded cheese', qty: 2, unit: 'cup', recipe_id: 'r1', plan_date: '2026-12-16' },
      ],
    })
  })

  it('skips a cooked night and one with no recipe', async () => {
    fromMock.mockImplementation((table: string) => {
      if (table === 'plan_entries') {
        return makeChain([
          { id: 'e1', week_start: '2026-12-13', date: '2026-12-13', kind: 'recipe', recipe_id: 'r1', cook_id: null, try_it: false, backup_cook_id: null, headcount: 4, cooked_at: '2026-12-13T00:00:00Z' },
          { id: 'e2', week_start: '2026-12-13', date: '2026-12-14', kind: 'eat_out', recipe_id: null, cook_id: null, try_it: false, backup_cook_id: null, headcount: 4, cooked_at: null },
        ])
      }
      if (table === 'items') return makeChain([])
      throw new Error(`unexpected table ${table}`)
    })
    rpcMock.mockReturnValue(makeChain([]))

    await buildRecipeList('2026-12-13')

    expect(rpcMock).toHaveBeenCalledWith('rebuild_recipe_list', { p_week_start: '2026-12-13', p_lines: [] })
  })
})
