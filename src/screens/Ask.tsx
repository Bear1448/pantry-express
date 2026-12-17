import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { SettingsData } from '../components/SettingsPage'
import { useMe, type Me } from '../lib/me'
import { loadAskContext, type AskContext } from '../lib/data/askContext'
import { saveAiDraft, setAiDraftStatus, type AiDraftRow } from '../lib/data/aiDrafts'
import { acceptPlanDraft, acceptRecipeDraft } from '../lib/data/acceptDraft'
import { copyPaste } from '../lib/ai/copyPaste'
import type { AiContext, AiDraft, AiJobId } from '../lib/ai/provider'

const CLAUDE_URL = 'https://claude.ai/new'

interface JobDef {
  id: AiJobId
  label: string
  field?: { key: 'request' | 'use_up' | 'pasted_text'; label: string; placeholder: string; multiline?: boolean }
  cookOnly?: boolean
}

const JOBS: JobDef[] = [
  { id: 'plan-week', label: 'Plan my week', cookOnly: true },
  {
    id: 'new-recipe',
    label: 'New recipe idea',
    field: { key: 'request', label: 'What kind of dinner?', placeholder: 'Something with salmon' },
  },
  {
    id: 'use-it-up',
    label: 'Use up something',
    field: { key: 'use_up', label: "What's about to go bad?", placeholder: 'The spinach' },
  },
  { id: 'try-it-recipe', label: 'Easy try-it recipe' },
  {
    id: 'clean-recipe-text',
    label: 'Clean up pasted recipe text',
    field: {
      key: 'pasted_text',
      label: 'Paste the recipe text',
      placeholder: 'Tomato soup\n\n4 tomatoes\n1 cup stock\n\nSimmer, then blend.',
      multiline: true,
    },
  },
]

const field = 'mt-1 block w-full min-w-0 rounded-xl border border-line bg-card p-3 text-base font-normal placeholder:text-ink-2'

export function Ask() {
  const me = useMe()
  const householdId = me.status === 'signed-in' ? me.me.householdId : null
  const load = useCallback(() => loadAskContext(householdId ?? ''), [householdId])
  if (me.status !== 'signed-in') return null
  return (
    <TabHeader tab="ask" title="Ask" meta="Dinner ideas and a free AI helper" right={<HeaderAvatarButton />}>
      <SettingsData key={householdId ?? ''} load={load}>
        {(context) => <AskBody me={me.me} context={context} />}
      </SettingsData>
    </TabHeader>
  )
}

