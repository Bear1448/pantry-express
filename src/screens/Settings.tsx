import { Link, useNavigate } from 'react-router'
import { BackIcon } from '../components/icons'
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
      <Card className="mb-4 divide-y divide-line border border-line">
        {['Stores', 'Items', 'Set meals'].map((title) => (
          <Link key={title} to={title.toLowerCase().replace(' ', '-')} className="flex items-center justify-between p-4">
            <div>
              <h2 className="font-display text-xl font-extrabold">{title}</h2>
              <p className="text-sm text-ink-2">
                {title === 'Stores'
                  ? 'Our usual route through each store'
                  : title === 'Items'
                    ? 'Groceries and weekly staples'
                    : 'Rotations like Taco Tuesday that fill themselves in'}
              </p>
            </div>
            <BackIcon className="size-5 rotate-180" />
          </Link>
        ))}
        {me.status === 'signed-in' && me.me.role === 'admin' && (
          <Link to="members" className="flex items-center justify-between p-4">
            <div>
              <h2 className="font-display text-xl font-extrabold">Members</h2>
              <p className="text-sm text-ink-2">Who gets try-it nights</p>
            </div>
            <BackIcon className="size-5 rotate-180" />
          </Link>
        )}
      </Card>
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
