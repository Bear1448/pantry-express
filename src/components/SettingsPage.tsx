import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { TabHeader } from './TabHeader'
import { BackIcon } from './icons'
import { Card } from './Card'
import { Button } from './Button'

export function SettingsPage({
  title,
  back = 'Settings',
  right,
  children,
}: {
  title: string
  back?: 'Settings' | 'Stores'
  right?: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [title])
  return (
    <TabHeader
      tab="settings"
      title={title}
      right={right}
      meta={
        <Link
          to={back === 'Settings' ? '/settings' : '/settings/stores'}
          className="inline-flex min-h-11 items-center gap-1 text-saffron"
        >
          <BackIcon className="size-5" />
          {back}
        </Link>
      }
    >
      {children}
    </TabHeader>
  )
}

export function SettingsData<T>({
  load,
  children,
}: {
  load: () => Promise<T>
  children: (data: T) => ReactNode
}) {
  const [data, setData] = useState<T>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    load().then(
      (value) => {
        if (active) setData(value)
      },
      () => {
        if (active) setFailed(true)
      },
    )
    return () => {
      active = false
    }
  }, [load, attempt])
  if (data) return children(data)
  return (
    <Card className="p-4" role="status">
      {failed ? (
        <>
          <p className="mb-3">We couldn’t load this page. Check your connection.</p>
          <Button
            onClick={() => {
              setFailed(false)
              retry(attempt + 1)
            }}
          >
            Try again
          </Button>
        </>
      ) : (
        'Loading…'
      )}
    </Card>
  )
}