function AskBody({ me, context }: { me: Me; context: AskContext }) {
  const [job, setJob] = useState<JobDef | null>(null)
  const [fieldValue, setFieldValue] = useState('')
  const [copied, setCopied] = useState(false)
  const [pasted, setPasted] = useState('')
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')
  const [draft, setDraft] = useState<{ ai: AiDraft; row: AiDraftRow } | null>(null)
  const [accepting, setAccepting] = useState(false)
  const [acceptError, setAcceptError] = useState('')
  const [accepted, setAccepted] = useState<'recipe' | 'plan' | null>(null)

  function reset() {
    setJob(null)
    setFieldValue('')
    setCopied(false)
    setPasted('')
    setCheckError('')
    setDraft(null)
    setAcceptError('')
  }

  if (accepted) {
    return (
      <Card className="border border-dashed border-line px-5 py-8 text-center">
        <p className="mb-3 text-[15px]">
          {accepted === 'recipe' ? 'Added to Recipes as a draft.' : 'Added to the plan.'}
        </p>
        <div className="flex justify-center gap-3">
          <Link
            to={accepted === 'recipe' ? '/recipes' : '/week'}
            className="flex min-h-[46px] items-center rounded-full bg-saffron px-5 text-[15px] font-semibold text-ink"
          >
            {accepted === 'recipe' ? 'Open Recipes' : 'Open This Week'}
          </Link>
          <Button
            variant="secondary"
            onClick={() => {
              setAccepted(null)
              reset()
            }}
          >
            Ask something else
          </Button>
        </div>
      </Card>
    )
  }

  if (!job) {
    const jobs = JOBS.filter((j) => !j.cookOnly || me.role !== 'helper')
    return (
      <Card className="border border-line p-4">
        <h2 className="mb-3 font-display text-[19px] font-extrabold">What do you need?</h2>
        <ul className="space-y-2">
          {jobs.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                onClick={() => setJob(j)}
                className="flex min-h-[52px] w-full items-center rounded-xl border border-line bg-card px-4 text-left text-[15px] font-semibold"
              >
                {j.label}
              </button>
            </li>
          ))}
        </ul>
      </Card>
    )
  }

  const aiContext: AiContext = {
    ...context,
    request: job.field?.key === 'request' ? fieldValue : '',
    use_up: job.field?.key === 'use_up' ? fieldValue : '',
    pasted_text: job.field?.key === 'pasted_text' ? fieldValue : '',
  }
  const needsField = Boolean(job.field)
  const fieldReady = !needsField || fieldValue.trim().length > 0
  const prompt = fieldReady ? copyPaste.buildPrompt(job.id, aiContext) : ''

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(prompt)
    } catch {
      // clipboard access can fail or be unavailable; the prompt is still shown to copy by hand
    }
    setCopied(true)
  }

  function handleOpenClaude() {
    window.open(CLAUDE_URL, '_blank', 'noopener,noreferrer')
  }

  async function handleCheck() {
    if (!job) return
    setChecking(true)
    setCheckError('')
    let ai: AiDraft
    try {
      ai = copyPaste.parseAnswer(job.id, pasted)
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'That answer was not something we could use.')
      setChecking(false)
      return
    }
    try {
      const row = await saveAiDraft(ai, pasted)
      setDraft({ ai, row })
    } catch {
      setCheckError("We couldn't save that. Check your connection and try again.")
    } finally {
      setChecking(false)
    }
  }

  async function handleAccept() {
    if (!draft) return
    setAccepting(true)
    setAcceptError('')
    try {
      if (draft.ai.kind === 'recipe') await acceptRecipeDraft(draft.ai.value)
      else await acceptPlanDraft(draft.ai.value)
      await setAiDraftStatus(draft.row.id, 'accepted')
      setAccepted(draft.ai.kind)
    } catch {
      setAcceptError("We couldn't save that. Check your connection and try again.")
    } finally {
      setAccepting(false)
    }
  }

  async function handleDismiss() {
    if (!draft) return
    await setAiDraftStatus(draft.row.id, 'dismissed').catch(() => undefined)
    reset()
  }

  if (draft) {
    return (
      <Card className="border border-line p-4">
        <h2 className="mb-3 font-display text-[19px] font-extrabold">Check this over</h2>
        <DraftSummary draft={draft.ai} />
        {acceptError && (
          <p role="alert" className="mt-3 text-tomato">
            {acceptError}
          </p>
        )}
        <div className="mt-4 flex gap-3">
          <Button variant="secondary" disabled={accepting} onClick={() => void handleDismiss()}>
            Not this
          </Button>
          <Button className="grow" disabled={accepting} onClick={() => void handleAccept()}>
            {accepting ? 'Saving…' : 'Accept'}
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <Card className="border border-line p-4">
      <button type="button" onClick={reset} className="mb-3 inline-flex min-h-11 items-center text-[13px] font-semibold text-ink-2 underline">
        Pick a different job
      </button>
      <h2 className="mb-3 font-display text-[19px] font-extrabold">{job.label}</h2>

      {job.field && (
        <label className="mb-4 block text-sm font-semibold">
          {job.field.label}
          {job.field.multiline ? (
            <textarea
              className={field}
              rows={6}
              value={fieldValue}
              onChange={(e) => setFieldValue(e.target.value)}
              placeholder={job.field.placeholder}
            />
          ) : (
            <input
              className={field}
              value={fieldValue}
              onChange={(e) => setFieldValue(e.target.value)}
              placeholder={job.field.placeholder}
            />
          )}
        </label>
      )}

      {fieldReady && (
        <>
          <label className="mb-3 block text-sm font-semibold">
            Prompt to paste into Claude
            <textarea className={`${field} font-normal`} rows={6} readOnly value={prompt} />
          </label>
          <div className="mb-4 flex gap-3">
            <Button variant="secondary" className="grow" onClick={() => void handleCopy()}>
              {copied ? 'Copied!' : 'Copy prompt'}
            </Button>
            <Button variant="pill" className="grow" onClick={handleOpenClaude}>
              Open Claude
            </Button>
          </div>

          <label className="mb-3 block text-sm font-semibold">
            Paste Claude's answer here
            <textarea
              className={field}
              rows={8}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder="Paste the whole answer, including the { } part"
            />
          </label>
          {checkError && (
            <p role="alert" className="mb-3 text-tomato">
              {checkError}
            </p>
          )}
          <Button className="w-full" disabled={checking || !pasted.trim()} onClick={() => void handleCheck()}>
            {checking ? 'Checking…' : 'Check answer'}
          </Button>
        </>
      )}
    </Card>
  )
}

function DraftSummary({ draft }: { draft: AiDraft }) {
  if (draft.kind === 'recipe') {
    const r = draft.value
    return (
      <div className="text-[15px]">
        <p className="font-display text-[19px] font-extrabold leading-tight [overflow-wrap:anywhere]">{r.title}</p>
        <p className="mt-1 text-ink-2">
          Serves {r.servings} · {r.difficulty}
          {r.total_minutes ? ` · ${r.total_minutes} min` : ''}
        </p>
        <p className="mt-2 text-ink-2">
          {r.ingredients.length} ingredient{r.ingredients.length === 1 ? '' : 's'}, {r.steps.length} step
          {r.steps.length === 1 ? '' : 's'}
        </p>
      </div>
    )
  }
  return (
    <ul className="space-y-2 text-[15px]">
      {draft.value.nights.map((night) => (
        <li key={night.date} className="rounded-xl bg-paper p-3">
          <p className="font-semibold">{night.date}</p>
          <p className="text-ink-2">{night.recipe.title || night.idea}</p>
        </li>
      ))}
    </ul>
  )
}
