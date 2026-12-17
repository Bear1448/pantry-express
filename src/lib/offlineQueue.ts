// A queue of check-offs made while offline, replayed in order once we're back online. Pure and
// storage-free so it's easy to test; src/lib/offlineList.ts persists it to IndexedDB.

export interface QueuedCheck {
  id: string
  checked: boolean
}

// Only the latest state for a line matters, so re-checking or unchecking the same line while
// still offline collapses to one replay action instead of several -- but it moves to the end of
// the queue, so replay order still matches the order the family actually touched things in.
export function enqueueCheck(queue: QueuedCheck[], id: string, checked: boolean): QueuedCheck[] {
  return [...queue.filter((entry) => entry.id !== id), { id, checked }]
}

export interface ReplayResult {
  remaining: QueuedCheck[]
  synced: QueuedCheck[]
}

// Sends each queued check in order and stops at the first failure, so a connection that drops
// partway through doesn't skip ahead -- remaining starts with the entry that failed, ready to
// retry from there next time.
export async function replayQueue(
  queue: QueuedCheck[],
  send: (entry: QueuedCheck) => Promise<void>,
): Promise<ReplayResult> {
  const synced: QueuedCheck[] = []
  for (let i = 0; i < queue.length; i++) {
    try {
      await send(queue[i])
      synced.push(queue[i])
    } catch {
      return { remaining: queue.slice(i), synced }
    }
  }
  return { remaining: [], synced }
}
