import { useState, type FormEvent } from 'react'
import { SettingsPage, SettingsData } from '../components/SettingsPage'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { BackIcon, PlusIcon } from '../components/icons'
import { useMe } from '../lib/me'
import { categoryTextColor } from '../lib/categoryColor'
import { loadStores, type Category, type Store } from '../lib/data/stores'
import { loadItems, saveItem, type Item } from '../lib/data/items'
import { findItem } from '../lib/findItem'

async function loadCatalog() {
  const [locations, items] = await Promise.all([loadStores(), loadItems()])
  return { ...locations, items }
}
type Catalog = Awaited<ReturnType<typeof loadCatalog>>
const field =
  'block mt-1 min-h-12 w-full min-w-0 rounded-xl border border-line bg-card px-3 text-base font-normal text-ink placeholder:text-ink-2'

export function Items() {
  const me = useMe()
  const [edit, setEdit] = useState<Item | 'new' | null>(null)
  const [query, setQuery] = useState('')
  const [changes, setChanges] = useState<Item[]>([])
  if (me.status !== 'signed-in') return null
  const editable = me.me.role !== 'helper'
  const editing = editable && edit
  return (
    <SettingsPage
      title={editing ? (edit === 'new' ? 'Add item' : 'Edit item') : 'Items'}
      right={
        editable && !editing ? (
          <Button variant="pill" onClick={() => setEdit('new')}>
            <PlusIcon className="mr-1 size-5" />
            Add item
          </Button>
        ) : null
      }
    >
      <SettingsData load={loadCatalog}>
        {(catalog) => {
          const items = [...changes, ...catalog.items.filter((i) => !changes.some((c) => c.id === i.id))]
          if (editing)
            return (
              <ItemForm
                key={edit === 'new' ? 'new' : edit.id}
                household={me.me.householdId}
                stores={catalog.stores}
                categories={catalog.categories}
                item={edit === 'new' ? undefined : edit}
                initialName={query.trim()}
                onEdit={setEdit}
                onSaved={(item) => {
                  setChanges([item, ...changes.filter((c) => c.id !== item.id)])
                  setQuery(item.name)
                  setEdit(null)
                }}
              />
            )
          return (
            <ItemList
              {...catalog}
              items={items}
              query={query}
              onQuery={setQuery}
              onEdit={editable ? setEdit : undefined}
            />
          )
        }}
      </SettingsData>
    </SettingsPage>
  )
}

