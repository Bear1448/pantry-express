import { Outlet, useNavigate } from 'react-router'
import { GearIcon } from './icons'
import { BottomNav } from './BottomNav'

export function AppLayout() {
  const navigate = useNavigate()

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="text-lg font-semibold">Pantry Express</span>
        <button
          type="button"
          aria-label="Settings"
          onClick={() => navigate('/settings')}
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-line/50"
        >
          <GearIcon className="h-6 w-6" />
        </button>
      </header>
      <main className="flex-1 overflow-y-auto px-4 py-4 pb-24">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
