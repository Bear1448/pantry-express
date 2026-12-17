import { useCallback, useEffect, useState, type FormEvent } from 'react'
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
import { formatQty, pluralUnit } from '../lib/scale'
import { fromDateKey, todayKey, weekStartKey } from '../lib/week'
import { loadItems, type Item } from '../lib/data/items'
import { loadAisles, loadStores, type Category, type Store } from '../lib/data/stores'
import { loadMembers, type MemberSummary } from '../lib/data/members'
import { loadRecipes } from '../lib/data/recipes'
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

function weekLabel(weekStart: string) {
  return fromDateKey(weekStart).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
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
  const [list, items, { stores, categories }, members, recipes] = await Promise.all([
    loadListPage(weekStart),
    loadItems(),
    loadStores(),
    loadMembers(),
    loadRecipes(),
  ])
  const aisles = new Map(await Promise.all(stores.map(async (s) => [s.id, await loadAisles(s.id)] as const)))
  return { list, items, stores, categories, members, recipes, aisles }
}
type Page = Awaited<ReturnType<typeof loadPage>>

export function ShoppingList() {
  const me = useMe()
  const weekStart = weekStartKey(todayKey())
  const load = useCallback(() => loadPage(weekStart), [weekStart])
  if (me.status !== 'signed-in') return null
  return (
    <TabHeader tab="list" title="List" meta={`Week of ${weekLabel(weekStart)}`} right={<HeaderAvatarButton />}>
      <SettingsData key={weekStart} load={load}>
        {(data) => <ListBody weekStart={weekStart} data={data} />}
      </SettingsData>
    </TabHeader>
  )
}

function ListBody({ weekStart, data }: { weekStart: string; data: Page }) {
  const [lines, setLines] = useState(data.list)
  const [shopStoreId, setShopStoreId] = useState<string | null>(null)
  const [busyBuild, setBusyBuild] = useState(false)
  const [buildError, setBuildError] = useState('')

  useEffect(
    () =>
      subscribeToList(weekStart, () => {
        loadList(weekStart).then(setLines, () => {})
      }),
    [weekStart],
  )

  function updateLine(updated: ListItem) {
    setLines((ls) => ls.map((l) => (l.id === updated.id ? updated : l)))
  }
  function addLine(added: ListItem) {
    setLines((ls) => [...ls, added])
  }
  function dropLine(id: string) {
    setLines((ls) => ls.filter((l) => l.id !== id))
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

  const groups: StoreGroupData[] = groupByStore(lines, data.items, data.stores).map(({ store, lines: storeLines }) => ({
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
          onCheck={(id, checked) => void setChecked(id, checked).then(updateLine)}
          onExit={() => setShopStoreId(null)}
        />
      )
    }
  }

  const checkedCount = lines.filter((l) => l.checked_at || l.have_it).length

  return (
    <>
      <AddExtra items={data.items} weekStart={weekStart} onAdded={addLine} />

      <div className="mb-2 flex items-center justify-between">
        <p className="font-display text-[15px] font-bold">
          {checkedCount} of {lines.length} in the cart
        </p>
        <Button variant="pill" disabled={busyBuild} onClick={() => void handleBuild()}>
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

      {lines.length === 0 && <Card className="p-4">Plan some dinners on This Week, then build the list.</Card>}

      {groups.map((group) => (
        <StoreSection
          key={group.store?.id ?? 'anywhere'}
          group={group}
          members={data.members}
          recipes={data.recipes}
          onShop={group.store ? () => setShopStoreId(group.store!.id) : undefined}
          onCheck={(id, checked) => void setChecked(id, checked).then(updateLine)}
          onHaveIt={(id, have) => void setHaveIt(id, have).then(updateLine)}
          onRemove={(id) => void removeLine(id).then(() => dropLine(id))}
        />
      ))}
    </>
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
