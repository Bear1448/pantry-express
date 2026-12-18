import { useCallback, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Card } from '../components/Card'
import { RecipeThumbnail } from '../components/RecipeThumbnail'
import { Tag } from '../components/Tag'
import { Button } from '../components/Button'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { BackIcon, MinusIcon, PlusIcon, ThumbsUpIcon } from '../components/icons'
import { useMe, type Me } from '../lib/me'
import { loadRecipePage, rate, retireRecipe, type Rating, type RecipeIngredient } from '../lib/data/recipes'
import { formatQty, isCounted, pluralUnit, scaleQty } from '../lib/scale'
import type { Item } from '../lib/data/items'

function todayLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function RecipeDetail() {
  const { id } = useParams<{ id: string }>()
  const me = useMe()
  const householdId = me.status === 'signed-in' ? me.me.householdId : null
  const load = useCallback(() => loadRecipePage(id ?? '', householdId ?? ''), [id, householdId])
  if (me.status !== 'signed-in' || !id) return null
  return (
    <TabHeader
      tab="recipes"
      title="Recipe"
      meta={
        <Link to="/recipes" className="inline-flex min-h-11 items-center gap-1 text-ink">
          <BackIcon className="size-5" />
          Recipes
        </Link>
      }
      right={<HeaderAvatarButton />}
    >
      <SettingsData load={load}>
        {(data) => <RecipeBody recipeId={id} me={me.me} {...data} />}
      </SettingsData>
    </TabHeader>
  )
}

function RecipeBody({
  recipeId,
  me,
  recipe,
  ingredients,
  ratings,
  items,
  headcount,
}: {
  recipeId: string
  me: Me
} & Awaited<ReturnType<typeof loadRecipePage>>) {
  const navigate = useNavigate()
  const [servings, setServings] = useState(headcount)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const scalable = ingredients.filter((ing) => ing.qty != null && items.some((i) => i.id === ing.item_id))
  const canScale = scalable.length > 0
  const hasUnscaled = ingredients.length > scalable.length
  const canDelete = me.role !== 'helper'

  async function deleteRecipe() {
    if (!window.confirm(`Delete "${recipe.title}"? This can't be undone.`)) return
    setDeleting(true)
    setDeleteError('')
    try {
      await retireRecipe(recipeId)
      navigate('/recipes')
    } catch {
      setDeleteError("We couldn't delete this recipe. Check your connection and try again.")
      setDeleting(false)
    }
  }

  return (
    <>
      <Card className="mb-3 border border-line p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-[22px] font-extrabold leading-tight [overflow-wrap:anywhere]">
            {recipe.title}
          </h2>
          <RecipeThumbnail url={recipe.image_url} />
          {recipe.source === 'ai' && recipe.status === 'draft' && <Tag variant="ai-draft" className="shrink-0" />}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
          <span className="rounded-lg bg-paper px-2 py-1 font-semibold capitalize">{recipe.difficulty}</span>
          {recipe.total_minutes && (
            <span className="rounded-lg bg-paper px-2 py-1 font-semibold">{recipe.total_minutes} min</span>
          )}
          {recipe.source_url && /^https?:\/\//.test(recipe.source_url) && (
            <a className="inline-flex min-h-11 items-center font-semibold text-basil underline"
              href={recipe.source_url} target="_blank" rel="noopener noreferrer">Original recipe</a>
          )}
          {recipe.makes_leftovers && <span>Makes leftovers</span>}
          {recipe.tags.map((t) => (
            <span key={t} className="rounded-lg bg-paper px-2 py-1">
              {t}
            </span>
          ))}
        </div>
        <div className="mt-3 flex gap-3">
          <Link to={`/recipes/${recipeId}/edit`} className="flex min-h-11 grow items-center justify-center rounded-[14px] border-2 border-ink px-4 text-[15px] font-semibold text-ink">
            Edit recipe
          </Link>
          {canDelete && (
            <Button type="button" variant="danger" disabled={deleting}
              onClick={() => void deleteRecipe()}
              className="grow">
              {deleting ? 'Deleting…' : 'Delete recipe'}
            </Button>
          )}
        </div>
        {deleteError && <p role="alert" className="mt-2 text-tomato">{deleteError}</p>}
      </Card>

      <Card className="mb-3 border border-line p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-[19px] font-extrabold">Servings</h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Fewer servings"
              disabled={!canScale || servings <= 1}
              onClick={() => setServings((s) => Math.max(1, s - 1))}
              className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink disabled:opacity-40"
            >
              <MinusIcon className="size-5" />
            </button>
            <span className="w-8 text-center font-display text-[22px] font-extrabold">{servings}</span>
            <button
              type="button"
              aria-label="More servings"
              disabled={!canScale}
              onClick={() => setServings((s) => s + 1)}
              className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink disabled:opacity-40"
            >
              <PlusIcon className="size-5" />
            </button>
          </div>
        </div>
      </Card>

      <Card className="mb-3 border border-line p-4">
        <h3 className="mb-2 font-display text-[19px] font-extrabold">Ingredients</h3>
        {hasUnscaled && (
          <p className="mb-2 text-[13px] text-ink-2">Some amounts are for the original {recipe.servings} servings.</p>
        )}
        {ingredients.length === 0 ? (
          <p className="text-[15px] text-ink-2">No ingredients yet. Edit recipe to add some.</p>
        ) : (
          <ul className="divide-y divide-line">
            {ingredients.map((ing) => (
              <IngredientRow key={ing.id} ing={ing} items={items} servings={recipe.servings} target={servings} />
            ))}
          </ul>
        )}
      </Card>

      <Card className="mb-3 border border-line p-4">
        <h3 className="mb-2 font-display text-[19px] font-extrabold">Steps</h3>
        {recipe.steps.length === 0 ? (
          <p className="text-[15px] text-ink-2">No steps yet. Edit recipe to add some.</p>
        ) : (
          <ol className="list-decimal space-y-2 pl-5 text-[15px]">
            {recipe.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        )}
      </Card>

      {recipe.notes && (
        <Card className="mb-3 border border-line p-4">
          <h3 className="mb-2 font-display text-[19px] font-extrabold">Notes</h3>
          <p className="whitespace-pre-wrap text-[15px] text-ink-2">{recipe.notes}</p>
        </Card>
      )}

      <RatingForm
        householdId={me.householdId}
        recipeId={recipeId}
        memberId={me.memberId}
        existing={ratings.filter((r) => r.member_id === me.memberId)}
      />
    </>
  )
}

