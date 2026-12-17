import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { CardTicket } from '../components/CardTicket'
import { BackIcon, CrossedDishIcon } from '../components/icons'
import { TabHeader } from '../components/TabHeader'
import { supabase } from '../lib/supabase'
import { isValidPin, pinErrorMessage, pinRuleError, pinToPassword } from '../lib/pin'
import { useMe, type Me } from '../lib/me'
import {
  loadHouseholdCards,
  loadMyCard,
  markCardUsed,
  type HouseholdCard,
  type MyCard,
} from '../lib/data/hiddenCard'
import { loadMembers, type MemberSummary } from '../lib/data/members'
import { loadPreferences, saveMyPreferences } from '../lib/data/preferences'

const field = 'mt-1 block w-full min-w-0 rounded-xl border border-line bg-paper p-2 text-sm font-normal placeholder:text-ink-2'
const pinSuffix = import.meta.env.VITE_PIN_SUFFIX
if (!pinSuffix) {
  throw new Error('Missing VITE_PIN_SUFFIX. Copy .env.example to .env.local and fill it in.')
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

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
      {me.status === 'signed-in' && <PreferencesSection me={me.me} />}
      {me.status === 'signed-in' && <ChangePinSection me={me.me} />}
      {me.status === 'signed-in' && <CardsSection me={me.me} />}
      <Button variant="secondary" onClick={() => void handleSignOut()}>
        Sign out
      </Button>
    </TabHeader>
  )
}

// Everyone's likes and dislikes feed the Ask screen's copy-paste prompts, so each person
// keeps their own here rather than one admin typing for the whole house.
function PreferencesSection({ me }: { me: Me }) {
  const [draft, setDraft] = useState<{ likes: string; dislikes: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let active = true
    loadPreferences()
      .then((rows) => {
        if (!active) return
        const mine = rows.find((r) => r.member_id === me.memberId)
        setDraft({ likes: mine?.likes ?? '', dislikes: mine?.dislikes ?? '' })
      })
      .catch(() => {
        if (active) setDraft({ likes: '', dislikes: '' })
      })
    return () => {
      active = false
    }
  }, [me.memberId])

  if (!draft) return null

  async function save() {
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      await saveMyPreferences(me.householdId, me.memberId, draft!)
      setSaved(true)
    } catch {
      setError("We couldn't save that. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mb-4 border border-line px-4 py-4">
      <h2 className="mb-1 font-display text-lg font-extrabold text-ink">Likes & dislikes</h2>
      <p className="mb-3 text-[13px] text-ink-2">Feeds the Ask screen's copy-paste prompts.</p>
      <label className="mb-3 block text-sm font-semibold">
        What you like
        <textarea
          className={field}
          rows={2}
          value={draft.likes}
          onChange={(e) => {
            setSaved(false)
            setDraft({ ...draft, likes: e.target.value })
          }}
        />
      </label>
      <label className="mb-3 block text-sm font-semibold">
        What you don't like
        <textarea
          className={field}
          rows={2}
          value={draft.dislikes}
          onChange={(e) => {
            setSaved(false)
            setDraft({ ...draft, dislikes: e.target.value })
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mb-2 text-tomato">
          {error}
        </p>
      )}
      <Button disabled={busy} onClick={() => void save()}>
        {busy ? 'Saving…' : saved ? 'Saved' : 'Save'}
      </Button>
    </Card>
  )
}

// Confirms the current PIN by signing in with it again (the session alone doesn't prove the
// person at the keypad knows it) before swapping in the new one.
function ChangePinSection({ me }: { me: Me }) {
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  function digitsOnly(value: string) {
    return value.replace(/\D/g, '').slice(0, 6)
  }

  async function handleSave() {
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      if (newPin !== confirmPin) {
        setError("New PINs don't match.")
        return
      }
      const ruleError = pinRuleError(newPin, me.role)
      if (ruleError) {
        setError(ruleError)
        return
      }
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const email = session?.user.email
      if (!email) {
        setError("Couldn't connect. Check your signal and try again.")
        return
      }
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email,
        password: pinToPassword(currentPin, pinSuffix),
      })
      if (verifyError) {
        setError(pinErrorMessage({ status: verifyError.status }))
        return
      }
      const { error: updateError } = await supabase.auth.updateUser({
        password: pinToPassword(newPin, pinSuffix),
      })
      if (updateError) {
        setError("We couldn't save that. Check your connection and try again.")
        return
      }
      setCurrentPin('')
      setNewPin('')
      setConfirmPin('')
      setSaved(true)
    } finally {
      setBusy(false)
    }
  }

  const canSave = isValidPin(currentPin) && isValidPin(newPin) && isValidPin(confirmPin) && !busy

  return (
    <Card className="mb-4 border border-line px-4 py-4">
      <h2 className="mb-1 font-display text-lg font-extrabold text-ink">Change my PIN</h2>
      <p className="mb-3 text-[13px] text-ink-2">
        {me.role === 'admin' ? 'Admins use a 6-digit PIN.' : '4 to 6 digits.'}
      </p>
      <label className="mb-3 block text-sm font-semibold">
        Current PIN
        <input
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="current-password"
          maxLength={6}
          className={field}
          value={currentPin}
          onChange={(e) => {
            setSaved(false)
            setCurrentPin(digitsOnly(e.target.value))
          }}
        />
      </label>
      <label className="mb-3 block text-sm font-semibold">
        New PIN
        <input
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="new-password"
          maxLength={6}
          className={field}
          value={newPin}
          onChange={(e) => {
            setSaved(false)
            setNewPin(digitsOnly(e.target.value))
          }}
        />
      </label>
      <label className="mb-3 block text-sm font-semibold">
        New PIN again
        <input
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="new-password"
          maxLength={6}
          className={field}
          value={confirmPin}
          onChange={(e) => {
            setSaved(false)
            setConfirmPin(digitsOnly(e.target.value))
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mb-2 text-tomato">
          {error}
        </p>
      )}
      <Button disabled={!canSave} onClick={() => void handleSave()}>
        {busy ? 'Saving…' : saved ? 'Changed' : 'Change PIN'}
      </Button>
    </Card>
  )
}

