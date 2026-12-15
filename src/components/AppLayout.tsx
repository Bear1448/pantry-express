import { Outlet } from 'react-router'
import { BottomNav } from './BottomNav'

export function AppLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <main className="flex-1 overflow-y-auto px-5 py-4 pb-[calc(76px+1rem)]">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
