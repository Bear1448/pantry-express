import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { Avatar } from '../components/Avatar'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { BackIcon, CheckIcon, MinusIcon, PeopleIcon, PlusIcon, SparkleIcon, ThumbsUpIcon } from '../components/icons'
import { useCardLongPress } from '../lib/cardFound'
import { useMe, type Me } from '../lib/me'
import { loadWeekPage, markCooked, savePlanEntry, type PlanEntry, type PlanKind } from '../lib/data/plan'
import { rate } from '../lib/data/recipes'
import { buildRecipeList } from '../lib/data/list'
import { applySuggestion, loadSuggestPage, rerollNight } from '../lib/data/suggest'
import type { MemberSummary } from '../lib/data/members'
import { memberColorForWhiteText } from '../lib/memberColor'
import { fromDateKey, nextDateKey, shiftWeek, todayKey, weekDates, weekStartKey } from '../lib/week'

type WeekPage = Awaited<ReturnType<typeof loadWeekPage>>
type RecipeOption = WeekPage['recipes'][number]

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const KIND_LABELS: Record<PlanKind, string> = { recipe: 'Recipe', leftovers: 'Leftovers', eat_out: 'Eat out', skip: 'Skip' }
const DIFFICULTY_RANK = { easy: 0, medium: 1, hard: 2 }
const field =
  'block mt-1 min-h-12 w-full min-w-0 rounded-xl border border-line bg-card px-3 text-base font-normal text-ink placeholder:text-ink-2'

function dayAndDate(dateKey: string) {
  const date = fromDateKey(dateKey)
  return { day: DAY_NAMES[date.getDay()], num: date.getDate() }
}

function weekLabel(weekStart: string) {
  const date = fromDateKey(weekStart)
  return `${MONTH_NAMES[date.getMonth()]} ${date.getDate()}`
}

function entryTitle(entry: PlanEntry, recipes: RecipeOption[], isToday: boolean) {
  if (entry.kind === 'recipe') return recipes.find((r) => r.id === entry.recipe_id)?.title ?? 'Recipe'
  if (entry.kind === 'leftovers') {
    const from = recipes.find((r) => r.id === entry.recipe_id)?.title
    return from ? `Leftovers: ${from}` : 'Leftovers'
  }
  if (entry.kind === 'eat_out') return 'Eating out'
  if (entry.kind === 'skip') return 'No dinner planned'
  return isToday ? "Pick tonight's dinner" : 'Nothing planned'
}

export function ThisWeek() {
  const me = useMe()
  const [offset, setOffset] = useState(0)
  const [myNightsOnly, setMyNightsOnly] = useState(false)
  const weekStart = shiftWeek(weekStartKey(todayKey()), offset)
  const householdId = me.status === 'signed-in' ? me.me.householdId : null
  const load = useCallback(
    () => loadWeekPage(householdId ?? '', weekStart),
    [householdId, weekStart],
  )
  if (me.status !== 'signed-in') return null
  const greeting = `Hey ${me.me.displayName}!`
  return (
    <TabHeader tab="week" meta={greeting} title="This Week" right={<HeaderAvatarButton />}>
      {/* keyed by week so switching weeks starts a clean load instead of mixing old and new rows */}
      <SettingsData key={weekStart} load={load}>
        {(data) => (
          <WeekBody
            me={me.me}
            weekStart={weekStart}
            data={data}
            myNightsOnly={myNightsOnly}
            onToggleMyNights={() => setMyNightsOnly((v) => !v)}
            onShiftWeek={(n) => setOffset((o) => o + n)}
          />
        )}
      </SettingsData>
    </TabHeader>
  )
}

