import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { SettingsPage, SettingsData } from '../components/SettingsPage'
import { Card } from '../components/Card'
import { BackIcon } from '../components/icons'
import { loadStores, loadAisles, swapAisles, type Category } from '../lib/data/stores'
import { useMe } from '../lib/me'
import { categoryTextColor } from '../lib/categoryColor'

export function Stores() {
  const { storeId } = useParams()
  return (
    <SettingsPage title={storeId ? 'Aisle order' : 'Stores'} back={storeId ? 'Stores' : 'Settings'}>
      <SettingsData load={loadStores}>
        {({ stores, categories }) => {
          if (storeId) {
            const store = stores.find((s) => s.id === storeId)
            return store ? (
              <StoreRoute key={storeId} id={storeId} name={store.name} categories={categories} />
            ) : (
              <Card className="p-4">We couldn’t find that store. Pick another one.</Card>
            )
          }
          return (
            <Card className="divide-y divide-line border border-line">
              {stores.map((s, i) => (
                <Link
                  key={s.id}
                  to={'/settings/stores/' + s.id}
                  className="flex min-h-20 items-center gap-3 px-4 py-3"
                >
                  <span
                    className={
                      'grid size-11 shrink-0 place-items-center rounded-2xl ' +
                      ['bg-lime', 'bg-sky', 'bg-saffron'][i % 3]
                    }
                  >
                    <svg
                      aria-hidden="true"
                      className="size-6"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                      fill="none"
                      strokeLinejoin="round"
                    >
                      <path d="M4 11v10h16V11M3 9l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM9 21v-6h6v6" />
                    </svg>
                  </span>
                  <span className="grow">
                    <span className="block font-display text-[19px] font-extrabold leading-tight">
                      {s.name}
                    </span>
                    <span className="text-[13px] text-ink-2">View aisle order</span>
                  </span>
                  <BackIcon className="size-5 shrink-0 rotate-180" />
                </Link>
              ))}
            </Card>
          )
        }}
      </SettingsData>
    </SettingsPage>
  )
}

function StoreRoute({ id, name, categories }: { id: string; name: string; categories: Category[] }) {
  const load = useCallback(() => loadAisles(id), [id])
  const me = useMe()
  const editable = me.status === 'signed-in' && me.me.role !== 'helper'
  return (
    <>
      <Card className="mb-3 border border-line p-4">
        <h2 className="font-display text-[22px] font-extrabold">{name}</h2>
        <p className="text-sm text-ink-2">
          {editable
            ? 'Use the arrows to match your walk through the store. Changes save as you go.'
            : 'Here’s the order we shop in.'}
        </p>
      </Card>
      <SettingsData load={load}>
        {(rows) => <Aisles store={id} initial={rows} categories={categories} editable={editable} />}
      </SettingsData>
    </>
  )
}

function Aisles({
  store,
  initial,
  categories,
  editable,
}: {
  store: string
  initial: Awaited<ReturnType<typeof loadAisles>>
  categories: Category[]
  editable: boolean
}) {
  const [rows, setRows] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function move(index: number) {
    setBusy(true)
    setError('')
    const first = rows[index],
      second = rows[index + 1]
    try {
      await swapAisles(store, first, second)
      const next = [...rows]
      next[index] = { ...second, sort_order: first.sort_order }
      next[index + 1] = { ...first, sort_order: second.sort_order }
      setRows(next)
    } catch (cause) {
      const denied = cause && typeof cause === 'object' && 'code' in cause && cause.code === '42501'
      setError(
        denied
          ? 'Only cooks can change the aisle order'
          : 'We couldn’t save that move. Reopen this store and try again.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {error && (
        <p role="alert" className="sticky top-1 z-10 rounded-xl bg-tomato-tint p-3 text-tomato">
          {error}
        </p>
      )}
      <ol className="space-y-2">
        {rows.map((row, index) => {
          const category = categories.find((c) => c.id === row.category_id)!
          return (
            <li
              key={category.id}
              style={{ backgroundColor: category.color }}
              className={`flex min-h-14 items-center rounded-2xl pl-4 pr-1.5 ${categoryTextColor(category.color)}`}
            >
              <span className="w-8 shrink-0 font-display text-lg font-extrabold">{index + 1}</span>
              <span className="grow font-semibold leading-tight">{category.name}</span>
              {editable &&
                (['up', 'down'] as const).map((dir) => {
                  const start = dir === 'up' ? index - 1 : index
                  return (
                    <button
                      key={dir}
                      aria-label={'Move ' + category.name + ' ' + dir}
                      disabled={busy || start < 0 || start >= rows.length - 1}
                      onClick={() => void move(start)}
                      className="grid size-11 shrink-0 place-items-center rounded-xl enabled:active:bg-white/25 disabled:opacity-35"
                    >
                      <BackIcon className={'size-6 ' + (dir === 'up' ? 'rotate-90' : '-rotate-90')} />
                    </button>
                  )
                })}
            </li>
          )
        })}
      </ol>
    </>
  )
}
