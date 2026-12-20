import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { Avatar } from '../components/Avatar'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { BackIcon, CheckIcon, PlusIcon, XIcon } from '../components/icons'
import { useMe } from '../lib/me'
import { categoryTextColor } from '../lib/categoryColor'
import { findItem } from '../lib/findItem'
import { formatQty, isCounted, pluralUnit } from '../lib/scale'
import { fromDateKey, todayKey, weekStartKey } from '../lib/week'
import type { DateAmount } from '../lib/mergeList'
import { loadItems, type Item } from '../lib/data/items'
import { loadAisles, loadStores, type Category, type Store } from '../lib/data/stores'
import { loadMembers, type MemberSummary } from '../lib/data/members'
import { loadRecipes } from '../lib/data/recipes'
import { loadPantry, setPantryStatus } from '../lib/data/pantry'
import {
  addExtra,
  buildRecipeList,
  loadList,
  loadListPage,
  removeLine,
  setChecked,
  setHaveIt,
  subscribeToList,
  type ListItem,
} from '../lib/data/list'
import { loadWithOfflineCache, loadQueue, saveQueue } from '../lib/offlineList'
import { enqueueCheck, replayQueue, type QueuedCheck } from '../lib/offlineQueue'

type Aisle = Awaited<ReturnType<typeof loadAisles>>[number]
type RecipeOption = Awaited<ReturnType<typeof loadRecipes>>[number]

