import { useCallback, useState } from 'react'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { CheckIcon, MinusIcon, XIcon } from '../components/icons'
import { useCardLongPress } from '../lib/cardFound'
import { useMe } from '../lib/me'
import { todayKey, weekStartKey } from '../lib/week'
import type { Item } from '../lib/data/items'
import { addLowToList, loadPantryPage, nextStatus, setPantryStatus, type PantryStatus } from '../lib/data/pantry'

type Page = Awaited<ReturnType<typeof loadPantryPage>>

const STATUS_LABEL: Record<PantryStatus, string> = { have: 'Have', low: 'Low', out: 'Out' }
const STATUS_TINT: Record<PantryStatus, string> = {
  have: 'bg-basil-tint text-ink',
  low: 'bg-saffron-tint text-ink',
  out: 'bg-tomato-tint text-tomato',
}
const STATUS_ICON: Record<PantryStatus, typeof CheckIcon> = { have: CheckIcon, low: MinusIcon, out: XIcon }

export function Pantry() {
  const me = useMe()
  const weekStart = weekStartKey(todayKey())
  const load = useCallback(() => loadPantryPage(), [])
  if (me.status !== 'signed-in') return null
  return (
    <TabHeader tab="pantry" title="Pantry" right={<HeaderAvatarButton />}>
      <SettingsData load={load}>{(data) => <PantryBody weekStart={weekStart} data={data} />}</SettingsData>
    </TabHeader>
  )
}

function PantryBody({ weekStart, data }: { weekStart: string; data: Page }) {
  const [pantry, setPantry] = useState(data.pantry)
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState(false)
  const [error, setError] = useState('')

  function statusFor(itemId: string): PantryStatus {
    return pantry.find((p) => p.item_id === itemId)?.status ?? 'have'
  }

  async function cycle(item: Item) {
    setError('')
    try {
      const updated = await setPantryStatus(item.id, nextStatus(statusFor(item.id)))
      setPantry((rows) => [...rows.filter((r) => r.item_id !== item.id), updated])
    } catch {
      setError("We couldn't save that. Check your connection and try again.")
    }
  }

  async function handleAddLow() {
    setBusy(true)
    setAdded(false)
    setError('')
    try {
      await addLowToList(weekStart)
      setAdded(true)
    } catch {
      setError("We couldn't add those. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  const staples = data.items.filter((i) => i.is_staple)
  const stapleIds = new Set(staples.map((i) => i.id))
  const tracked = data.items.filter((i) => !stapleIds.has(i.id) && pantry.some((p) => p.item_id === i.id))
  const byCategory = new Map<string, Item[]>()
  for (const item of tracked) {
    byCategory.set(item.category_id, [...(byCategory.get(item.category_id) ?? []), item])
  }
  const categoryGroups = [...byCategory.entries()]
    .map(([categoryId, catItems]) => ({
      category: data.categories.find((c) => c.id === categoryId) ?? null,
      items: catItems,
    }))
    .sort((a, b) => (a.category?.sort_order ?? 999) - (b.category?.sort_order ?? 999))

  return (
    <>
      {/* ink, not ink-2: this line sits in the band's overlap zone, where ink-2 fails contrast (see TabHeader.tsx) */}
      <p className="mb-3 text-[13px] text-ink">Tap a chip to cycle Have, Low and Out.</p>
      <Button variant="pill" className="mb-4 w-full" disabled={busy} onClick={() => void handleAddLow()}>
        {busy ? 'Adding…' : 'Add Low and Out to the list'}
      </Button>
      {added && <p className="mb-3 text-[15px]">Added to this week's list.</p>}
      {error && (
        <p role="alert" className="mb-3 text-tomato">
          {error}
        </p>
      )}

      <PantrySection title="Staples" items={staples} statusFor={statusFor} onCycle={(i) => void cycle(i)} />
      {categoryGroups.map((group) => (
        <PantrySection
          key={group.category?.id ?? 'other'}
          title={group.category?.name ?? 'Other'}
          items={group.items}
          statusFor={statusFor}
          onCycle={(i) => void cycle(i)}
        />
      ))}

      {staples.length === 0 && tracked.length === 0 && (
        <Card className="border border-dashed border-line px-5 py-8 text-center">
          <p className="text-[15px] text-ink-2">
            Nothing tracked yet. Checking something off the list, or marking a staple here, is how it shows up.
          </p>
        </Card>
      )}
    </>
  )
}

function PantrySection({
  title,
  items,
  statusFor,
  onCycle,
}: {
  title: string
  items: Item[]
  statusFor: (itemId: string) => PantryStatus
  onCycle: (item: Item) => void
}) {
  if (items.length === 0) return null
  return (
    <section className="mb-5">
      <h2 className="mb-2 font-display text-[19px] font-extrabold">{title}</h2>
      <div className="grid grid-cols-2 gap-2">
        {items.map((item) => (
          <PantryChip key={item.id} item={item} status={statusFor(item.id)} onCycle={() => onCycle(item)} />
        ))}
      </div>
    </section>
  )
}

function PantryChip({ item, status, onCycle }: { item: Item; status: PantryStatus; onCycle: () => void }) {
  const Icon = STATUS_ICON[status]
  const longPress = useCardLongPress('pantry_item', item.id)
  return (
    <button
      type="button"
      onClick={onCycle}
      aria-label={`${item.name}: ${STATUS_LABEL[status]}. Tap to change.`}
      className={`flex min-h-14 items-center gap-2 rounded-2xl px-3 py-2 text-left ${STATUS_TINT[status]}`}
      {...longPress}
    >
      <Icon className="size-5 shrink-0" />
      <span className="min-w-0 grow">
        <span className="block text-[15px] font-semibold [overflow-wrap:anywhere]">{item.name}</span>
        <span className="block text-[11px] font-bold uppercase tracking-wide">{STATUS_LABEL[status]}</span>
      </span>
    </button>
  )
}
