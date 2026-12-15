import { Card } from '../components/Card'
import { HeaderAvatarButton } from '../components/HeaderAvatarButton'
import { TabHeader } from '../components/TabHeader'
import { useMe } from '../lib/me'

export function ThisWeek() {
  const me = useMe()
  const greeting = me.status === 'signed-in' ? `Hey ${me.me.displayName}!` : undefined

  return (
    <TabHeader tab="week" meta={greeting} title="This Week" right={<HeaderAvatarButton />}>
      <Card className="border border-dashed border-line px-5 py-8 text-center">
        <p className="text-[15px] text-ink-2">Soon you'll see what's for dinner all week.</p>
      </Card>
    </TabHeader>
  )
}