interface AisleGroupData {
  category: Category | null
  lines: ListItem[]
}
interface StoreGroupData {
  store: Store | null
  aisles: AisleGroupData[]
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function weekLabel(weekStart: string) {
  return fromDateKey(weekStart).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function dayAndDate(dateKey: string) {
  const date = fromDateKey(dateKey)
  return { day: DAY_NAMES[date.getDay()], num: date.getDate() }
}

// What a recipe line's own tag says: the day(s) it's actually needed for, short names in
// date order ("for Mon" or "for Mon, Thu") -- more useful here than the recipe's title once
// a line is folded in from more than one night.
function dayTagText(byDate: DateAmount[]): string | null {
  if (byDate.length === 0) return null
  return byDate.map((d) => DAY_NAMES[fromDateKey(d.date).getDay()]).join(', ')
}

// Re-sums a recipe line's by_date entries through (and including) throughDate, the same
// unit rules mergeList.ts's own sumGroup/byDate use: a counted unit rounds up once summed,
// and a day range that mixes units falls back to null/null rather than guessing.
function sumThroughDay(byDate: DateAmount[], throughDate: string): { qty: number | null; unit: string | null } {
  const entries = byDate.filter((d) => d.date <= throughDate)
  const unitKeys = [...new Set(entries.map((e) => e.unit ?? ''))]
  if (unitKeys.length !== 1) return { qty: null, unit: null }
  const unit = entries[0]?.unit ?? null
  const qtys = entries.map((e) => e.qty).filter((q): q is number => q != null)
  if (qtys.length === 0) return { qty: null, unit }
  const total = qtys.reduce((a, b) => a + b, 0)
  return { qty: isCounted(unit) ? Math.max(1, Math.ceil(total - 1e-9)) : total, unit }
}

function sortRows(lines: ListItem[]): ListItem[] {
  return [...lines].sort((a, b) => {
    const doneA = Boolean(a.checked_at) || a.have_it
    const doneB = Boolean(b.checked_at) || b.have_it
    if (doneA !== doneB) return doneA ? 1 : -1
    return a.text.localeCompare(b.text)
  })
}

function groupByStore(lines: ListItem[], items: Item[], stores: Store[]): { store: Store | null; lines: ListItem[] }[] {
  const byStore = new Map<string, ListItem[]>()
  const anywhere: ListItem[] = []
  for (const line of lines) {
    const item = items.find((i) => i.id === line.item_id)
    const storeId = line.store_id ?? item?.usual_store_id ?? null
    if (!storeId) anywhere.push(line)
    else byStore.set(storeId, [...(byStore.get(storeId) ?? []), line])
  }
  const groups: { store: Store | null; lines: ListItem[] }[] = stores
    .map((store) => ({ store, lines: byStore.get(store.id) ?? [] }))
    .filter((g) => g.lines.length > 0)
  if (anywhere.length) groups.push({ store: null, lines: anywhere })
  return groups
}

function groupByAisle(lines: ListItem[], items: Item[], categories: Category[], order: Aisle[]): AisleGroupData[] {
  const rank = new Map(order.map((a) => [a.category_id, a.sort_order]))
  const byCategory = new Map<string, ListItem[]>()
  const other: ListItem[] = []
  for (const line of lines) {
    const item = items.find((i) => i.id === line.item_id)
    if (item) byCategory.set(item.category_id, [...(byCategory.get(item.category_id) ?? []), line])
    else other.push(line)
  }
  const groups: AisleGroupData[] = [...byCategory.entries()]
    .map(([categoryId, catLines]) => ({ category: categories.find((c) => c.id === categoryId) ?? null, lines: catLines }))
    .sort((a, b) => (rank.get(a.category?.id ?? '') ?? 999) - (rank.get(b.category?.id ?? '') ?? 999))
  if (other.length) groups.push({ category: null, lines: other })
  return groups.map((g) => ({ ...g, lines: sortRows(g.lines) }))
}

async function loadPage(weekStart: string) {
  const [list, items, { stores, categories }, members, recipes, pantry] = await Promise.all([
    loadListPage(weekStart),
    loadItems(),
    loadStores(),
    loadMembers(),
    loadRecipes(),
    loadPantry(),
  ])
  const aisles = new Map(await Promise.all(stores.map(async (s) => [s.id, await loadAisles(s.id)] as const)))
  return { list, items, stores, categories, members, recipes, aisles, pantry }
}
type Page = Awaited<ReturnType<typeof loadPage>>

export function ShoppingList() {
  const me = useMe()
  const weekStart = weekStartKey(todayKey())
  // Offline (or any other failed load) falls back to whatever was cached last for this same
  // week, so the list and Shop mode still work with no signal in the store.
  const load = useCallback(
    () => loadWithOfflineCache(weekStart, () => loadPage(weekStart)).then((result) => result.data),
    [weekStart],
  )
  if (me.status !== 'signed-in') return null
  return (
    <TabHeader tab="list" title="List" meta={`Week of ${weekLabel(weekStart)}`} right={<HeaderAvatarButton />}>
      <SettingsData key={weekStart} load={load}>
        {(data) => <ListBody weekStart={weekStart} meId={me.me.memberId} data={data} />}
      </SettingsData>
    </TabHeader>
  )
}

// navigator.onLine can lie (it only knows about the network interface, not whether Supabase is
// actually reachable), but it's exactly what Chrome devtools' offline mode toggles, and a failed
// request falls back to queueing anyway -- so it's a fine signal for the banner and for deciding
// whether to even try the live request first.
function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    function goOnline() {
      setOnline(true)
    }
    function goOffline() {
      setOnline(false)
    }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])
  return online
}

