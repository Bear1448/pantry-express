import { useState } from 'react'
import { Button } from './Button'
import { CardTicket } from './CardTicket'
import { CrossedDishIcon } from './icons'

export function FoundCardOverlay({ name, onClose }: { name: string; onClose: () => void }) {
  const [claimed, setClaimed] = useState(false)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-5" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm motion-safe:animate-[card-found-in_0.35s_ease-out]">
        <CardTicket notchBg="bg-ink/90">
          <CrossedDishIcon className="mx-auto mb-3 size-14" />
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ink/70">One of a kind</p>
          {!claimed ? (
            <>
              <h2 className="mb-3 font-display text-[24px] font-extrabold leading-tight">Get out of dishes free</h2>
              <p className="mb-5 text-[15px]">
                Good for one night off dishes duty. There's only one in the whole house.
              </p>
              <Button className="w-full" onClick={() => setClaimed(true)}>
                Claim it
              </Button>
            </>
          ) : (
            <>
              <h2 className="mb-3 font-display text-[22px] font-extrabold leading-tight">It's yours, {name}.</h2>
              <p className="mb-5 text-[15px]">
                It's saved in Settings. Show it to a parent on your dishes night. And don't tell anyone where you
                found it.
              </p>
              <Button variant="secondary" className="w-full" onClick={onClose}>
                Got it
              </Button>
            </>
          )}
        </CardTicket>
      </div>
    </div>
  )
}
