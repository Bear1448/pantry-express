import { PlaceholderScreen } from '../components/PlaceholderScreen'

function startOfWeek(date: Date): Date {
  const start = new Date(date)
  start.setDate(start.getDate() - start.getDay())
  return start
}

export function ThisWeek() {
  const meta = `Week of ${startOfWeek(new Date()).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
  })}`

  return (
    <PlaceholderScreen
      meta={meta}
      title="This Week"
      note="The weekly dinner plan is built in step 05."
    />
  )
}
