import { useState } from 'react'
import { Navigate } from 'react-router'
import { SettingsPage, SettingsData } from '../components/SettingsPage'
import { Card } from '../components/Card'
import { Avatar } from '../components/Avatar'
import { useMe } from '../lib/me'
import { loadMembers, setTriesCooking, type MemberSummary } from '../lib/data/members'

export function Members() {
  const me = useMe()
  if (me.status !== 'signed-in') return null
  if (me.me.role !== 'admin') return <Navigate to="/settings" replace />
  return (
    <SettingsPage title="Members">
      <SettingsData load={loadMembers}>{(members) => <MemberList members={members} />}</SettingsData>
    </SettingsPage>
  )
}

function MemberList({ members }: { members: MemberSummary[] }) {
  const [rows, setRows] = useState(members)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function toggle(member: MemberSummary) {
    setBusyId(member.id)
    setError('')
    try {
      const updated = await setTriesCooking(member.id, !member.tries_cooking)
      setRows((rs) => rs.map((r) => (r.id === updated.id ? updated : r)))
    } catch {
      setError("We couldn't save that. Check your connection and try again.")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <Card className="mb-3 border border-line p-4">
        <p className="text-[15px] text-ink-2">
          Switch on try-it nights for anyone ready to cook a beginner recipe with a main cook backing them up.
        </p>
      </Card>
      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-tomato-tint p-3 text-tomato">
          {error}
        </p>
      )}
      <Card className="divide-y divide-line border border-line">
        {rows.map((m) => (
          <div key={m.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
            <Avatar name={m.display_name} color={m.color} />
            <div className="min-w-0 grow">
              <p className="font-display text-[17px] font-extrabold leading-tight">{m.display_name}</p>
              <p className="text-[13px] capitalize text-ink-2">{m.role}</p>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <span>Try-it nights</span>
              <input
                type="checkbox"
                checked={m.tries_cooking}
                disabled={busyId === m.id}
                onChange={() => void toggle(m)}
                className="size-5 accent-basil"
              />
            </label>
          </div>
        ))}
      </Card>
    </>
  )
}
