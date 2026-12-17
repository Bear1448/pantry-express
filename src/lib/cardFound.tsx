import { createContext, useContext, useState, type ReactNode } from 'react'
import { FoundCardOverlay } from '../components/FoundCardOverlay'
import { peekCard, type CardTargetKind } from './data/hiddenCard'
import { useLongPress } from './longPress'
import { useMe } from './me'

interface CardFoundContextValue {
  peek: (kind: CardTargetKind, id: string) => void
}

const CardFoundContext = createContext<CardFoundContextValue | null>(null)

export function CardFoundProvider({ children }: { children: ReactNode }) {
  const me = useMe()
  const [found, setFound] = useState(false)

  function peek(kind: CardTargetKind, id: string) {
    peekCard(kind, id)
      .then((result) => {
        if (result === 'found') setFound(true)
      })
      .catch(() => {
        // a failed peek has to look exactly like "nothing here" -- no error, no hint
      })
  }

  return (
    <CardFoundContext.Provider value={{ peek }}>
      {children}
      {found && me.status === 'signed-in' && (
        <FoundCardOverlay name={me.me.displayName} onClose={() => setFound(false)} />
      )}
    </CardFoundContext.Provider>
  )
}

export function useCardFound() {
  const ctx = useContext(CardFoundContext)
  if (!ctx) {
    throw new Error('useCardFound must be used inside CardFoundProvider')
  }
  return ctx
}

// Long-press (2 seconds, no visible progress) on a pantry tile, recipe card or This Week meal
// row. A short tap still does whatever it always did -- see useLongPress for how that's kept
// from also firing.
export function useCardLongPress(kind: CardTargetKind, id: string) {
  const { peek } = useCardFound()
  return useLongPress(() => peek(kind, id))
}