function ListBody({ weekStart, meId, data }: { weekStart: string; meId: string; data: Page }) {
  const [lines, setLines] = useState(data.list)
  const [pantry, setPantry] = useState(data.pantry)
  const [shopStoreId, setShopStoreId] = useState<string | null>(null)
  const [busyBuild, setBusyBuild] = useState(false)
  const [buildError, setBuildError] = useState('')
  const [weeklyCheck, setWeeklyCheck] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  // Session only, per the prompt -- not saved anywhere, so it's back to "Whole week" on a
  // fresh load. null means "Whole week".
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const online = useOnline()
  // The in-memory source of truth for the queue: checking several lines in quick succession
  // fires several handleCheck calls before any of them finish awaiting idb, so reading the
  // queue from IndexedDB fresh on every call (then writing it back) can race and lose a tap.
  // A ref sidesteps that -- enqueueCheck runs synchronously against it -- and writes are
  // chained so they always persist the latest queue, in the order they were made.
  const queueRef = useRef<QueuedCheck[]>([])
  const queueWrites = useRef(Promise.resolve())

  function persistQueue(queue: QueuedCheck[]) {
    queueRef.current = queue
    setPendingCount(queue.length)
    queueWrites.current = queueWrites.current.then(() => saveQueue(queue))
    return queueWrites.current
  }

  useEffect(
    () =>
      subscribeToList(weekStart, () => {
        loadList(weekStart).then(setLines, () => {})
      }),
    [weekStart],
  )

  // Replays whatever's queued, in order, then reloads the list so everyone's phone (including
  // this one) is back to one source of truth. A failure partway through leaves the rest queued
  // for next time -- see src/lib/offlineQueue.ts.
  const syncQueue = useCallback(async () => {
    const queue = queueRef.current
    if (queue.length === 0) return
    const { remaining } = await replayQueue(queue, (entry) => setChecked(entry.id, entry.checked).then(() => {}))
    await persistQueue(remaining)
    if (remaining.length < queue.length) {
      setLines(await loadList(weekStart))
    }
  }, [weekStart])

  useEffect(() => {
    loadQueue().then((queue) => {
      queueRef.current = queue
      setPendingCount(queue.length)
    })
  }, [])

  useEffect(() => {
    if (online) void syncQueue()
  }, [online, syncQueue])

  function updateLine(updated: ListItem) {
    setLines((ls) => ls.map((l) => (l.id === updated.id ? updated : l)))
  }
  function addLine(added: ListItem) {
    setLines((ls) => [...ls, added])
  }
  function dropLine(id: string) {
    setLines((ls) => ls.filter((l) => l.id !== id))
  }

  // Updates the row right away either way, so checking off at the store never waits on a
  // request that might not land for a while. Offline, the check goes in the queue instead of
  // being sent now; a request that fails despite navigator.onLine saying we're online queues
  // the same way, so a flaky connection doesn't lose the tap.
  async function handleCheck(id: string, checked: boolean) {
    setLines((ls) =>
      ls.map((l) =>
        l.id === id
          ? { ...l, checked_at: checked ? new Date().toISOString() : null, checked_by: checked ? meId : null }
          : l,
      ),
    )
    if (online) {
      try {
        updateLine(await setChecked(id, checked))
        return
      } catch {
        // falls through to queueing below
      }
    }
    await persistQueue(enqueueCheck(queueRef.current, id, checked))
  }

  async function handleBuild() {
    setBusyBuild(true)
    setBuildError('')
    try {
      await buildRecipeList(weekStart)
      setLines(await loadList(weekStart))
    } catch {
      setBuildError("We couldn't build the list. Check your connection and try again.")
    } finally {
      setBusyBuild(false)
    }
  }

  // Staples still marked Have get one last check before they go into the list: catching a
  // stale one here is quicker than discovering it's missing at the store.
  const staplesHave = data.items.filter(
    (i) => i.is_staple && (pantry.find((p) => p.item_id === i.id)?.status ?? 'have') === 'have',
  )

  function handleBuildClick() {
    if (!weeklyCheck && staplesHave.length > 0) {
      setWeeklyCheck(true)
      return
    }
    setWeeklyCheck(false)
    void handleBuild()
  }

  async function fixStaple(itemId: string) {
    try {
      const updated = await setPantryStatus(itemId, 'low')
      setPantry((rows) => [...rows.filter((r) => r.item_id !== itemId), updated])
    } catch {
      setBuildError("We couldn't save that. Check your connection and try again.")
    }
  }

  // One chip per day a recipe line is actually needed for, in date order; today's own chip
  // (if it's in this week at all) jumps to the front so it's visible without scrolling, even
  // on a narrow phone that only shows a few chips at once.
  const dayDates = [...new Set(lines.filter((l) => l.source === 'recipe' && l.needed_on).map((l) => l.needed_on as string))].sort()
  const today = todayKey()
  const orderedDays = dayDates.includes(today) ? [today, ...dayDates.filter((d) => d !== today)] : dayDates

  // "Whole week" (selectedDay null) shows every line as-is. Picking a day keeps staples,
  // extras and low-stock lines (they have no night of their own) and narrows every recipe
  // line to what's needed on or before that day, re-summed from its own by_date.
  const visibleLines =
    selectedDay === null
      ? lines
      : lines.flatMap((l) => {
          if (l.source !== 'recipe' || !l.needed_on) return [l]
          if (l.needed_on > selectedDay) return []
          const { qty, unit } = sumThroughDay(l.by_date ?? [], selectedDay)
          return [{ ...l, qty, unit }]
        })

  const groups: StoreGroupData[] = groupByStore(visibleLines, data.items, data.stores).map(({ store, lines: storeLines }) => ({
    store,
    aisles: groupByAisle(storeLines, data.items, data.categories, store ? (data.aisles.get(store.id) ?? []) : []),
  }))

  if (shopStoreId) {
    const group = groups.find((g) => g.store?.id === shopStoreId)
    const store = data.stores.find((s) => s.id === shopStoreId)
    if (store && group) {
      return (
        <ShopMode
          store={store}
          aisles={group.aisles}
          onCheck={(id, checked) => void handleCheck(id, checked)}
          onExit={() => setShopStoreId(null)}
        />
      )
    }
  }

  const checkedCount = visibleLines.filter((l) => l.checked_at || l.have_it).length

  return (
    <>
      {!online && <OfflineBanner pendingCount={pendingCount} />}

      <AddExtra items={data.items} weekStart={weekStart} onAdded={addLine} />

      <DayChips days={orderedDays} selected={selectedDay} onSelect={setSelectedDay} />

      <div className="mb-2 flex items-center justify-between">
        <p className="font-display text-[15px] font-bold">
          {checkedCount} of {visibleLines.length} in the cart
        </p>
        <Button variant="pill" disabled={busyBuild} onClick={handleBuildClick}>
          {busyBuild ? 'Building…' : 'Build list'}
        </Button>
      </div>
      <div className="mb-4 h-2.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-basil"
          style={{ width: visibleLines.length ? `${(100 * checkedCount) / visibleLines.length}%` : '0%' }}
        />
      </div>
      {buildError && (
        <p role="alert" className="mb-3 text-tomato">
          {buildError}
        </p>
      )}

      {weeklyCheck && (
        <WeeklyCheck
          staples={staplesHave}
          onFix={(id) => void fixStaple(id)}
          onContinue={handleBuildClick}
          onCancel={() => setWeeklyCheck(false)}
        />
      )}

      {lines.length === 0 && <Card className="p-4">Plan some dinners on This Week, then build the list.</Card>}

      {groups.map((group) => (
        <StoreSection
          key={group.store?.id ?? 'anywhere'}
          group={group}
          members={data.members}
          recipes={data.recipes}
          onShop={group.store ? () => setShopStoreId(group.store!.id) : undefined}
          onCheck={(id, checked) => void handleCheck(id, checked)}
          onHaveIt={(id, have) => void setHaveIt(id, have).then(updateLine)}
          onRemove={(id) => void removeLine(id).then(() => dropLine(id))}
        />
      ))}
    </>
  )
}

