import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { BackIcon } from '../components/icons'
import { importRecipe } from '../lib/data/importRecipe'
import { webUrl, type ImportDraft } from '../lib/importDraft'
import { splitRecipeText } from '../lib/splitRecipeText'
import { buildReadRecipeLinkPrompt, parseReadRecipeLinkAnswer } from '../lib/ai/readRecipeLink'
import { RecipeForm } from './RecipeForm'

const field = 'mt-2 block w-full rounded-xl border border-line bg-card p-3 text-base font-normal placeholder:text-ink-2'
const CLAUDE_URL = 'https://claude.ai/new'

export function RecipeImport() {
  const [paste, setPaste] = useState(false)
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState<AbortController>()
  const [draft, setDraft] = useState<ImportDraft>()
  const [asking, setAsking] = useState(false)
  const [askCopied, setAskCopied] = useState(false)
  const [askPasted, setAskPasted] = useState('')
  const [askError, setAskError] = useState('')
  useEffect(() => () => pending?.abort(), [pending])

  function startPaste() {
    setPaste(true)
    setAsking(false)
    setError('')
  }

  function startAsking() {
    setAsking(true)
    setAskCopied(false)
    setAskPasted('')
    setAskError('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    const source = webUrl.safeParse(url.trim())
    if (paste) {
      const parts = splitRecipeText(text)
      if (!parts) return setError('Add an Ingredients or Directions heading on its own line.')
      setDraft({ ...parts, sourceUrl: source.data ?? null, imageUrl: null, servings: null, totalMinutes: null })
      return
    }
    if (!source.success) return setError('Enter a full http:// or https:// link.')
    const controller = new AbortController()
    setPending(controller)
    try {
      const result = await importRecipe(source.data, controller.signal)
      if (controller.signal.aborted) return
      if (result.draft) setDraft(result.draft)
      else setError(result.error)
    } catch {
      if (!controller.signal.aborted) setError('Couldn’t reach the importer. Try pasting the recipe text.')
    } finally {
      if (!controller.signal.aborted) setPending(undefined)
    }
  }

  async function handleCopyPrompt(prompt: string) {
    try {
      await navigator.clipboard.writeText(prompt)
    } catch {
      // clipboard access can fail or be unavailable; the prompt is still shown to copy by hand
    }
    setAskCopied(true)
  }

  function handleCheckAnswer() {
    setAskError('')
    try {
      setDraft(parseReadRecipeLinkAnswer(askPasted, webUrl.safeParse(url.trim()).data ?? ''))
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'That answer was not something we could use.')
    }
  }

  if (draft) return <RecipeForm draft={draft} />

  if (asking) {
    const prompt = buildReadRecipeLinkPrompt(url.trim())
    return (
      <TabHeader tab="recipes" title="Ask Claude to read it" right={<HeaderAvatarButton />}
        meta={<Link to="/recipes" className="inline-flex min-h-11 items-center gap-1"><BackIcon className="size-5" />Recipes</Link>}>
        <div className="space-y-3 rounded-2xl border border-line bg-card p-4 text-sm font-semibold">
          <p>Copy the prompt, paste it into Claude, then paste its answer back below.</p>
          <label className="block">
            Prompt to paste into Claude
            <textarea className={`${field} font-normal`} rows={6} readOnly value={prompt} />
          </label>
          <div className="flex gap-3">
            <Button variant="secondary" className="grow" onClick={() => void handleCopyPrompt(prompt)}>
              {askCopied ? 'Copied!' : 'Copy prompt'}
            </Button>
            <Button variant="pill" className="grow" onClick={() => window.open(CLAUDE_URL, '_blank', 'noopener,noreferrer')}>
              Open Claude
            </Button>
          </div>
          <label className="block">
            Paste Claude's answer here
            <textarea className={field} rows={8} value={askPasted} onChange={(e) => setAskPasted(e.target.value)}
              placeholder="Paste the whole answer, including the { } part" />
          </label>
          {askError && <p role="alert" className="text-tomato">{askError}</p>}
          <Button className="w-full" disabled={!askPasted.trim()} onClick={handleCheckAnswer}>Check answer</Button>
          <Button className="w-full" variant="secondary" onClick={() => setAsking(false)}>Back</Button>
        </div>
      </TabHeader>
    )
  }

  return (
    <TabHeader tab="recipes" title={paste ? 'Paste recipe' : 'Import link'} right={<HeaderAvatarButton />}
      meta={<Link to="/recipes" className="inline-flex min-h-11 items-center gap-1"><BackIcon className="size-5" />Recipes</Link>}>
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-card p-4 text-sm font-semibold">
        {paste ? (
          <label className="block">
            Recipe text
            <textarea className={field} required rows={8} value={text} onChange={(e) => setText(e.target.value)}
              placeholder={'Tomato soup\n\nIngredients\n4 tomatoes\n1 cup stock\n\nDirections\nSimmer, then blend.'} />
          </label>
        ) : (
          <label className="block">
            Recipe link
            <input className={field} type="url" required disabled={!!pending} value={url}
              onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/recipe" />
          </label>
        )}
        {error && (
          <div className="space-y-3">
            <p role="alert" className="text-tomato">{error}</p>
            {!paste && (
              <div className="flex gap-3">
                <Button type="button" variant="secondary" className="grow" onClick={startAsking}>
                  Ask Claude to read it
                </Button>
                <Button type="button" variant="secondary" className="grow" onClick={startPaste}>
                  Paste recipe text
                </Button>
              </div>
            )}
          </div>
        )}
        {pending ? (
          <>
            <p role="status">Reading the recipe…</p>
            <Button className="w-full" variant="secondary" onClick={() => { pending.abort(); setPending(undefined) }}>Cancel</Button>
          </>
        ) : (
          <>
            <Button className="w-full" type="submit">{paste ? 'Review recipe' : 'Import'}</Button>
            <Button className="w-full" variant="secondary" onClick={() => { setPaste(!paste); setError('') }}>
              {paste ? 'Use a link instead' : 'Paste text instead'}
            </Button>
          </>
        )}
      </form>
    </TabHeader>
  )
}