function IngredientRow({
  ing,
  items,
  servings,
  target,
}: {
  ing: RecipeIngredient
  items: Item[]
  servings: number
  target: number
}) {
  const item = items.find((i) => i.id === ing.item_id)
  // raw_text already carries its own quantity in words, so a computed amount only ever pairs
  // with a resolved item's bare name; anything we can't scale falls back to raw_text as-is.
  const scaled = item && ing.qty != null ? scaleQty(ing.qty, servings, target, isCounted(ing.unit)) : null
  const amount = scaled != null ? formatQty(scaled) : null
  const unit = ing.unit && scaled != null ? pluralUnit(ing.unit, scaled) : ing.unit
  return (
    <li className="min-h-12 py-2 text-[15px]">
      {amount ? (
        <>
          <span className="font-semibold">
            {amount}
            {unit ? ` ${unit}` : ''}
          </span>{' '}
          {item!.name}
        </>
      ) : (
        <span className="italic text-ink-2">{ing.raw_text}</span>
      )}
      {amount && ing.note && <span className="text-ink-2"> ({ing.note})</span>}
      {ing.optional && <span className="ml-2 text-[13px] text-ink-2">optional</span>}
    </li>
  )
}

function RatingForm({
  householdId,
  recipeId,
  memberId,
  existing,
}: {
  householdId: string
  recipeId: string
  memberId: string
  existing: Rating[]
}) {
  const today = todayLocal()
  const [saved, setSaved] = useState<Rating | null>(existing.find((r) => r.cooked_on === today) ?? null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(score: 1 | -1) {
    setBusy(true)
    setError('')
    try {
      const result = await rate(householdId, recipeId, memberId, score, note.trim() || null, today)
      setSaved(result)
    } catch {
      setError("We couldn't save that rating. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mb-3 border border-line p-4">
      <h3 className="mb-2 font-display text-[19px] font-extrabold">Made this today?</h3>
      {saved ? (
        <div className="flex items-start gap-2 text-[15px] text-ink-2">
          <ThumbsUpIcon className={`size-5 shrink-0 ${saved.score === -1 ? 'rotate-180' : ''}`} />
          <span>
            Thanks, we saved your rating for today{saved.note ? `: “${saved.note}”` : '.'}
          </span>
        </div>
      ) : (
        <>
          <label className="mb-3 block">
            <span className="sr-only">Note</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add a note (optional)"
              className="min-h-12 w-full rounded-xl border border-line bg-paper px-3 placeholder:text-ink-2"
            />
          </label>
          <div className="flex gap-3">
            <Button disabled={busy} onClick={() => void submit(1)} className="grow">
              <ThumbsUpIcon className="mr-2 size-5" />
              Loved it
            </Button>
            <Button disabled={busy} variant="secondary" onClick={() => void submit(-1)} className="grow">
              <ThumbsUpIcon className="mr-2 size-5 rotate-180" />
              Not for us
            </Button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-tomato">
              {error}
            </p>
          )}
        </>
      )}
    </Card>
  )
}
