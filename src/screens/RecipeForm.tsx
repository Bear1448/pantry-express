import { useCallback, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '../components/Button'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { BackIcon, XIcon } from '../components/icons'
import { useMe } from '../lib/me'
import { loadItems, type Item } from '../lib/data/items'
import {
  loadRecipe,
  saveRecipe,
  type Difficulty,
  type Recipe,
  type RecipeIngredient,
  type RecipeIngredientFields,
} from '../lib/data/recipes'

const field =
  'block mt-1 min-h-12 w-full min-w-0 rounded-xl border border-line bg-card px-3 text-base font-normal text-ink placeholder:text-ink-2'
const textareaField =
  'block mt-1 w-full min-w-0 rounded-xl border border-line bg-card px-3 py-2 text-base font-normal text-ink placeholder:text-ink-2'

type DraftLine = RecipeIngredientFields & { id: string }

function draftFromIngredient(i: RecipeIngredient): DraftLine {
  return { id: i.id, raw_text: i.raw_text, qty: i.qty, unit: i.unit, item_id: i.item_id, note: i.note, optional: i.optional }
}

// Lines fresh off the paste box have no structured qty/unit/note yet: until the ingredient
// line parser lands, only raw_text and a hand-picked item are known.
function parseBulkLines(text: string): DraftLine[] {
  return text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((raw_text) => ({
      id: crypto.randomUUID(),
      raw_text,
      qty: null,
      unit: null,
      item_id: null,
      note: null,
      optional: false,
    }))
}

async function loadFormData(id?: string) {
  const items = await loadItems()
  if (!id) return { items, recipe: undefined, ingredients: [] as RecipeIngredient[] }
  const { recipe, ingredients } = await loadRecipe(id)
  return { items, recipe, ingredients }
}

export function RecipeForm() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const me = useMe()
  const load = useCallback(() => loadFormData(id), [id])
  if (me.status !== 'signed-in') return null
  const backTo = id ? `/recipes/${id}` : '/recipes'
  return (
    <TabHeader
      tab="recipes"
      title={id ? 'Edit recipe' : 'Add recipe'}
      meta={
        <Link to={backTo} className="inline-flex min-h-11 items-center gap-1 text-ink">
          <BackIcon className="size-5" />
          {id ? 'Recipe' : 'Recipes'}
        </Link>
      }
      right={<HeaderAvatarButton />}
    >
      <SettingsData load={load}>
        {({ items, recipe, ingredients }) => (
          <RecipeFields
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
  items,
  recipe,
  ingredients,
  onSaved,
  onCancel,
}: {
  items: Item[]
  recipe?: Recipe
  ingredients: RecipeIngredient[]
  onSaved: (recipe: Recipe) => void
  onCancel: () => void
}) {
  const [lines, setLines] = useState<DraftLine[]>(ingredients.map(draftFromIngredient))
  const [bulk, setBulk] = useState('')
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
      // a line still sitting in the paste box (never moved down with "Add lines") is saved too
      const allLines = [...lines, ...parseBulkLines(bulk)]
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
        allLines.map(({ raw_text, qty, unit, item_id, note, optional }) => ({
          raw_text,
          qty,
          unit,
          item_id,
          note,
          optional,
        })),
        recipe?.id,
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
      <fieldset disabled={busy} className="space-y-4 text-sm font-semibold [&>label]:block">
        <label>
          Title
          <input className={field} required name="title" defaultValue={recipe?.title} placeholder="Weeknight tacos" />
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
              defaultValue={recipe?.servings ?? 4}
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
        <IngredientEditor lines={lines} onLines={setLines} bulk={bulk} onBulk={setBulk} items={items} />
        <label>
          Steps <span className="font-normal text-ink-2">(one per line)</span>
          <textarea
            className={textareaField}
            name="steps"
            rows={5}
            defaultValue={recipe?.steps.join('\n')}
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
  lines,
  onLines,
  bulk,
  onBulk,
  items,
}: {
  lines: DraftLine[]
  onLines: (lines: DraftLine[]) => void
  bulk: string
  onBulk: (bulk: string) => void
  items: Item[]
}) {
  function addLines() {
    const next = parseBulkLines(bulk)
    if (next.length) onLines([...lines, ...next])
    onBulk('')
  }

  return (
    <div>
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
      {lines.length > 0 && (
        <ul className="mt-3 space-y-2">
          {lines.map((line, i) => (
            <li key={line.id} className="flex items-center gap-2 rounded-xl border border-line bg-paper p-2">
              <span className="min-w-0 grow text-[15px] font-normal [overflow-wrap:anywhere]">{line.raw_text}</span>
              <label>
                <span className="sr-only">Matched item for {line.raw_text}</span>
                <select
                  value={line.item_id ?? ''}
                  onChange={(e) => {
                    const next = [...lines]
                    next[i] = { ...line, item_id: e.target.value || null }
                    onLines(next)
                  }}
                  className="h-11 max-w-36 rounded-lg border border-line bg-card px-2 text-sm font-normal"
                >
                  <option value="">No match</option>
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
                className="grid size-11 shrink-0 place-items-center rounded-lg text-tomato"
              >
                <XIcon className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