function CardsSection({ me }: { me: Me }) {
  const [state, setState] = useState<{ mine: MyCard | null; household: HouseholdCard[]; members: MemberSummary[] } | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      loadMyCard(),
      me.role === 'admin' ? loadHouseholdCards() : Promise.resolve([]),
      me.role === 'admin' ? loadMembers() : Promise.resolve([]),
    ])
      .then(([mine, household, members]) => {
        if (active) setState({ mine, household, members })
      })
      // a failed load here just means the section stays hidden for now -- this is a surprise,
      // not core functionality, so it gets no retry button and no error banner
      .catch(() => {
        if (active) setState({ mine: null, household: [], members: [] })
      })
    return () => {
      active = false
    }
  }, [me.role])

  if (!state || (!state.mine && state.household.length === 0)) return null

  return (
    <Card className="mb-4 border border-line px-4 py-4">
      <h2 className="mb-3 font-display text-lg font-extrabold text-ink">Cards</h2>
      {state.mine && (
        <div className="mb-4">
          <CardTicket>
            <CrossedDishIcon className="mx-auto mb-2 size-10" />
            <h3 className="mb-1 font-display text-lg font-extrabold">Get out of dishes free</h3>
            <p className="text-[13px] text-ink/70">
              Found by {me.displayName} · {formatDate(state.mine.found_at)}
            </p>
            {state.mine.used_at && (
              <span className="mt-3 inline-block rounded-lg border-2 border-tomato px-3 py-1 text-[11px] font-bold tracking-wide text-tomato">
                USED · {formatDate(state.mine.used_at)}
              </span>
            )}
          </CardTicket>
        </div>
      )}
      {me.role === 'admin' && state.household.length > 0 && (
        <AdminCards
          cards={state.household}
          members={state.members}
          onUsed={(updated) =>
            setState((s) => {
              if (!s) return s
              const household = s.household.map((c) => (c.found_by === updated.found_by ? updated : c))
              // the admin marking it used can also be the one holding it -- keep that ticket in sync too
              const mine =
                s.mine && updated.found_by === me.memberId ? { found_at: updated.found_at, used_at: updated.used_at } : s.mine
              return { ...s, household, mine }
            })
          }
        />
      )}
    </Card>
  )
}

function AdminCards({
  cards,
  members,
  onUsed,
}: {
  cards: HouseholdCard[]
  members: MemberSummary[]
  onUsed: (updated: HouseholdCard) => void
}) {
  return (
    <div className="border-t border-line pt-3">
      <h3 className="mb-2 font-display text-base font-extrabold">Cards in the house</h3>
      <ul className="space-y-2">
        {cards.map((card) => (
          <AdminCardRow key={card.found_by} card={card} members={members} onUsed={onUsed} />
        ))}
      </ul>
    </div>
  )
}

function AdminCardRow({
  card,
  members,
  onUsed,
}: {
  card: HouseholdCard
  members: MemberSummary[]
  onUsed: (updated: HouseholdCard) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const holder = members.find((m) => m.id === card.found_by)

  async function handleMarkUsed() {
    setBusy(true)
    setError('')
    try {
      const updated = await markCardUsed()
      if (updated) onUsed(updated)
    } catch {
      setError("We couldn't save that. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="flex items-center justify-between gap-3 rounded-2xl bg-paper p-3">
      <div className="flex items-center gap-2">
        {holder && <Avatar name={holder.display_name} color={holder.color} size="sm" />}
        <div>
          <p className="text-[15px] font-semibold">{holder?.display_name ?? 'Someone'}</p>
          <p className="text-[13px] text-ink-2">Found {formatDate(card.found_at)}</p>
          {error && (
            <p role="alert" className="text-[13px] text-tomato">
              {error}
            </p>
          )}
        </div>
      </div>
      {card.used_at ? (
        <span className="rounded-lg border-2 border-tomato px-2 py-1 text-[11px] font-bold tracking-wide text-tomato">
          USED · {formatDate(card.used_at)}
        </span>
      ) : (
        <Button variant="secondary" disabled={busy} onClick={() => void handleMarkUsed()}>
          {busy ? 'Saving…' : 'Mark used'}
        </Button>
      )}
    </li>
  )
}
