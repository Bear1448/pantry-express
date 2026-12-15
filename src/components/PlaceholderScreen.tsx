import { Card } from './Card'
import { HeaderAvatarButton } from './HeaderAvatarButton'
import { ScreenHeader } from './ScreenHeader'

interface PlaceholderScreenProps {
  title: string
  note: string
  meta?: string
}

export function PlaceholderScreen({ title, note, meta }: PlaceholderScreenProps) {
  return (
    <div>
      <ScreenHeader meta={meta} title={title} right={<HeaderAvatarButton />} />
      <Card className="border border-dashed border-line px-5 py-8 text-center">
        <p className="text-[15px] text-ink-2">{note}</p>
      </Card>
    </div>
  )
}
