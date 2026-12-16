import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '../components/Button'
import { RecipeThumbnail } from '../components/RecipeThumbnail'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { BackIcon, XIcon } from '../components/icons'
import { useMe } from '../lib/me'
import { loadStores, type Category } from '../lib/data/stores'
import { parseBulkLines, newItems, type DraftLine } from '../lib/recipeLines'
import type { ImportDraft } from '../lib/importDraft'
import { loadItems, type Item } from '../lib/data/items'
import {
  loadRecipe,
  saveRecipe,
  type Difficulty,
  type Recipe,
  type RecipeIngredient,
} from '../lib/data/recipes'

const field =
  'block mt-1 min-h-12 w-full min-w-0 rounded-xl border border-line bg-card px-3 text-base font-normal text-ink placeholder:text-ink-2'
const textareaField =
  'block mt-1 w-full min-w-0 rounded-xl border border-line bg-card px-3 py-2 text-base font-normal text-ink placeholder:text-ink-2'

function draftFromIngredient(i: RecipeIngredient): DraftLine {
  return { id: i.id, raw_text: i.raw_text, qty: i.qty, unit: i.unit, item_id: i.item_id, note: i.note, optional: i.optional }
}

async function loadFormData(id?: string) {
  const [items, { categories }] = await Promise.all([loadItems(), loadStores()])
  if (!id) return { items, categories, recipe: undefined, ingredients: [] as RecipeIngredient[] }
  const { recipe, ingredients } = await loadRecipe(id)
  return { items, categories, recipe, ingredients }
}

export function RecipeForm({ draft }: { draft?: ImportDraft }) {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const me = useMe()
  const load = useCallback(() => loadFormData(id), [id])
  if (me.status !== 'signed-in') return null
  const backTo = id ? `/recipes/${id}` : '/recipes'
  return (
    <TabHeader
      tab="recipes"
      title={draft ? 'Review recipe' : id ? 'Edit recipe' : 'Add recipe'}
      meta={
        <Link to={backTo} className="inline-flex min-h-11 items-center gap-1 text-ink">
          <BackIcon className="size-5" />
          {id ? 'Recipe' : 'Recipes'}
        </Link>
      }
      right={<HeaderAvatarButton />}
    >
      <SettingsData load={load}>
        {({ items, categories, recipe, ingredients }) => (
          <RecipeFields
            categories={me.me.role === 'helper' ? null : categories}
            draft={draft}
            items={items}
            recipe={recipe}
            ingredients={ingredients}
            onSaved={(saved) => navigate(`/recipes/${saved.id}`)}
            onCancel={() => navigate(backTo)}
          />
        )}
      </SettingsData>
    </TabHeader>
  )
}

