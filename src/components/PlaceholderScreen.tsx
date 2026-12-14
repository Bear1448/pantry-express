interface PlaceholderScreenProps {
  title: string
  note: string
}

export function PlaceholderScreen({ title, note }: PlaceholderScreenProps) {
  return (
    <div>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-ink/70">{note}</p>
    </div>
  )
}
