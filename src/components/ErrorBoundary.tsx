import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Card } from './Card'
import { Button } from './Button'

interface Props {
  children: ReactNode
}
interface State {
  hasError: boolean
}

// The last resort: any render crash this doesn't catch is a blank white screen with no way
// back. One of these per app (main.tsx, outside the router), not per screen -- a screen's own
// load failure already shows its own card (SettingsPage.tsx's SettingsData); this only fires
// for a crash during render itself, like the list_items bug that slipped bad data past a load
// and crashed on .length with nothing on screen.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Uncaught error', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-4">
        <Card className="w-full max-w-sm p-6 text-center">
          <p className="mb-4 text-[17px] font-semibold">Something went wrong.</p>
          <Button className="w-full" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </Card>
      </div>
    )
  }
}
