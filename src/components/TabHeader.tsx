import type { ReactNode } from 'react'
import { Doodles } from './Doodles'

export type Tab = 'week' | 'list' | 'recipes' | 'pantry' | 'ask' | 'settings'

interface TabHeaderProps {
  tab: Tab
  meta?: ReactNode
  title: string
  right?: ReactNode
  // rendered below the band, pulled up to overlap its bottom edge; always above the
  // band (relative z-10) so the band never paints over it
  children?: ReactNode
}

// ink is the text color on every band but settings: ink-2 fails 4.5:1 on all
// five tab colors, so the small meta line has to use full ink, not the quieter tone.
const BAND: Record<Tab, { bg: string; text: string }> = {
  week: { bg: 'bg-saffron', text: 'text-ink' },
  list: { bg: 'bg-lime', text: 'text-ink' },
  recipes: { bg: 'bg-coral', text: 'text-ink' },
  pantry: { bg: 'bg-sky', text: 'text-ink' },
  ask: { bg: 'bg-lilac', text: 'text-ink' },
  settings: { bg: 'bg-ink', text: 'text-white' },
}

export function TabHeader({ tab, meta, title, right, children }: TabHeaderProps) {
  const { bg, text } = BAND[tab]
  return (
    <div>
      <div
        className={`relative flex min-h-[190px] flex-col justify-end overflow-hidden rounded-b-[28px] px-5 pb-10 pt-8 ${bg}`}
      >
        <Doodles tab={tab} className="pointer-events-none absolute -right-2 top-2 h-28 w-40" />
        <div className="relative flex items-end justify-between gap-3">
          <div className="min-w-0">
            {meta && <p className={`mb-1 text-[13px] font-semibold ${text}`}>{meta}</p>}
            <h1 className={`font-display text-[38px] font-extrabold leading-[1.05] tracking-[-0.5px] ${text}`}>
              {title}
            </h1>
          </div>
          {right && <div className="shrink-0">{right}</div>}
        </div>
      </div>
      {children && <div className="relative z-10 -mt-6 px-5 pb-8">{children}</div>}
    </div>
  )
}
