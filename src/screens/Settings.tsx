import { useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { useMe } from '../lib/me'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { TabHeader } from '../components/TabHeader'

// step 07b fills this in; until then no member has a card, so the section stays hidden
const cards: Array<{ id: string }> = []

export function Settings() {
  const me = useMe()
  const navigate = useNavigate()

  async function handleSignOut() {
    await supabase.auth.signOut()
    navigate('/signin')
  }

  return (
    <TabHeader tab="settings" title="Settings">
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
        Members, stores, staples and set meals are coming soon.
      </p>
      {cards.length > 0 && (
        <Card className="mb-4 border border-line px-4 py-4">
          <h2 className="font-display text-lg font-extrabold text-ink">Cards</h2>
        </Card>
      )}
      <Button variant="secondary" onClick={() => void handleSignOut()}>
        Sign out
      </Button>
    </TabHeader>
  )
}
