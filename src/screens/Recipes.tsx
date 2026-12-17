import { useState } from 'react'
import { Link } from 'react-router'
import { Card } from '../components/Card'
import { Tag } from '../components/Tag'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { CheckIcon, PlusIcon } from '../components/icons'
import { useCardLongPress } from '../lib/cardFound'
import { loadRecipes } from '../lib/data/recipes'
import { isHaventHadInAWhile } from '../lib/recipeStats'
import { fromDateKey, todayKey } from '../lib/week'

type RecipeSummary = Awaited<ReturnType<typeof loadRecipes>>[number]
type Filter = 'all' | 'make-again' | 'stale' | 'new' | 'ai-drafts'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'make-again', label: 'Make again' },
  { id: 'stale', label: "Haven't had in a while" },
  { id: 'new', label: 'New' },
  { id: 'ai-drafts', label: 'AI drafts' },
]

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function lastMadeLabel(lastMade: string) {
  const date = fromDateKey(lastMade)
  return `${MONTH_NAMES[date.getMonth()]} ${date.getDate()}`
}

const addButton =
  'flex min-h-[46px] items-center justify-center rounded-full bg-saffron px-5 text-[15px] font-semibold text-ink'

export function Recipes() {
  return (
    <TabHeader
      tab="recipes"
      title="Recipes"
      meta={<Link to="/recipes/import" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">Import link</Link>}
      right={
        <div className="flex items-center gap-2">
          <Link to="/recipes/new" className={addButton}>
            <PlusIcon className="mr-1 size-5" />
            Add
          </Link>
          <HeaderAvatarButton />
        </div>
      }
    >
      <SettingsData load={loadRecipes}>{(recipes) => <RecipeList recipes={recipes} />}</SettingsData>
    </TabHeader>
  )
}

function RecipeList({ recipes }: { recipes: RecipeSummary[] }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [tag, setTag] = useState<string | null>(null)
  const term = query.trim().toLowerCase()
  // normal browsing is active recipes only; AI drafts (answers waiting on Accept) only show
  // through their own filter
  const visible = recipes.filter((r) => (filter === 'ai-drafts' ? r.source === 'ai' && r.status === 'draft' : r.status === 'active'))
  const tags = [...new Set(visible.flatMap((r) => r.tags))].sort()
  const filtered = visible
    .filter((r) => !term || r.title.toLowerCase().includes(term))
    .filter((r) => !tag || r.tags.includes(tag))
    .filter((r) => {
      if (filter === 'make-again') return r.score > 0
      if (filter === 'stale') return isHaventHadInAWhile(r, todayKey())
      if (filter === 'new') return r.timesMade === 0
      return true
    })

  return (
    <>
      <label className="mb-3 block rounded-2xl border border-line bg-card p-3">
        <span className="sr-only">Search recipes</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search recipes"
          className="min-h-12 w-full rounded-xl bg-paper px-3 placeholder:text-ink-2"
        />
      </label>
      <div className="mb-3 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
              filter === f.id ? 'bg-ink text-white' : 'border border-line bg-card text-ink'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {tags.map((t) => (
            <button
              key={t}
              aria-pressed={tag === t}
              onClick={() => setTag(tag === t ? null : t)}
              className={`flex min-h-11 min-w-11 items-center gap-1 rounded-full px-3 text-xs font-bold uppercase tracking-wide ${
                tag === t ? 'bg-coral text-ink' : 'border border-line bg-card text-ink-2'
              }`}
            >
              {tag === t && <CheckIcon className="size-3.5" />}
              {t}
            </button>
          ))}
        </div>
      )}
      {!filtered.length &&
        (recipes.length === 0 ? (
          <Card className="border border-dashed border-line px-5 py-8 text-center">
            <p className="text-[15px] text-ink-2">Add your first family recipe.</p>
          </Card>
        ) : (
          <Card className="p-4">No recipes found. Try another search or tap Add.</Card>
        ))}
      <ul className="space-y-3">
        {filtered.map((r) => (
          <RecipeCard key={r.id} recipe={r} />
        ))}
      </ul>
    </>
  )
}

function RecipeCard({ recipe: r }: { recipe: RecipeSummary }) {
  const longPress = useCardLongPress('recipe', r.id)
  return (
    <li>
      <Link to={`/recipes/${r.id}`} className="block rounded-2xl bg-card p-4" {...longPress}>
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-[19px] font-extrabold leading-tight [overflow-wrap:anywhere]">{r.title}</h2>
          {r.source === 'ai' && r.status === 'draft' && <Tag variant="ai-draft" className="shrink-0" />}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
          <span className="rounded-lg bg-paper px-2 py-1 font-semibold capitalize">{r.difficulty}</span>
          <span>
            {r.timesMade > 0
              ? `Made ${r.timesMade} time${r.timesMade === 1 ? '' : 's'}${r.lastMade ? `, last on ${lastMadeLabel(r.lastMade)}` : ''}`
              : 'Not cooked yet'}
          </span>
          {r.makes_leftovers && <span>Makes leftovers</span>}
          {r.tags.map((t) => (
            <span key={t} className="rounded-lg bg-paper px-2 py-1">
              {t}
            </span>
          ))}
        </div>
      </Link>
    </li>
  )
}