function ItemList({
  items,
  categories,
  stores,
  query,
  onQuery,
  onEdit,
}: Catalog & { query: string; onQuery: (q: string) => void; onEdit?: (item: Item) => void }) {
  const term = query.trim().toLowerCase()
  const match = findItem(term, items)
  const results = items
    .filter((i) => i === match || [i.name, ...i.aliases].some((n) => n.toLowerCase().includes(term)))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <>
      <label className="mb-3 block rounded-2xl border border-line bg-card p-3">
        <span className="sr-only">Search items</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search by name or alias"
          className="min-h-12 w-full rounded-xl bg-paper px-3 placeholder:text-ink-2"
        />
      </label>
      {!results.length && (
        <Card className="p-4">
          No items found. {onEdit ? 'Try another name or tap Add item.' : 'Try another name.'}
        </Card>
      )}
      {categories.map((c) => {
        const group = results.filter((i) => i.category_id === c.id)
        if (!group.length) return null
        return (
          <section key={c.id} className="mb-3 overflow-hidden rounded-2xl bg-card">
            <h2
              style={{ backgroundColor: c.color }}
              className={`flex min-h-[34px] items-center justify-between px-4 text-sm font-bold ${categoryTextColor(c.color)}`}
            >
              {c.name}
              <span>{group.length}</span>
            </h2>
            <ul className="divide-y divide-line">
              {group.map((item) => {
                const content = (
                  <>
                    <span className="min-w-0 grow">
                      <span className="block text-[17px] font-semibold [overflow-wrap:anywhere]">
                        {item.name}
                      </span>
                      <span className="block text-[13px] text-ink-2 [overflow-wrap:anywhere]">
                        {stores.find((s) => s.id === item.usual_store_id)?.name ?? 'Anywhere'} ·{' '}
                        {item.default_unit}
                      </span>
                    </span>
                    {item.is_staple && (
                      <span className="rounded-lg bg-saffron-tint px-2 py-1 text-[11px] font-bold uppercase tracking-wide">
                        Staple
                      </span>
                    )}
                  </>
                )
                const row = 'flex min-h-14 w-full items-center gap-2 px-4 py-2 text-left'
                return (
                  <li key={item.id}>
                    {onEdit ? (
                      <button className={row} onClick={() => onEdit(item)}>
                        {content}
                        <BackIcon className="size-5 shrink-0 rotate-180" />
                      </button>
                    ) : (
                      <div className={row}>{content}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </>
  )
}

interface FormProps {
  household: string
  stores: Store[]
  categories: Category[]
  item?: Item
  initialName: string
  onEdit: (item: Item | null) => void
  onSaved: (item: Item) => void
}

function ItemForm({ household, stores, categories, item, initialName, onEdit, onSaved }: FormProps) {
  const [busy, setBusy] = useState(false)
  const [duplicate, setDuplicate] = useState<Item>()
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    if (!value('name') || !value('unit')) {
      setError('Fill in the name and unit.')
      return
    }
    setBusy(true)
    setError('')
    setDuplicate(undefined)
    try {
      const result = await saveItem(
        household,
        {
          name: value('name'),
          default_unit: value('unit'),
          aliases: value('aliases')
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean),
          category_id: value('category'),
          usual_store_id: value('store') || null,
          is_staple: form.has('staple'),
        },
        item?.id,
      )
      if (result.duplicate) setDuplicate(result.duplicate)
      else onSaved(result.saved)
    } catch {
      setError('We couldn’t save this item. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-card p-4">
      <fieldset disabled={busy} className="min-w-0 space-y-3 text-sm font-semibold [&>label]:block">
        <label>
          Name
          <input
            className={field}
            required
            name="name"
            defaultValue={item?.name ?? initialName}
            placeholder="Green onion"
          />
        </label>
        <label>
          Aliases <span className="font-normal text-ink-2">(separate with commas)</span>
          <input
            className={field}
            name="aliases"
            defaultValue={item?.aliases.join(', ')}
            placeholder="Scallion, spring onion"
          />
        </label>
        <label>
          Category
          <select className={field} required name="category" defaultValue={item?.category_id ?? ''}>
            <option disabled value="">
              Pick a category
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Usual store
          <select className={field} name="store" defaultValue={item?.usual_store_id ?? ''}>
            <option value="">Anywhere</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Default unit
          <input className={field} required name="unit" defaultValue={item?.default_unit ?? 'each'} />
        </label>
        <label className="min-h-12 rounded-xl bg-saffron-tint p-3">
          <input
            type="checkbox"
            name="staple"
            defaultChecked={item?.is_staple}
            className="mr-2 size-5 align-middle accent-basil"
          />
          Weekly staple
        </label>
        {error && (
          <p role="alert" className="text-tomato">
            {error}
          </p>
        )}
        {duplicate && (
          <div role="alert" className="rounded-xl bg-tomato-tint px-3 pt-3 text-tomato">
            We already have that item.
            <button
              type="button"
              className="block min-h-11 max-w-full underline [overflow-wrap:anywhere]"
              onClick={() => {
                onEdit(duplicate)
                window.scrollTo(0, 0)
              }}
            >
              Open {duplicate.name}
            </button>
          </div>
        )}
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => onEdit(null)}>
            Cancel
          </Button>
          <Button type="submit" className="grow">
            {busy ? 'Saving…' : 'Save item'}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
