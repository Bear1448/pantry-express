import { describe, expect, it, vi } from 'vitest'
import { enqueueCheck, replayQueue } from './offlineQueue'

describe('enqueueCheck', () => {
  it('adds a check for a new line', () => {
    expect(enqueueCheck([], 'li1', true)).toEqual([{ id: 'li1', checked: true }])
  })

  it('collapses a repeat tap on the same line to its latest state, moved to the end', () => {
    const queue = enqueueCheck([{ id: 'li1', checked: true }], 'li2', true)
    expect(enqueueCheck(queue, 'li1', false)).toEqual([
      { id: 'li2', checked: true },
      { id: 'li1', checked: false },
    ])
  })
})

describe('replayQueue', () => {
  it('sends every entry in order and empties the queue', async () => {
    const sent: string[] = []
    const send = vi.fn(async (entry: { id: string }) => {
      sent.push(entry.id)
    })
    const result = await replayQueue(
      [
        { id: 'li1', checked: true },
        { id: 'li2', checked: false },
      ],
      send,
    )
    expect(sent).toEqual(['li1', 'li2'])
    expect(result).toEqual({
      remaining: [],
      synced: [
        { id: 'li1', checked: true },
        { id: 'li2', checked: false },
      ],
    })
  })

  it('stops at the first failure, leaving it and everything after it in remaining', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined)
    const queue = [
      { id: 'li1', checked: true },
      { id: 'li2', checked: true },
      { id: 'li3', checked: false },
    ]
    const result = await replayQueue(queue, send)
    expect(result.synced).toEqual([{ id: 'li1', checked: true }])
    expect(result.remaining).toEqual([
      { id: 'li2', checked: true },
      { id: 'li3', checked: false },
    ])
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('retrying with the previous remaining queue finishes the job', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const first = await replayQueue([{ id: 'li1', checked: true }], send)
    expect(first.remaining).toEqual([{ id: 'li1', checked: true }])

    const second = await replayQueue(first.remaining, send)
    expect(second).toEqual({ remaining: [], synced: [{ id: 'li1', checked: true }] })
  })
})
