import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '../components/Button'
import { RecipeThumbnail } from '../components/RecipeThumbnail'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { BackIcon, ChevronUpIcon, PlusIcon, XIcon } from '../components/icons'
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
const unsavedWarning = 'Discard unsaved changes to this recipe?'

interface DraftStep {
  id: string
  text: string
}

// Up/down reordering for a row list: swap with the neighbor in that direction, or do nothing
// at an end -- the caller just disables that button instead of special-casing it here.
function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction
  if (target < 0 || target >= items.length) return items
  const next = [...items]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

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
  const [dirty, setDirty] = useState(false)
  if (me.status !== 'signed-in') return null
  const backTo = id ? `/recipes/${id}` : '/recipes'

  function leave() {
    navigate(backTo)
  }

  return (
    <TabHeader
      tab="recipes"
      title={draft ? 'Review recipe' : id ? 'Edit recipe' : 'Add recipe'}
      meta={
        <Link
          to={backTo}
          onClick={(e) => {
            if (dirty && !window.confirm(unsavedWarning)) e.preventDefault()
          }}
          className="inline-flex min-h-11 items-center gap-1 text-ink"
        >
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
            onDirtyChange={setDirty}
            onSaved={(saved) => navigate(`/recipes/${saved.id}`)}
            onCancel={leave}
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
  onDirtyChange,
  onSaved,
  onCancel,
}: {
  categories: Category[] | null
  draft?: ImportDraft
  items: Item[]
  recipe?: Recipe
  ingredients: RecipeIngredient[]
  onDirtyChange: (dirty: boolean) => void
  onSaved: (recipe: Recipe) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(recipe?.title ?? draft?.title ?? '')
  const [servings, setServings] = useState(String(recipe?.servings ?? draft?.servings ?? 4))
  const [difficulty, setDifficulty] = useState<Difficulty>(recipe?.difficulty ?? 'easy')
  const [makesLeftovers, setMakesLeftovers] = useState(recipe?.makes_leftovers ?? false)
  const [tags, setTags] = useState(recipe?.tags.join(', ') ?? '')
  const [notes, setNotes] = useState(recipe?.notes ?? '')
  const [steps, setSteps] = useState<DraftStep[]>(() =>
    (recipe?.steps ?? draft?.steps ?? []).map((text) => ({ id: crypto.randomUUID(), text })),
  )
  const [lines, setLines] = useState<DraftLine[]>(() =>
    draft ? parseBulkLines(draft.ingredients.join('\n'), items) : ingredients.map(draftFromIngredient),
  )
  const [bulk, setBulk] = useState('')
  const [categoryChoices, setCategoryChoices] = useState<Record<string, string>>({})
  const pending = useMemo(() => parseBulkLines(bulk, items), [bulk, items])
  const allLines = [...lines, ...pending]
  const groups = categories?.length ? newItems(allLines) : []
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const snapshot = JSON.stringify({
    title: title.trim(),
    servings,
    difficulty,
    makesLeftovers,
    tags: tags.trim(),
    notes: notes.trim(),
    steps: steps.map((s) => s.text.trim()).filter(Boolean),
    lines: lines.map(({ raw_text, qty, unit, item_id, note, optional }) => ({ raw_text, qty, unit, item_id, note, optional })),
  })
  const initialSnapshot = useRef(snapshot)
  const dirty = snapshot !== initialSnapshot.current || bulk.trim() !== ''

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function cancel() {
    if (!dirty || window.confirm(unsavedWarning)) onCancel()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Give the recipe a title.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const additions = new Map<string, { name: string; category_id: string }>()
      for (const group of groups) {
        const category_id = categoryChoices[group.name]
        if (category_id && category_id !== 'skip') {
          for (const id of group.ids) additions.set(id, { name: group.name, category_id })
        }
      }
      const saved = await saveRecipe(
        {
          title: trimmedTitle,
          servings: Number(servings) || 4,
          difficulty,
          makes_leftovers: makesLeftovers,
          tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
          steps: steps.map((s) => s.text.trim()).filter(Boolean),
          notes: notes.trim() || null,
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
          <input className={field} required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Weeknight tacos" />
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
              value={servings}
              onChange={(e) => setServings(e.target.value)}
            />
          </label>
          <label className="grow">
            Difficulty
            <select className={field} value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>
        </div>
        <label className="min-h-12 rounded-xl bg-saffron-tint p-3">
          <input
            type="checkbox"
            checked={makesLeftovers}
            onChange={(e) => setMakesLeftovers(e.target.checked)}
            className="mr-2 size-5 align-middle accent-basil"
          />
          Makes leftovers
        </label>
        <label>
          Tags <span className="font-normal text-ink-2">(separate with commas)</span>
          <input className={field} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Mexican, quick" />
        </label>
        <IngredientEditor
          helper={categories === null}
          lines={lines} onLines={setLines} bulk={bulk} onBulk={setBulk} items={items} pending={pending}
        />
        {groups.map(({ name }) => (
          <label key={name} className="rounded-xl bg-tint-recipes p-3 [overflow-wrap:anywhere]">
            Category for {name}
            <select
              className={field}
              required
              value={categoryChoices[name] ?? ''}
              onChange={(e) => setCategoryChoices({ ...categoryChoices, [name]: e.target.value })}
            >
              <option value="" disabled>Choose a category</option>
              {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="skip">Keep unmatched</option>
            </select>
            <span className="mt-1 block text-[13px] font-normal">Choosing a category adds this item when you save.</span>
          </label>
        ))}
        <StepEditor steps={steps} onSteps={setSteps} />
        <label>
          Notes
          <textarea className={textareaField} value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </label>
        {error && (
          <p role="alert" className="text-tomato">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <Button variant="secondary" onClick={cancel}>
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

function RowMoveButtons({
  label,
  index,
  count,
  onMove,
  onRemove,
}: {
  label: string
  index: number
  count: number
  onMove: (direction: -1 | 1) => void
  onRemove: () => void
}) {
  return (
    <div className="mt-2 flex gap-2">
      <button
        type="button"
        aria-label={`Move ${label} up`}
        disabled={index === 0}
        onClick={() => onMove(-1)}
        className="grid size-11 place-items-center rounded-lg border border-line text-ink disabled:opacity-30"
      >
        <ChevronUpIcon className="size-5" />
      </button>
      <button
        type="button"
        aria-label={`Move ${label} down`}
        disabled={index === count - 1}
        onClick={() => onMove(1)}
        className="grid size-11 place-items-center rounded-lg border border-line text-ink disabled:opacity-30"
      >
        <ChevronUpIcon className="size-5 rotate-180" />
      </button>
      <button
        type="button"
        aria-label={`Remove ${label}`}
        onClick={onRemove}
        className="ml-auto grid size-11 place-items-center rounded-lg text-tomato"
      >
        <XIcon className="size-5" />
      </button>
    </div>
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
            <li key={line.id} className="rounded-xl border border-line bg-paper p-2">
              <span className="block px-1 py-1 text-[15px] [overflow-wrap:anywhere]">{line.raw_text}</span>
              <label className="block">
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
              <RowMoveButtons
                label={line.raw_text}
                index={i}
                count={lines.length}
                onMove={(direction) => onLines(moveItem(lines, i, direction))}
                onRemove={() => onLines(lines.filter((_, j) => j !== i))}
              />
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

function StepEditor({ steps, onSteps }: { steps: DraftStep[]; onSteps: (steps: DraftStep[]) => void }) {
  return (
    <div>
      <span className="block">Steps</span>
      {steps.length > 0 && (
        <ul aria-label="Steps" className="mb-3 mt-1 space-y-2">
          {steps.map((step, i) => (
            <li key={step.id} className="rounded-xl border border-line bg-paper p-2">
              <label className="block">
                <span className="sr-only">Step {i + 1}</span>
                <textarea
                  className={`${textareaField} mt-0`}
                  rows={2}
                  value={step.text}
                  onChange={(e) => {
                    const next = [...steps]
                    next[i] = { ...step, text: e.target.value }
                    onSteps(next)
                  }}
                  placeholder={`Step ${i + 1}`}
                />
              </label>
              <RowMoveButtons
                label={`step ${i + 1}`}
                index={i}
                count={steps.length}
                onMove={(direction) => onSteps(moveItem(steps, i, direction))}
                onRemove={() => onSteps(steps.filter((_, j) => j !== i))}
              />
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="secondary"
        onClick={() => onSteps([...steps, { id: crypto.randomUUID(), text: '' }])}
        className="w-full"
      >
        <PlusIcon className="mr-1 size-5" />
        Add step
      </Button>
    </div>
  )
}
