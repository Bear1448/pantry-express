import { Outlet, useLocation } from 'react-router'
import { BottomNav } from './BottomNav'
import { HowItWorksSheet } from './HowItWorksSheet'

// the screen tint lives here, not on each screen: main is the element with a real
// flex-resolved height, so its background always reaches the bottom of the screen
const TINTS: Array<[string, string]> = [
  ['/week', 'bg-tint-week'],
  ['/list', 'bg-tint-list'],
  ['/recipes', 'bg-tint-recipes'],
  ['/pantry', 'bg-tint-pantry'],
  ['/ask', 'bg-tint-ask'],
]

export function AppLayout() {
  const { pathname } = useLocation()
  const tint = TINTS.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? 'bg-paper'

  return (
    <div className="flex min-h-dvh flex-col">
      <main className={`flex-1 overflow-y-auto pb-[calc(76px+1rem)] ${tint}`}>
        <Outlet />
      </main>
      <BottomNav />
      <HowItWorksSheet />
    </div>
  )
}
