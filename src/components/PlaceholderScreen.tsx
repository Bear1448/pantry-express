import { Card } from './Card'
import { HeaderAvatarButton } from './HeaderAvatarButton'
import { TabHeader } from './TabHeader'

interface PlaceholderScreenProps {
  tab: 'list' | 'recipes' | 'pantry' | 'ask'
  title: string
  note: string
  meta?: string
}

export function PlaceholderScreen({ tab, title, note, meta }: PlaceholderScreenProps) {
  return (
    <TabHeader tab={tab} meta={meta} title={title} right={<HeaderAvatarButton />}>
      <Card className="border border-dashed border-line px-5 py-8 text-center">
        <p className="text-[15px] text-ink-2">{note}</p>
      </Card>
    </TabHeader>
  )
}
