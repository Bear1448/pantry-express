import { useState, type FormEvent } from 'react'
import { SettingsPage, SettingsData } from '../components/SettingsPage'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { PlusIcon } from '../components/icons'
import { useMe } from '../lib/me'
import { loadSetMeals, saveSetMeal, type SetMeal, type SetMealFields } from '../lib/data/plan'
import { loadRecipes } from '../lib/data/recipes'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}
const field =
  'block mt-1 min-h-12 w-full min-w-0 rounded-xl border border-line bg-card px-3 text-base font-normal text-ink placeholder:text-ink-2'

async function loadCatalog() {
  const [setMeals, recipes] = await Promise.all([loadSetMeals(), loadRecipes()])
  return { setMeals, recipes }
}
type Catalog = Awaited<ReturnType<typeof loadCatalog>>

export function SetMeals() {
  const me = useMe()
  const [edit, setEdit] = useState<SetMeal | 'new' | null>(null)
  const [changes, setChanges] = useState<SetMeal[]>([])
  if (me.status !== 'signed-in') return null
  const editable = me.me.role !== 'helper'
  const editing = editable && edit
  return (
    <SettingsPage
      title={editing ? (edit === 'new' ? 'Add set meal' : 'Edit set meal') : 'Set meals'}
      right={
        editable && !editing ? (
          <Button variant="pill" onClick={() => setEdit('new')}>
            <PlusIcon className="mr-1 size-5" />
            Add set meal
          </Button>
        ) : null
      }
    >
      <SettingsData load={loadCatalog}>
        {(catalog) => {
          const setMeals = [...changes, ...catalog.setMeals.filter((m) => !changes.some((c) => c.id === m.id))].sort(
            (a, b) => a.weekday - b.weekday,
          )
          if (editing)
            return (
              <SetMealForm
                key={edit === 'new' ? 'new' : edit.id}
                household={me.me.householdId}
                recipes={catalog.recipes}
                setMeal={edit === 'new' ? undefined : edit}
                onCancel={() => setEdit(null)}
                onSaved={(meal) => {
                  setChanges([meal, ...changes.filter((c) => c.id !== meal.id)])
                  setEdit(null)
                }}
              />
            )
          return <SetMealList setMeals={setMeals} recipes={catalog.recipes} onEdit={editable ? setEdit : undefined} />
        }}
      </SettingsData>
    </SettingsPage>
  )
}

function SetMealList({
  setMeals,
  recipes,
  onEdit,
}: Catalog & { onEdit?: (meal: SetMeal) => void }) {
  if (setMeals.length === 0) {
    return (
      <Card className="border border-dashed border-line px-5 py-8 text-center">
        <p className="text-[15px] text-ink-2">
          {onEdit
            ? 'No set meals yet. Add one, like Taco Tuesday, and it fills itself in every week.'
            : 'No set meals yet.'}
        </p>
      </Card>
    )
  }
  return (
    <Card className="divide-y divide-line border border-line">
      {setMeals.map((meal) => {
        const content = (
          <>
            <div className="min-w-0 grow">
              <div className="flex items-center gap-2">
                <span className="font-display text-[17px] font-extrabold leading-tight">{meal.label}</span>
                {!meal.active && (
                  <span className="rounded-lg bg-done px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-ink-2">
                    Paused
                  </span>
                )}
              </div>
              <p className="text-[13px] text-ink-2">
                {WEEKDAYS[meal.weekday]} ·{' '}
                {meal.recipe_ids
                  .map((id) => recipes.find((r) => r.id === id)?.title)
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>
          </>
        )
        return (
          <div key={meal.id}>
            {onEdit ? (
              <button className="flex min-h-16 w-full items-center gap-2 px-4 py-3 text-left" onClick={() => onEdit(meal)}>
                {content}
              </button>
            ) : (
              <div className="flex min-h-16 items-center gap-2 px-4 py-3">{content}</div>
            )}
          </div>
        )
      })}
    </Card>
  )
}

function SetMealForm({
  household,
  recipes,
  setMeal,
  onCancel,
  onSaved,
}: {
  household: string
  recipes: Catalog['recipes']
  setMeal?: SetMeal
  onCancel: () => void
  onSaved: (meal: SetMeal) => void
}) {
  const [recipeIds, setRecipeIds] = useState<string[]>(setMeal?.recipe_ids ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // a retired recipe or an AI draft can't fill a rotation slot, even if an older set meal still
  // points at one
  const activeRecipes = recipes.filter((r) => r.status === 'active')

  function toggleRecipe(id: string) {
    setRecipeIds((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const label = String(form.get('label') ?? '').trim()
    if (!label) {
      setError('Give it a name.')
      return
    }
    if (recipeIds.length === 0) {
      setError('Pick at least one recipe for the rotation.')
      return
    }
    const fields: SetMealFields = {
      label,
      weekday: Number(form.get('weekday')),
      recipe_ids: recipeIds,
      active: form.has('active'),
    }
    setBusy(true)
    setError('')
    try {
      onSaved(await saveSetMeal(household, fields, setMeal?.id))
    } catch (err) {
      if (fields.active && isUniqueViolation(err)) {
        setError(`${WEEKDAYS[fields.weekday]} already has an active set meal. Pause that one first.`)
      } else {
        setError("We couldn't save this set meal. Check your connection and try again.")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-card p-4">
      <fieldset disabled={busy} className="min-w-0 space-y-3 text-sm font-semibold [&>label]:block">
        <label>
          Name
          <input className={field} required name="label" defaultValue={setMeal?.label} placeholder="Taco Tuesday" />
        </label>
        <label>
          Weekday
          <select className={field} name="weekday" defaultValue={setMeal?.weekday ?? 2}>
            {WEEKDAYS.map((day, i) => (
              <option key={day} value={i}>
                {day}
              </option>
            ))}
          </select>
        </label>
        <div>
          Rotation
          {activeRecipes.length === 0 ? (
            <p className="mt-1 font-normal text-ink-2">Add a recipe first, then come back here.</p>
          ) : (
            <ul className="mt-1 max-h-64 space-y-1 overflow-y-auto rounded-xl border border-line p-2">
              {activeRecipes.map((r) => (
                <li key={r.id}>
                  <label className="flex min-h-11 items-center gap-2 px-2 font-normal">
                    <input
                      type="checkbox"
                      checked={recipeIds.includes(r.id)}
                      onChange={() => toggleRecipe(r.id)}
                      className="size-5 shrink-0 accent-basil"
                    />
                    {r.title}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="flex min-h-12 items-center gap-2 rounded-xl bg-saffron-tint p-3">
          <input type="checkbox" name="active" defaultChecked={setMeal?.active ?? true} className="size-5 accent-basil" />
          Active
        </label>
        {error && (
          <p role="alert" className="text-tomato">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" className="grow">
            {busy ? 'Saving…' : 'Save set meal'}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
