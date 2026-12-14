import { useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/me'

export function Settings() {
  const me = useMe()
  const navigate = useNavigate()

  async function handleSignOut() {
    await supabase.auth.signOut()
    navigate('/signin')
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold">Settings</h1>
      {me.status === 'signed-in' && (
        <p className="mt-2 text-ink/70">
          Signed in as <span className="font-medium text-ink">{me.me.displayName}</span>
        </p>
      )}
      <p className="mt-4 text-ink/70">
        Members, stores, staples and set meals are built in step 02.
      </p>
      <button
        type="button"
        onClick={() => void handleSignOut()}
        className="mt-6 min-h-11 rounded-lg border border-tomato px-4 font-medium text-tomato"
      >
        Sign out
      </button>
    </div>
  )
}
