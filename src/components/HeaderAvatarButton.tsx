import { useNavigate } from 'react-router'
import { useMe } from '../lib/me'
import { Avatar } from './Avatar'

export function HeaderAvatarButton() {
  const me = useMe()
  const navigate = useNavigate()

  if (me.status !== 'signed-in') return null

  return (
    <button
      type="button"
      aria-label={`Settings, signed in as ${me.me.displayName}`}
      onClick={() => navigate('/settings')}
      className="flex h-11 w-11 items-center justify-center rounded-full"
    >
      <Avatar name={me.me.displayName} color={me.me.color} size="md" />
    </button>
  )
}