function WeekBody({
  me,
  weekStart,
  data,
  myNightsOnly,
  onToggleMyNights,
  onShiftWeek,
}: {
  me: Me
  weekStart: string
  data: WeekPage
  myNightsOnly: boolean
  onToggleMyNights: () => void
  onShiftWeek: (weeks: number) => void
}) {
  const [entries, setEntries] = useState(data.entries)
  const [openDate, setOpenDate] = useState<string | null>(null)
  const [leftoverOffer, setLeftoverOffer] = useState<{ from: PlanEntry; to: PlanEntry } | null>(null)
  const [leftoverBusy, setLeftoverBusy] = useState(false)
  const [leftoverError, setLeftoverError] = useState('')
  const [buildBusy, setBuildBusy] = useState(false)
  const [buildError, setBuildError] = useState('')
  const [buildDone, setBuildDone] = useState(false)
  const [suggestBusy, setSuggestBusy] = useState(false)
  const [suggestError, setSuggestError] = useState('')
  const [rerollDate, setRerollDate] = useState<string | null>(null)
  const [rerollError, setRerollError] = useState('')
  const canSuggest = me.role !== 'helper'
  const { recipes, members } = data
  const today = todayKey()
  const todayRowRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    // jsdom (tests) has no scrollIntoView at all
    todayRowRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])

  function updateEntry(updated: PlanEntry) {
    setEntries((es) => es.map((e) => (e.id === updated.id ? updated : e)))
  }

  function afterCooked(updated: PlanEntry, wasAlreadyCooked: boolean) {
    updateEntry(updated)
    // a helper can mark their own try-it night cooked, but can't change tomorrow's entry (that
    // needs can_edit_plan()), so there's no point offering them leftovers they can't accept
    if (wasAlreadyCooked || !updated.cooked_at || me.role === 'helper') return
    const recipe = recipes.find((r) => r.id === updated.recipe_id)
    if (!recipe?.makes_leftovers) return
    const tomorrow = entries.find((e) => e.date === nextDateKey(updated.date))
    if (tomorrow && !tomorrow.kind) setLeftoverOffer({ from: updated, to: tomorrow })
  }

  async function handleBuildList() {
    setBuildBusy(true)
    setBuildError('')
    setBuildDone(false)
    try {
      await buildRecipeList(weekStart)
      setBuildDone(true)
    } catch {
      setBuildError("We couldn't build the list. Check your connection and try again.")
    } finally {
      setBuildBusy(false)
    }
  }

  // Suggest a week only fills nights that are still blank (suggestWeek's own rule 1), so this
  // is safe to tap again after someone's planned a few nights by hand.
  async function handleSuggest() {
    setSuggestBusy(true)
    setSuggestError('')
    try {
      const page = await loadSuggestPage(me.householdId, weekStart)
      for (const updated of await applySuggestion(weekStart, page, Date.now())) updateEntry(updated)
    } catch {
      setSuggestError("We couldn't save that. Check your connection and try again.")
    } finally {
      setSuggestBusy(false)
    }
  }

  async function handleReroll(date: string) {
    setRerollDate(date)
    setRerollError('')
    try {
      const page = await loadSuggestPage(me.householdId, weekStart)
      updateEntry(await rerollNight(weekStart, page, date, Date.now()))
    } catch {
      setRerollError("We couldn't save that. Check your connection and try again.")
    } finally {
      setRerollDate(null)
    }
  }

  async function acceptLeftoverOffer() {
    if (!leftoverOffer) return
    setLeftoverBusy(true)
    setLeftoverError('')
    try {
      const updated = await savePlanEntry(leftoverOffer.to.id, {
        kind: 'leftovers',
        recipe_id: leftoverOffer.from.recipe_id,
      })
      updateEntry(updated)
      setLeftoverOffer(null)
    } catch {
      setLeftoverError("We couldn't save that. Check your connection and try again.")
    } finally {
      setLeftoverBusy(false)
    }
  }

  const dates = weekDates(weekStart)
  const todayEntry = dates.includes(today) ? entries.find((e) => e.date === today) : undefined
  const isMine = (e: PlanEntry) => e.cook_id === me.memberId || (e.try_it && e.backup_cook_id === me.memberId)
  const visibleDates = dates.filter((d) => !myNightsOnly || isMine(entries.find((e) => e.date === d)!))

  return (
    <>
      {todayEntry && (
        <TonightCard
          entry={todayEntry}
          recipes={recipes}
          members={members}
          me={me}
          onMarkedCooked={(updated) => afterCooked(updated, Boolean(todayEntry.cooked_at))}
          onPlanTonight={() => setOpenDate(today)}
        />
      )}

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

      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-pressed={myNightsOnly}
          onClick={onToggleMyNights}
          className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
            myNightsOnly ? 'bg-ink text-white' : 'border border-line bg-card text-ink'
          }`}
        >
          My nights
        </button>
        <Button variant="pill" disabled={buildBusy} onClick={() => void handleBuildList()}>
          {buildBusy ? 'Building…' : 'Build list'}
        </Button>
      </div>

      {buildError && (
        <p role="alert" className="mb-3 text-tomato">
          {buildError}
        </p>
      )}
      {buildDone && !buildError && (
        <p className="mb-3 text-[15px]">
          List built.{' '}
          <Link to="/list" className="font-semibold text-basil underline">
            Open the list
          </Link>
        </p>
      )}

      {canSuggest && (
        <Button variant="secondary" className="mb-3 w-full" disabled={suggestBusy} onClick={() => void handleSuggest()}>
          {suggestBusy ? 'Suggesting…' : 'Suggest a week'}
        </Button>
      )}
      {suggestError && (
        <p role="alert" className="mb-3 text-tomato">
          {suggestError}
        </p>
      )}
      {rerollError && (
        <p role="alert" className="mb-3 text-tomato">
          {rerollError}
        </p>
      )}

      {visibleDates.length === 0 && <Card className="p-4">No nights are yours this week.</Card>}

      <ul className="space-y-2">
        {visibleDates.map((date) => {
          const entry = entries.find((e) => e.date === date)!
          const isToday = date === today
          return (
            <li key={date} ref={isToday ? todayRowRef : undefined}>
              <DayRow
                date={date}
                today={today}
                entry={entry}
                recipes={recipes}
                members={members}
                open={openDate === date}
                onToggle={() => setOpenDate((o) => (o === date ? null : date))}
              />
              {openDate === date && (
                <DayEditor
                  entry={entry}
                  recipes={recipes}
                  members={members}
                  me={me}
                  onSaved={(updated) => afterCooked(updated, Boolean(entry.cooked_at))}
                  onClose={() => setOpenDate(null)}
                />
              )}
              {canSuggest && entry.kind === 'recipe' && !entry.try_it && !entry.cooked_at && openDate !== date && (
                <button
                  type="button"
                  disabled={rerollDate === date}
                  onClick={() => void handleReroll(date)}
                  className="ml-[52px] mt-1 min-h-11 text-[13px] font-semibold text-ink-2 underline"
                >
                  {rerollDate === date ? 'Re-rolling…' : 'Re-roll'}
                </button>
              )}
              {leftoverOffer?.to.date === date && (
                <Card className="mt-2 border border-dashed border-line bg-saffron-tint p-4">
                  <p className="mb-3 text-[15px]">Turn tonight into a leftovers night?</p>
                  <div className="flex gap-3">
                    <Button variant="secondary" disabled={leftoverBusy} onClick={() => setLeftoverOffer(null)}>
                      No thanks
                    </Button>
                    <Button className="grow" disabled={leftoverBusy} onClick={() => void acceptLeftoverOffer()}>
                      {leftoverBusy ? 'Saving…' : 'Yes'}
                    </Button>
                  </div>
                  {leftoverError && (
                    <p role="alert" className="mt-3 text-[15px] text-tomato">
                      {leftoverError}
                    </p>
                  )}
                </Card>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function DayRow({
  date,
  today,
  entry,
  recipes,
  members,
  open,
  onToggle,
}: {
  date: string
  today: string
  entry: PlanEntry
  recipes: RecipeOption[]
  members: MemberSummary[]
  open: boolean
  onToggle: () => void
}) {
  const { day, num } = dayAndDate(date)
  const cook = members.find((m) => m.id === entry.cook_id)
  const backup = members.find((m) => m.id === entry.backup_cook_id)
  const isPast = date < today && !entry.cooked_at
  const longPress = useCardLongPress('plan_entry', entry.id)
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl p-3 text-left ${
        entry.try_it ? 'bg-tint-ask' : 'bg-card'
      } ${isPast ? 'opacity-60' : ''}`}
      {...longPress}
    >
      <div className="w-10 shrink-0 text-center">
        <div className="text-[11px] font-bold uppercase tracking-wide text-ink-2">{day}</div>
        <div className="font-display text-lg font-extrabold">{num}</div>
      </div>
      <div className="min-w-0 grow">
        <div className="flex items-center gap-1.5">
          {entry.try_it && <SparkleIcon className="size-4 shrink-0" />}
          <span className="truncate font-display text-[17px] font-extrabold leading-tight">
            {entryTitle(entry, recipes, date === today)}
          </span>
          {entry.cooked_at && (
            <>
              <CheckIcon className="size-4 shrink-0 text-basil" />
              <span className="sr-only">Cooked</span>
            </>
          )}
        </div>
        <p className="text-[13px] text-ink-2">
          {entry.try_it && cook && backup
            ? `${cook.display_name}'s try-it night · ${backup.display_name} helps`
            : cook
              ? `${cook.display_name} is cooking`
              : 'No cook yet'}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {cook && <Avatar name={cook.display_name} color={cook.color} size="sm" />}
        <span className="flex items-center gap-1 text-[13px] font-semibold text-ink-2">
          <PeopleIcon className="size-4" />
          <span aria-label={`${entry.headcount} people`}>{entry.headcount}</span>
        </span>
        <BackIcon className="size-5 rotate-180 text-ink-2" />
      </div>
    </button>
  )
}

