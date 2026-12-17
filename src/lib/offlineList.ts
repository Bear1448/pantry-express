// Persists the last loaded week's list (and whatever else the screen needs to render it) plus
// the offline check-off queue in IndexedDB, via idb-keyval. Thin and untested on purpose --
// offlineQueue.ts holds the actual logic and has its own tests; this is just storage.
import { get, set } from 'idb-keyval'
import type { QueuedCheck } from './offlineQueue'

const LIST_KEY = 'pantry-express:list-cache'
const QUEUE_KEY = 'pantry-express:check-queue'

interface CachedList<T> {
  weekStart: string
  data: T
}

async function cacheList<T>(weekStart: string, data: T): Promise<void> {
  await set(LIST_KEY, { weekStart, data } satisfies CachedList<T>)
}

async function loadCachedList<T>(weekStart: string): Promise<T | null> {
  const cached = await get<CachedList<T>>(LIST_KEY)
  if (!cached || cached.weekStart !== weekStart) return null
  return cached.data
}

// Tries a fresh load first and caches it for next time. Offline (or any other failure), falls
// back to whatever was last cached for this same week; if there's nothing cached either, the
// original error still surfaces so the screen can show its usual "couldn't load" message.
export async function loadWithOfflineCache<T>(weekStart: string, load: () => Promise<T>): Promise<{ data: T; offline: boolean }> {
  try {
    const data = await load()
    await cacheList(weekStart, data)
    return { data, offline: false }
  } catch (error) {
    const cached = await loadCachedList<T>(weekStart)
    if (cached) return { data: cached, offline: true }
    throw error
  }
}

export async function loadQueue(): Promise<QueuedCheck[]> {
  return (await get<QueuedCheck[]>(QUEUE_KEY)) ?? []
}

export async function saveQueue(queue: QueuedCheck[]): Promise<void> {
  await set(QUEUE_KEY, queue)
}
