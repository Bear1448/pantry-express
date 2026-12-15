import { useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/me'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { ScreenHeader } from '../components/ScreenHeader'

export function Settings() {
  const me = useMe()
  const navigate = useNavigate()

  async function handleSignOut() {
    await supabase.auth.signOut()
    navigate('/signin')
  }

  return (
    <div>
      <ScreenHeader title="Settings" />
      {me.status === 'signed-in' && (
        <Card className="mb-4 flex items-center gap-3 border border-line px-4 py-4">
          <Avatar name={me.me.displayName} color={me.me.color} size="lg" />
          <div>
            <p className="text-[13px] font-medium text-ink-2">Signed in as</p>
            <p className="font-display text-xl font-extrabold text-ink">{me.me.displayName}</p>
          </div>
        </Card>
      )}
      <p className="mb-4 text-[15px] text-ink-2">
        Members, stores, staples and set meals are built in step 02.
      </p>
      <Button variant="secondary" onClick={() => void handleSignOut()}>
        Sign out
      </Button>
    </div>
  )
}
