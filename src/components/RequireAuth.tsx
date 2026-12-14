import { Navigate, Outlet } from 'react-router'
import { useMe } from '../lib/me'

export function RequireAuth() {
  const me = useMe()

  if (me.status === 'loading') {
    return <div className="flex min-h-dvh items-center justify-center text-ink/60">Loading…</div>
  }
  if (me.status === 'signed-out') {
    return <Navigate to="/signin" replace />
  }
  return <Outlet />
}