// "Whole week" plus one chip per day that has a recipe line, so the family can shop for the
// next few dinners instead of buying for the whole week at once. Nothing to show when no
// recipe line has a date yet (no build this week, or everything's a staple/extra).
function DayChips({
  days,
  selected,
  onSelect,
}: {
  days: string[]
  selected: string | null
  onSelect: (day: string | null) => void
}) {
  if (days.length === 0) return null
  const chip = (active: boolean) =>
    `min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${
      active ? 'bg-ink text-white' : 'border border-line bg-card text-ink'
    }`
  return (
    <div role="group" aria-label="Show what's needed through" className="mb-3 flex gap-2 overflow-x-auto">
      <button type="button" aria-pressed={selected === null} onClick={() => onSelect(null)} className={chip(selected === null)}>
        Whole week
      </button>
      {days.map((day) => {
        const { day: name, num } = dayAndDate(day)
        return (
          <button key={day} type="button" aria-pressed={selected === day} onClick={() => onSelect(day)} className={chip(selected === day)}>
            {name} {num}
          </button>
        )
      })}
    </div>
  )
}

function OfflineBanner({ pendingCount }: { pendingCount: number }) {
  return (
    <p role="status" className="mb-3 rounded-xl bg-saffron-tint px-4 py-3 text-[14px] font-semibold text-ink">
      Offline.{' '}
      {pendingCount > 0
        ? `${pendingCount} check-off${pendingCount === 1 ? '' : 's'} will sync when you're back.`
        : "Check-offs will sync when you're back."}
    </p>
  )
}