function TonightCard({
  entry,
  recipes,
  members,
  me,
  onMarkedCooked,
  onPlanTonight,
}: {
  entry: PlanEntry
  recipes: RecipeOption[]
  members: MemberSummary[]
  me: Me
  onMarkedCooked: (updated: PlanEntry) => void
  onPlanTonight: () => void
}) {
  const recipe = entry.kind === 'recipe' ? recipes.find((r) => r.id === entry.recipe_id) : undefined
  const cook = members.find((m) => m.id === entry.cook_id)
  const fill = memberColorForWhiteText(cook?.color ?? '#1E6B47')
  const { day, num } = dayAndDate(entry.date)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canMark = !entry.cooked_at && (me.role !== 'helper' || entry.cook_id === me.memberId)

  async function handleMark() {
    setBusy(true)
    setError('')
    try {
      onMarkedCooked(await markCooked(entry.id))
    } catch {
      setError("We couldn't save that. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card feature className="mb-4 p-5 text-white" style={{ backgroundColor: fill }}>
      <p className="mb-1 text-[13px] font-bold uppercase tracking-wide">
        TONIGHT · {day.toUpperCase()} {num}
      </p>
      <h2 className="mb-2 font-display text-[26px] font-extrabold leading-tight [overflow-wrap:anywhere]">
        {entryTitle(entry, recipes, true)}
      </h2>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[15px]">
        {cook ? (
          <>
            <Avatar name={cook.display_name} color={cook.color} inverse size="sm" />
            <span>{cook.display_name} is cooking</span>
          </>
        ) : (
          <span>No cook yet</span>
        )}
        <span aria-hidden="true">·</span>
        <span>{entry.headcount} people</span>
      </div>
      {entry.cooked_at ? (
        <RateTonight recipeId={entry.recipe_id} me={me} />
      ) : entry.kind ? (
        <div className="flex gap-3">
          {recipe && (
            <Link
              to={`/recipes/${recipe.id}`}
              className="flex min-h-[46px] flex-1 items-center justify-center rounded-[14px] bg-white px-4 text-[15px] font-semibold text-ink"
            >
              Open recipe
            </Link>
          )}
          <button
            type="button"
            disabled={!canMark || busy}
            onClick={() => void handleMark()}
            className="flex min-h-[46px] flex-1 items-center justify-center rounded-[14px] border-2 border-white px-4 text-[15px] font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Mark cooked'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onPlanTonight}
          className="flex min-h-[46px] w-full items-center justify-center rounded-[14px] bg-white px-4 text-[15px] font-semibold text-ink"
        >
          Plan tonight
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 text-[15px]">
          {error}
        </p>
      )}
    </Card>
  )
}

function RateTonight({ recipeId, me }: { recipeId: string | null; me: Me }) {
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!recipeId) return <p className="text-[15px]">Nice, marked cooked.</p>
  if (saved) return <p className="text-[15px]">Thanks for rating it.</p>

  async function submit(score: 1 | -1) {
    setBusy(true)
    setError('')
    try {
      await rate(me.householdId, recipeId!, me.memberId, score, null, todayKey())
      setSaved(true)
    } catch {
      setError("We couldn't save that. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit(1)}
          className="flex min-h-[46px] flex-1 items-center justify-center rounded-[14px] bg-white px-4 text-[15px] font-semibold text-ink"
        >
          <ThumbsUpIcon className="mr-2 size-5" />
          Loved it
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit(-1)}
          className="flex min-h-[46px] flex-1 items-center justify-center rounded-[14px] border-2 border-white px-4 text-[15px] font-semibold text-white"
        >
          <ThumbsUpIcon className="mr-2 size-5 rotate-180" />
          Not for us
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[15px]">
          {error}
        </p>
      )}
    </div>
  )
}

