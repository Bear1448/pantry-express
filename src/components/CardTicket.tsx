import type { ReactNode } from 'react'

// A saffron ticket with side notches and a dashed inner border, for the hidden card. The
// notches are cut into whatever sits behind the ticket, so notchBg needs to match that --
// the paper-colored card it's shown on in Settings, or the dimmed backdrop on the "found" overlay.
export function CardTicket({
  notchBg = 'bg-card',
  className,
  children,
}: {
  notchBg?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className="relative">
      <span aria-hidden="true" className={`absolute left-[-10px] top-1/2 size-5 -translate-y-1/2 rounded-full ${notchBg}`} />
      <span aria-hidden="true" className={`absolute right-[-10px] top-1/2 size-5 -translate-y-1/2 rounded-full ${notchBg}`} />
      <div
        className={`relative rounded-[24px] border-2 border-dashed border-ink/25 bg-saffron p-6 text-center text-ink ${className ?? ''}`}
      >
        {children}
      </div>
    </div>
  )
}
