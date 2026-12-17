import { useEffect, useState } from 'react'
import { Button } from './Button'
import { Card } from './Card'
import { CalendarIcon, ChatBubbleIcon, CheckIcon, ChecklistIcon, JarIcon } from './icons'
import { hasSeenHowItWorks, markHowItWorksSeen } from '../lib/howItWorks'
import { useMe } from '../lib/me'

const STEPS = [
  { Icon: CalendarIcon, title: 'Plan', body: "Pick the week's dinners on This Week. Set meals like Taco Tuesday fill themselves in." },
  { Icon: ChecklistIcon, title: 'List', body: 'The list builds itself from the plan, plus staples and extras anyone adds.' },
  { Icon: CheckIcon, title: 'Shop', body: 'Open Shop mode from the List to check things off together -- it still works with no signal.' },
  { Icon: JarIcon, title: 'Pantry', body: 'Tap a tile to cycle Have, Low and Out. Low and Out go on next week\'s list.' },
  { Icon: ChatBubbleIcon, title: 'Ask', body: "Pick a job, copy a prompt into the Claude app, paste the answer back." },
]

// Shown once per person per device -- a sign of the sheet's own doing, tracked in
// localStorage (src/lib/howItWorks.ts), not anything the server needs to know.
export function HowItWorksSheet() {
  const me = useMe()
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (me.status === 'signed-in' && !hasSeenHowItWorks(me.me.memberId)) {
      setShow(true)
    }
  }, [me])

  if (!show || me.status !== 'signed-in') return null

  function dismiss() {
    if (me.status === 'signed-in') markHowItWorksSeen(me.me.memberId)
    setShow(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true">
      <Card feature className="max-h-[85dvh] w-full max-w-sm overflow-y-auto px-5 pb-6 pt-6">
        <h2 className="mb-1 font-display text-2xl font-extrabold text-ink">Welcome, {me.me.displayName}</h2>
        <p className="mb-4 text-[15px] text-ink-2">Here's what each tab is for.</p>
        <ul className="mb-5 space-y-3">
          {STEPS.map(({ Icon, title, body }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-paper">
                <Icon className="size-5 text-ink" />
              </span>
              <div>
                <p className="font-display text-base font-extrabold text-ink">{title}</p>
                <p className="text-[14px] text-ink-2">{body}</p>
              </div>
            </li>
          ))}
        </ul>
        <Button className="w-full" onClick={dismiss}>
          Got it
        </Button>
      </Card>
    </div>
  )
}