function DayEditor({
  entry,
  recipes,
  members,
  me,
  onSaved,
  onClose,
}: {
  entry: PlanEntry
  recipes: RecipeOption[]
  members: MemberSummary[]
  me: Me
  onSaved: (updated: PlanEntry) => void
  onClose: () => void
}) {
  const editable = me.role !== 'helper'
  const isMyNight = entry.cook_id === me.memberId
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [kind, setKind] = useState<PlanKind | null>(entry.kind)
  const [recipeId, setRecipeId] = useState(entry.recipe_id ?? '')
  const [cookId, setCookId] = useState(entry.cook_id ?? '')
  const [tryIt, setTryIt] = useState(entry.try_it)
  const [backupId, setBackupId] = useState(entry.backup_cook_id ?? '')
  const [headcount, setHeadcount] = useState(entry.headcount)

  const triers = members.filter((m) => m.tries_cooking)
  const mainCooks = members.filter((m) => m.role === 'cook' || m.role === 'admin')
  const cookOptions = tryIt ? triers : mainCooks
  // a set meal or an earlier pick can point at a recipe that's since been retired or is still
  // an AI draft; only an active recipe belongs in the picker
  const activeRecipes = recipes.filter((r) => r.status === 'active')
  const recipeOptions = tryIt
    ? [...activeRecipes].sort(
        (a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty] || a.title.localeCompare(b.title),
      )
    : activeRecipes

  async function markCookedNow() {
    setBusy(true)
    setError('')
    try {
      onSaved(await markCooked(entry.id))
    } catch {
      setError("We couldn't save that. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (kind === 'recipe' && !recipeId) {
      setError('Pick a recipe.')
      return
    }
    if (tryIt && !backupId) {
      setError('Pick a backup cook.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const updated = await savePlanEntry(entry.id, {
        kind,
        recipe_id: kind === 'recipe' ? recipeId : null,
        cook_id: cookId || null,
        try_it: tryIt,
        backup_cook_id: tryIt ? backupId : null,
        headcount,
      })
      onSaved(updated)
      onClose()
    } catch {
      setError("We couldn't save that. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  if (!editable) {
    return (
      <Card className="mt-2 border border-line p-4">
        {isMyNight && !entry.cooked_at ? (
          <Button disabled={busy} onClick={() => void markCookedNow()}>
            {busy ? 'Saving…' : 'Mark cooked'}
          </Button>
        ) : (
          <p className="text-[15px] text-ink-2">Only cooks and admins can change the plan.</p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-tomato">
            {error}
          </p>
        )}
        <Button variant="secondary" className="mt-3" onClick={onClose}>
          Close
        </Button>
      </Card>
    )
  }

  return (
    <Card className="mt-2 border border-line p-4">
      <fieldset disabled={busy} className="space-y-3 text-sm font-semibold">
        <div className="grid grid-cols-2 gap-2">
          {(['recipe', 'leftovers', 'eat_out', 'skip'] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold ${
                kind === k ? 'bg-ink text-white' : 'border border-line bg-card text-ink'
              }`}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>

        {kind !== null && (
          <button
            type="button"
            onClick={() => {
              setKind(null)
              setRecipeId('')
              setCookId('')
              setTryIt(false)
              setBackupId('')
            }}
            className="flex min-h-11 items-center text-[13px] font-semibold text-ink-2 underline"
          >
            Clear
          </button>
        )}

        {kind === 'recipe' && (
          <label className="block">
            Recipe
            <select className={field} value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
              <option value="">Pick a recipe</option>
              {recipeOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="block">
          Cook
          <select className={field} value={cookId} onChange={(e) => setCookId(e.target.value)}>
            <option value="">No cook yet</option>
            {cookOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>
        </label>

        {(triers.length > 0 || tryIt) && (
          <label className="flex min-h-12 items-center gap-2 rounded-xl bg-tint-ask p-3">
            <input
              type="checkbox"
              checked={tryIt}
              onChange={(e) => {
                setTryIt(e.target.checked)
                setCookId('')
              }}
              className="size-5 accent-basil"
            />
            Try-it night
          </label>
        )}

        {tryIt && (
          <label className="block">
            Backup cook
            <select className={field} value={backupId} onChange={(e) => setBackupId(e.target.value)}>
              <option value="">Pick a backup cook</option>
              {mainCooks.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="flex items-center justify-between">
          <span>Headcount</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Fewer people"
              disabled={headcount <= 1}
              onClick={() => setHeadcount((h) => Math.max(1, h - 1))}
              className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink disabled:opacity-40"
            >
              <MinusIcon className="size-5" />
            </button>
            <span className="w-8 text-center font-display text-[20px] font-extrabold">{headcount}</span>
            <button
              type="button"
              aria-label="More people"
              disabled={headcount >= 20}
              onClick={() => setHeadcount((h) => Math.min(20, h + 1))}
              className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink disabled:opacity-40"
            >
              <PlusIcon className="size-5" />
            </button>
          </div>
        </div>

        {isMyNight && !entry.cooked_at && (
          <Button variant="secondary" onClick={() => void markCookedNow()}>
            Mark cooked
          </Button>
        )}

        {error && (
          <p role="alert" className="text-tomato">
            {error}
          </p>
        )}

        <div className="flex gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button className="grow" onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </fieldset>
    </Card>
  )
}