function RecipeFields({
  categories,
  draft,
  items,
  recipe,
  ingredients,
  onSaved,
  onCancel,
}: {
  categories: Category[] | null
  draft?: ImportDraft
  items: Item[]
  recipe?: Recipe
  ingredients: RecipeIngredient[]
  onSaved: (recipe: Recipe) => void
  onCancel: () => void
}) {
  const [lines, setLines] = useState<DraftLine[]>(() =>
    draft ? parseBulkLines(draft.ingredients.join('\n'), items) : ingredients.map(draftFromIngredient),
  )
  const [bulk, setBulk] = useState('')
  const pending = useMemo(() => parseBulkLines(bulk, items), [bulk, items])
  const allLines = [...lines, ...pending]
  const groups = categories?.length ? newItems(allLines) : []
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    if (!value('title')) {
      setError('Give the recipe a title.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const additions = new Map<string, { name: string; category_id: string }>()
      for (const group of groups) {
        const category_id = value('category:' + group.name)
        if (category_id && category_id !== 'skip') {
          for (const id of group.ids) additions.set(id, { name: group.name, category_id })
        }
      }
      const saved = await saveRecipe(
        {
          title: value('title'),
          servings: Number(value('servings')) || 4,
          difficulty: value('difficulty') as Difficulty,
          makes_leftovers: form.has('makes_leftovers'),
          tags: value('tags')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          steps: value('steps')
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          notes: value('notes') || null,
        },
        allLines.map(({ id, raw_text, qty, unit, item_id, note, optional }) => ({
          new_item: additions.get(id),
          raw_text,
          qty,
          unit,
          item_id,
          note,
          optional,
        })),
        recipe?.id,
        draft?.sourceUrl ? { ...draft, sourceUrl: draft.sourceUrl } : undefined,
      )
      onSaved(saved)
    } catch {
      setError("We couldn't save this recipe. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="rounded-2xl border border-line bg-card p-4">
      {draft && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl bg-saffron-tint p-3 text-sm">
          <div className="min-w-0">
            <p className="font-bold">Check this over, then save</p>
            {draft.totalMinutes && <p>{draft.totalMinutes} min</p>}
            {draft.sourceUrl && (
              <p className="mt-1 truncate text-[13px]">Imported from {new URL(draft.sourceUrl).hostname}</p>
            )}
          </div>
          <RecipeThumbnail url={draft.imageUrl} />
        </div>
      )}
      <fieldset disabled={busy} className="space-y-4 text-sm font-semibold [&>label]:block">
        <label>
          Title
          <input className={field} required name="title" defaultValue={recipe?.title ?? draft?.title} placeholder="Weeknight tacos" />
        </label>
        <div className="flex gap-3">
          <label className="grow">
            Servings
            <input
              className={field}
              type="number"
              min={1}
              max={50}
              required
              name="servings"
              defaultValue={recipe?.servings ?? draft?.servings ?? 4}
            />
          </label>
          <label className="grow">
            Difficulty
            <select className={field} name="difficulty" defaultValue={recipe?.difficulty ?? 'easy'}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>
        </div>
        <label className="min-h-12 rounded-xl bg-saffron-tint p-3">
          <input
            type="checkbox"
            name="makes_leftovers"
            defaultChecked={recipe?.makes_leftovers}
            className="mr-2 size-5 align-middle accent-basil"
          />
          Makes leftovers
        </label>
        <label>
          Tags <span className="font-normal text-ink-2">(separate with commas)</span>
          <input className={field} name="tags" defaultValue={recipe?.tags.join(', ')} placeholder="Mexican, quick" />
        </label>
        <IngredientEditor
          helper={categories === null}
          lines={lines} onLines={setLines} bulk={bulk} onBulk={setBulk} items={items} pending={pending}
        />
        {groups.map(({ name }) => (
          <label key={name} className="rounded-xl bg-tint-recipes p-3 [overflow-wrap:anywhere]">
            Category for {name}
            <select className={field} name={'category:' + name} required defaultValue="">
              <option value="" disabled>Choose a category</option>
              {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="skip">Keep unmatched</option>
            </select>
            <span className="mt-1 block text-[13px] font-normal">Choosing a category adds this item when you save.</span>
          </label>
        ))}
        <label>
          Steps <span className="font-normal text-ink-2">(one per line)</span>
          <textarea
            className={textareaField}
            name="steps"
            rows={5}
            defaultValue={(recipe?.steps ?? draft?.steps)?.join('\n')}
            placeholder={'Brown the beef\nWarm the tortillas'}
          />
        </label>
        <label>
          Notes
          <textarea className={textareaField} name="notes" rows={3} defaultValue={recipe?.notes ?? ''} />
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
            {busy ? 'Saving…' : 'Save recipe'}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}

function IngredientEditor({
  helper,
  pending,
  lines,
  onLines,
  bulk,
  onBulk,
  items,
}: {
  helper: boolean
  pending: DraftLine[]
  lines: DraftLine[]
  onLines: (lines: DraftLine[]) => void
  bulk: string
  onBulk: (bulk: string) => void
  items: Item[]
}) {
  function addLines() {
    if (pending.length) onLines([...lines, ...pending])
    onBulk('')
  }

  return (
    <div>
      {lines.length > 0 && (
        <ul aria-label="Ingredient matches" className="mb-3 space-y-2">
          {lines.map((line, i) => (
            <li key={line.id} className="grid grid-cols-[minmax(0,1fr)_44px] items-center gap-x-2 rounded-xl border border-line bg-paper p-2">
              <span className="px-1 text-[15px] [overflow-wrap:anywhere]">{line.raw_text}</span>
              <label className="col-span-2 row-start-2">
                <span className="sr-only">Matched item for {line.raw_text}</span>
                <select
                  value={line.item_id ?? ''}
                  onChange={(e) => {
                    const next = [...lines]
                    next[i] = { ...line, item_id: e.target.value || null }
                    onLines(next)
                  }}
                  className="h-11 w-full rounded-lg border border-line bg-card px-2 text-sm font-normal"
                >
                  <option value="">
                    {!line.candidate ? 'No match' : helper ? 'Not matched yet, a cook can add it' : 'No existing match'}
                  </option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                aria-label={`Remove ${line.raw_text}`}
                onClick={() => onLines(lines.filter((_, j) => j !== i))}
                className="col-start-2 row-start-1 grid size-11 place-items-center rounded-lg text-tomato"
              >
                <XIcon className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="block">
        Ingredients <span className="font-normal text-ink-2">(paste one per line)</span>
        <textarea
          className={textareaField}
          value={bulk}
          onChange={(e) => onBulk(e.target.value)}
          rows={4}
          placeholder={'2 cups chopped onion\n1 lb ground beef'}
        />
      </label>
      <Button type="button" variant="secondary" onClick={addLines} className="mt-2 w-full">
        Add lines
      </Button>
    </div>
  )
}