function WeeklyCheck({
  staples,
  onFix,
  onContinue,
  onCancel,
}: {
  staples: Item[]
  onFix: (itemId: string) => void
  onContinue: () => void
  onCancel: () => void
}) {
  return (
    <Card className="mb-4 border border-dashed border-line p-4">
      <h2 className="mb-1 font-display text-[19px] font-extrabold">Still have these?</h2>
      <p className="mb-3 text-[13px] text-ink-2">
        These staples are marked Have. Flag anything that's actually run low or out before building the list.
      </p>
      <ul className="mb-4 space-y-1">
        {staples.map((item) => (
          <li key={item.id} className="flex min-h-11 items-center justify-between gap-2">
            <span className="text-[15px] font-semibold [overflow-wrap:anywhere]">{item.name}</span>
            <button
              type="button"
              onClick={() => onFix(item.id)}
              className="min-h-11 shrink-0 rounded-full border border-line px-3 text-[13px] font-semibold text-ink-2"
            >
              Not anymore
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button className="grow" onClick={onContinue}>
          Looks good, build it
        </Button>
      </div>
    </Card>
  )
}

function AddExtra({
  items,
  weekStart,
  onAdded,
}: {
  items: Item[]
  weekStart: string
  onAdded: (line: ListItem) => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const match = text.trim() ? findItem(text.trim(), items) : undefined

  async function submit(event: FormEvent) {
    event.preventDefault()
    const value = text.trim()
    if (!value) return
    setBusy(true)
    setError('')
    try {
      const added = await addExtra(weekStart, {
        item_id: match?.id ?? null,
        text: match?.name ?? value,
        qty: null,
        unit: null,
      })
      onAdded(added)
      setText('')
    } catch {
      setError("We couldn't add that. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mb-4 rounded-2xl border border-line bg-card p-3">
      <label className="block">
        <span className="sr-only">Add something to the list</span>
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add something"
            className="min-h-12 w-full min-w-0 rounded-xl bg-paper px-3 placeholder:text-ink-2"
          />
          <Button type="submit" variant="pill" disabled={busy || !text.trim()} aria-label="Add to list">
            <PlusIcon className="size-5" />
          </Button>
        </div>
      </label>
      {match && <p className="mt-1 text-[13px] text-ink-2">Matches {match.name}</p>}
      {error && (
        <p role="alert" className="mt-2 text-tomato">
          {error}
        </p>
      )}
    </form>
  )
}

function StoreSection({
  group,
  members,
  recipes,
  onShop,
  onCheck,
  onHaveIt,
  onRemove,
}: {
  group: StoreGroupData
  members: MemberSummary[]
  recipes: RecipeOption[]
  onShop?: () => void
  onCheck: (id: string, checked: boolean) => void
  onHaveIt: (id: string, haveIt: boolean) => void
  onRemove: (id: string) => void
}) {
  const total = group.aisles.reduce((n, a) => n + a.lines.length, 0)
  const checked = group.aisles.reduce((n, a) => n + a.lines.filter((l) => l.checked_at || l.have_it).length, 0)
  return (
    <Card className="mb-3 overflow-hidden border border-line">
      <div className="flex items-center justify-between p-3">
        <h2 className="font-display text-[19px] font-extrabold">{group.store?.name ?? 'Anywhere'}</h2>
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-ink-2">
            {checked} of {total}
          </span>
          {onShop && (
            <Button variant="secondary" onClick={onShop} className="min-h-11 px-3 text-[13px]">
              Shop
            </Button>
          )}
        </div>
      </div>
      {group.aisles.map((aisle) => (
        <AisleGroup
          key={aisle.category?.id ?? 'other'}
          aisle={aisle}
          members={members}
          recipes={recipes}
          onCheck={onCheck}
          onHaveIt={onHaveIt}
          onRemove={onRemove}
        />
      ))}
    </Card>
  )
}

function AisleGroup({
  aisle,
  members,
  recipes,
  onCheck,
  onHaveIt,
  onRemove,
}: {
  aisle: AisleGroupData
  members: MemberSummary[]
  recipes: RecipeOption[]
  onCheck: (id: string, checked: boolean) => void
  onHaveIt: (id: string, haveIt: boolean) => void
  onRemove: (id: string) => void
}) {
  const color = aisle.category?.color ?? '#5E6862'
  const text = aisle.category ? categoryTextColor(aisle.category.color) : 'text-white'
  return (
    <div>
      <h3 style={{ backgroundColor: color }} className={`flex min-h-[34px] items-center px-4 text-sm font-bold ${text}`}>
        {aisle.category?.name ?? 'Other'}
      </h3>
      <ul className="divide-y divide-line">
        {aisle.lines.map((line) => (
          <ListRow
            key={line.id}
            line={line}
            members={members}
            recipes={recipes}
            aisleColor={color}
            onCheck={onCheck}
            onHaveIt={onHaveIt}
            onRemove={onRemove}
          />
        ))}
      </ul>
    </div>
  )
}

function ListRow({
  line,
  members,
  recipes,
  aisleColor,
  onCheck,
  onHaveIt,
  onRemove,
}: {
  line: ListItem
  members: MemberSummary[]
  recipes: RecipeOption[]
  aisleColor: string
  onCheck: (id: string, checked: boolean) => void
  onHaveIt: (id: string, haveIt: boolean) => void
  onRemove: (id: string) => void
}) {
  const checked = Boolean(line.checked_at)
  const dim = checked || line.have_it
  const checker = members.find((m) => m.id === line.checked_by)
  const adder = members.find((m) => m.id === line.added_by)
  const from = line.from_recipe_ids.map((id) => recipes.find((r) => r.id === id)?.title).filter((t): t is string => Boolean(t))
  const dayTag = line.source === 'recipe' ? dayTagText(line.by_date ?? []) : null
  const amount = line.qty != null ? formatQty(line.qty) : null
  const unit = line.unit && line.qty != null ? pluralUnit(line.unit, line.qty) : line.unit
  const checkMarkColor = categoryTextColor(aisleColor) === 'text-white' ? '#ffffff' : '#18211C'

  return (
    <li className={`flex min-h-14 items-center gap-3 px-4 py-2 ${dim ? 'bg-done' : ''}`}>
      <button
        type="button"
        aria-pressed={checked}
        aria-label={checked ? `Uncheck ${line.text}` : `Check ${line.text}`}
        onClick={() => onCheck(line.id, !checked)}
        className="grid size-11 shrink-0 place-items-center"
      >
        <span
          className="grid size-7 place-items-center rounded-full border-2"
          style={{ borderColor: aisleColor, backgroundColor: checked ? aisleColor : 'transparent', color: checkMarkColor }}
        >
          {checked && <CheckIcon className="size-4" />}
        </span>
      </button>
      <div className="min-w-0 grow">
        <p className={`text-[17px] font-semibold [overflow-wrap:anywhere] ${dim ? 'text-ink-2 line-through' : ''}`}>
          {line.text}
        </p>
        {from.length > 0 && <p className="text-[13px] text-ink-2">for {from.join(', ')}</p>}
        <div className="mt-1 flex items-center gap-2">
          {adder && <Avatar name={adder.display_name} color={adder.color} size="sm" />}
          {checker && <Avatar name={checker.display_name} color={checker.color} size="sm" />}
          <button
            type="button"
            onClick={() => onHaveIt(line.id, !line.have_it)}
            className="inline-flex min-h-11 items-center text-[13px] font-semibold text-ink-2 underline"
          >
            {line.have_it ? 'Back on the list' : 'Have it already'}
          </button>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {amount && (
          <span className="rounded-lg bg-paper px-2 py-1 text-[13px] font-semibold">
            {amount}
            {unit ? ` ${unit}` : ''}
          </span>
        )}
        {dayTag && <span className="rounded-md px-1.5 text-[11px] font-semibold text-ink-2">for {dayTag}</span>}
        {line.source !== 'recipe' && (
          <button
            type="button"
            aria-label={`Remove ${line.text}`}
            onClick={() => onRemove(line.id)}
            className="grid size-11 place-items-center text-ink-2"
          >
            <XIcon className="size-4" />
          </button>
        )}
      </div>
    </li>
  )
}

// navigator.wakeLock has no ambient type in every TS lib version this project might run on,
// so this is typed just enough to call request()/release() instead of pulling in "any".
interface WakeLockSentinelLike {
  release(): Promise<void>
}
function useWakeLock(active: boolean) {
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } }
    if (!active || !nav.wakeLock) return
    let sentinel: WakeLockSentinelLike | null = null
    let cancelled = false
    nav.wakeLock
      .request('screen')
      .then((s) => {
        if (cancelled) {
          void s.release()
          return
        }
        sentinel = s
      })
      .catch(() => {})
    return () => {
      cancelled = true
      void sentinel?.release()
    }
  }, [active])
}

function ShopMode({
  store,
  aisles,
  onCheck,
  onExit,
}: {
  store: Store
  aisles: AisleGroupData[]
  onCheck: (id: string, checked: boolean) => void
  onExit: () => void
}) {
  useWakeLock(true)
  const visible = aisles
    .map((a) => ({ ...a, lines: a.lines.filter((l) => !l.checked_at && !l.have_it) }))
    .filter((a) => a.lines.length > 0)
  const remaining = visible.reduce((n, a) => n + a.lines.length, 0)

  return (
    <div className="fixed inset-0 z-20 overflow-y-auto bg-paper">
      <div className="sticky top-0 z-10 flex items-center justify-between bg-ink px-5 py-4 text-white">
        <button type="button" onClick={onExit} className="flex min-h-11 items-center gap-1 font-semibold">
          <BackIcon className="size-5" />
          Done shopping
        </button>
        <span className="font-display text-lg font-extrabold [overflow-wrap:anywhere]">{store.name}</span>
      </div>
      <div className="p-4">
        {remaining === 0 ? (
          <Card feature className="bg-ink p-6 text-center text-white">
            <p className="font-display text-2xl font-extrabold">All in the cart!</p>
          </Card>
        ) : (
          visible.map((aisle) => (
            <div key={aisle.category?.id ?? 'other'} className="mb-4">
              <h3
                style={{ backgroundColor: aisle.category?.color ?? '#5E6862' }}
                className={`mb-2 flex min-h-[34px] items-center rounded-lg px-4 text-sm font-bold ${
                  aisle.category ? categoryTextColor(aisle.category.color) : 'text-white'
                }`}
              >
                {aisle.category?.name ?? 'Other'}
              </h3>
              <ul className="space-y-2">
                {aisle.lines.map((line) => (
                  <li key={line.id}>
                    <button
                      type="button"
                      onClick={() => onCheck(line.id, true)}
                      className="flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 bg-card p-3 text-left"
                      style={{ borderColor: aisle.category?.color ?? '#5E6862' }}
                    >
                      <span
                        className="grid size-8 shrink-0 place-items-center rounded-full border-2"
                        style={{ borderColor: aisle.category?.color ?? '#5E6862' }}
                      />
                      <span className="min-w-0 grow">
                        <span className="block text-lg font-semibold [overflow-wrap:anywhere]">{line.text}</span>
                        {line.qty != null && (
                          <span className="block text-sm text-ink-2">
                            {formatQty(line.qty)}
                            {line.unit ? ` ${pluralUnit(line.unit, line.qty)}` : ''}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
