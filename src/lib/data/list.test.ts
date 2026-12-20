import { describe, expect, it, vi, beforeEach } from 'vitest'
import { loadList } from './list'

// A thin stand-in for supabase-js's query builder, same shape as plan.test.ts's -- chains in
// any order and resolves via `then` like the real PostgrestBuilder does.
function makeChain(data: unknown, error: unknown = null) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    returns: () => chain,
    throwOnError: () => chain,
    then: (resolve: (v: { data: unknown; error: unknown }) => void) => resolve({ data, error }),
  }
  return chain
}

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('../supabase', () => ({
  supabase: { from: fromMock },
}))

beforeEach(() => {
  fromMock.mockReset()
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
