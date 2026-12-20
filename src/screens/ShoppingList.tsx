import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { Avatar } from '../components/Avatar'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { BackIcon, CheckIcon, PlusIcon, XIcon } from '../components/icons'
import { useMe } from '../lib/me'
import { findItem } from '../lib/findItem'
import { formatQty, pluralUnit } from '../lib/scale'
import { fromDateKey, shiftWeek, todayKey, weekDates, weekStartKey } from '../lib/week'
import { loadItems, type Item } from '../lib/data/items'
import { loadMembers, type MemberSummary } from '../lib/data/members'
import { loadRecipes } from '../lib/data/recipes'
import { loadWeek, type PlanEntry } from '../lib/data/plan'
import { loadPantry, setPantryStatus } from '../lib/data/pantry'
import {
  addExtra,
  buildRecipeList,
  loadList,
  loadListPage,
  removeLine,
  setChecked,
  subscribeToList,
  type ListItem,
} from '../lib/data/list'
import { loadWithOfflineCache, loadQueue, saveQueue } from '../lib/offlineList'
import { enqueueCheck, replayQueue, type QueuedCheck } from '../lib/offlineQueue'

type RecipeOption = Awaited<ReturnType<typeof loadRecipes>>[number]

const FULL_DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function weekLabel(weekStart: string) {
  return fromDateKey(weekStart).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function nightHeading(dateKey: string) {
  const date = fromDateKey(dateKey)
  const monthDay = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return `${FULL_DAY_NAMES[date.getDay()].toUpperCase()} · ${monthDay.toUpperCase()}`
}

// What a non-recipe (or not-yet-planned) night's own muted line says -- the same wording
// This Week uses for the same kinds, minus its "Pick tonight's dinner" today-only variant,
// which doesn't make sense on a screen whose empty nights just link back to This Week.
function nonRecipeLine(entry: PlanEntry | undefined, recipes: RecipeOption[]): string | null {
  if (!entry?.kind) return 'Nothing planned'
  if (entry.kind === 'eat_out') return 'Eating out'
  if (entry.kind === 'skip') return 'No dinner planned'
  if (entry.kind === 'leftovers') {
    const from = recipes.find((r) => r.id === entry.recipe_id)?.title
    return from ? `Leftovers: ${from}` : 'Leftovers'
  }
  return null
}

async function loadPage(weekStart: string) {
  const [list, items, members, recipes, pantry, entries] = await Promise.all([
    loadListPage(weekStart),
    loadItems(),
    loadMembers(),
    loadRecipes(),
    loadPantry(),
    loadWeek(weekStart),
  ])
  return { list, items, members, recipes, pantry, entries }
}
type Page = Awaited<ReturnType<typeof loadPage>>

export function ShoppingList() {
  const me = useMe()
  const [offset, setOffset] = useState(0)
  const weekStart = shiftWeek(weekStartKey(todayKey()), offset)
  // Offline (or any other failed load) falls back to whatever was cached last for this same
  // week, so the list still works with no signal in the store.
  const load = useCallback(
    () => loadWithOfflineCache(weekStart, () => loadPage(weekStart)).then((result) => result.data),
    [weekStart],
  )
  if (me.status !== 'signed-in') return null
  return (
    <TabHeader tab="list" title="List" right={<HeaderAvatarButton />}>
      <SettingsData key={weekStart} load={load}>
        {(data) => (
          <ListBody
            weekStart={weekStart}
            meId={me.me.memberId}
            data={data}
            onShiftWeek={(n) => setOffset((o) => o + n)}
          />
        )}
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

function ListBody({
  weekStart,
  meId,
  data,
  onShiftWeek,
}: {
  weekStart: string
  meId: string
  data: Page
  onShiftWeek: (weeks: number) => void
}) {
  const [lines, setLines] = useState(data.list)
  const [pantry, setPantry] = useState(data.pantry)
  const [busyBuild, setBusyBuild] = useState(false)
  const [buildError, setBuildError] = useState('')
  const [weeklyCheck, setWeeklyCheck] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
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

  const onCheck = (id: string, checked: boolean) => void handleCheck(id, checked)
  const onRemove = (id: string) => void removeLine(id).then(() => dropLine(id))

  const dates = weekDates(weekStart)
  const staples = lines.filter((l) => l.source === 'staple')
  const lowStock = lines.filter((l) => l.source === 'low')
  const extras = lines.filter((l) => l.source === 'extra')
  const checkedCount = lines.filter((l) => l.checked_at || l.have_it).length

  return (
    <>
      {!online && <OfflineBanner pendingCount={pendingCount} />}

      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous week"
          onClick={() => onShiftWeek(-1)}
          className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink"
        >
          <BackIcon className="size-5" />
        </button>
        <span className="font-display text-[17px] font-extrabold">Week of {weekLabel(weekStart)}</span>
        <button
          type="button"
          aria-label="Next week"
          onClick={() => onShiftWeek(1)}
          className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink"
        >
          <BackIcon className="size-5 rotate-180" />
        </button>
      </div>

      <AddExtra items={data.items} weekStart={weekStart} onAdded={addLine} />

      <div className="mb-2 flex items-center justify-between">
        <p className="font-display text-[15px] font-bold">
          {checkedCount} of {lines.length} covered
        </p>
        <Button variant="pill" disabled={busyBuild} onClick={handleBuildClick}>
          {busyBuild ? 'Building…' : 'Build list'}
        </Button>
      </div>
      <div className="mb-4 h-2.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-basil"
          style={{ width: lines.length ? `${(100 * checkedCount) / lines.length}%` : '0%' }}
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

      {dates.map((date) => (
        <NightSection
          key={date}
          date={date}
          entry={data.entries.find((e) => e.date === date)}
          recipes={data.recipes}
          members={data.members}
          lines={lines.filter((l) => l.source === 'recipe' && l.plan_date === date)}
          onCheck={onCheck}
        />
      ))}

      {lowStock.length > 0 && (
        <ItemSection title="Low stock" lines={lowStock} members={data.members} onCheck={onCheck} onRemove={onRemove} />
      )}
      {staples.length > 0 && (
        <ItemSection title="Staples" lines={staples} members={data.members} onCheck={onCheck} onRemove={onRemove} />
      )}
      {extras.length > 0 && (
        <ItemSection title="Extras" lines={extras} members={data.members} onCheck={onCheck} onRemove={onRemove} />
      )}
    </>
  )
}

function SectionHeading({ children }: { children: string }) {
  return <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-ink-2">{children}</p>
}

function ItemList({
  lines,
  members,
  onCheck,
  onRemove,
}: {
  lines: ListItem[]
  members: MemberSummary[]
  onCheck: (id: string, checked: boolean) => void
  onRemove: (id: string) => void
}) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
      {lines.map((line) => (
        <ItemRow key={line.id} line={line} members={members} onCheck={onCheck} onRemove={onRemove} />
      ))}
    </ul>
  )
}

function ItemSection({
  title,
  lines,
  members,
  onCheck,
  onRemove,
}: {
  title: string
  lines: ListItem[]
  members: MemberSummary[]
  onCheck: (id: string, checked: boolean) => void
  onRemove: (id: string) => void
}) {
  return (
    <section className="mb-4">
      <SectionHeading>{title}</SectionHeading>
      <ItemList lines={lines} members={members} onCheck={onCheck} onRemove={onRemove} />
    </section>
  )
}

// One night of the week: a recipe night gets its title as a small heading plus its own
// ingredient lines; every other kind (or nothing planned yet) is just a muted line, with no
// items of its own. A night that's already been cooked still shows, just dimmed.
function NightSection({
  date,
  entry,
  recipes,
  members,
  lines,
  onCheck,
}: {
  date: string
  entry: PlanEntry | undefined
  recipes: RecipeOption[]
  members: MemberSummary[]
  lines: ListItem[]
  onCheck: (id: string, checked: boolean) => void
}) {
  const cooked = Boolean(entry?.cooked_at)
  const muted = nonRecipeLine(entry, recipes)
  return (
    <section className={`mb-4 ${cooked ? 'opacity-60' : ''}`}>
      <SectionHeading>{nightHeading(date)}</SectionHeading>
      {muted === null ? (
        <>
          <h3 className="mb-1 font-display text-[17px] font-extrabold">
            {recipes.find((r) => r.id === entry?.recipe_id)?.title ?? 'Recipe'}
          </h3>
          {lines.length > 0 && <ItemList lines={lines} members={members} onCheck={onCheck} onRemove={() => {}} />}
        </>
      ) : entry?.kind ? (
        <p className="min-h-11 py-1 text-[15px] font-semibold text-ink-2">{muted}</p>
      ) : (
        <Link to="/week" className="block min-h-11 py-1 text-[15px] font-semibold text-ink-2 underline">
          {muted}
        </Link>
      )}
    </section>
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

// One check means "covered" -- have it already, or bought -- whether it's a staple, an extra
// or something from tonight's recipe; tapping the row or the box toggles it, and a checked
// line stays right where it was, just dimmed (no reordering, no strikethrough).
function ItemRow({
  line,
  members,
  onCheck,
  onRemove,
}: {
  line: ListItem
  members: MemberSummary[]
  onCheck: (id: string, checked: boolean) => void
  onRemove: (id: string) => void
}) {
  const checked = Boolean(line.checked_at) || line.have_it
  const checker = members.find((m) => m.id === line.checked_by)
  const amount = line.qty != null ? formatQty(line.qty) : null
  const unit = line.unit && line.qty != null ? pluralUnit(line.unit, line.qty) : line.unit

  return (
    <li className={`flex min-h-14 items-center gap-3 px-4 py-2 ${checked ? 'bg-done' : ''}`}>
      <button
        type="button"
        aria-pressed={checked}
        aria-label={checked ? `Uncheck ${line.text}` : `Check ${line.text}`}
        onClick={() => onCheck(line.id, !checked)}
        className="grid size-11 shrink-0 place-items-center"
      >
        <span className={`grid size-7 place-items-center rounded-full border-2 border-basil ${checked ? 'bg-basil text-white' : ''}`}>
          {checked && <CheckIcon className="size-4" />}
        </span>
      </button>
      <div className="min-w-0 grow">
        <p className={`text-[17px] font-semibold [overflow-wrap:anywhere] ${checked ? 'text-ink-2' : ''}`}>{line.text}</p>
        {checker && (
          <div className="mt-1">
            <Avatar name={checker.display_name} color={checker.color} size="sm" />
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {amount && (
          <span className="rounded-lg bg-paper px-2 py-1 text-[13px] font-semibold">
            {amount}
            {unit ? ` ${unit}` : ''}
          </span>
        )}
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
