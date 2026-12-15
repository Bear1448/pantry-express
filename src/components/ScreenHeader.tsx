import type { ReactNode } from 'react'

interface ScreenHeaderProps {
  meta?: string
  title: string
  right?: ReactNode
}

export function ScreenHeader({ meta, title, right }: ScreenHeaderProps) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        {meta && <p className="text-[13px] font-medium text-ink-2">{meta}</p>}
        <h1 className="font-display text-[32px] font-extrabold tracking-[-0.5px] text-ink">{title}</h1>
      </div>
      {right && <div className="pt-1">{right}</div>}
    </div>
  )
}
