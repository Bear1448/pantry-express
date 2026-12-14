import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { isValidPin, loginEmail, pinErrorMessage, pinToPassword } from '../lib/pin'
import { useMe } from '../lib/me'
import { BackArrowIcon, DeleteKeyIcon } from '../components/icons'

const loginEmailBase = import.meta.env.VITE_LOGIN_EMAIL
const pinSuffix = import.meta.env.VITE_PIN_SUFFIX
if (!loginEmailBase || !pinSuffix) {
  throw new Error(
    'Missing VITE_LOGIN_EMAIL or VITE_PIN_SUFFIX. Copy .env.example to .env.local and fill it in.',
  )
}

interface RosterMember {
  id: string
  display_name: string
  login_slug: string
  color: string
  sort_order: number
}

const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back']

export function SignIn() {
  const me = useMe()
  const navigate = useNavigate()

  const [roster, setRoster] = useState<RosterMember[] | null>(null)
  const [rosterError, setRosterError] = useState('')
  const [selected, setSelected] = useState<RosterMember | null>(null)
  const [pin, setPin] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (me.status === 'signed-in') {
      navigate('/week', { replace: true })
    }
  }, [me, navigate])

  useEffect(() => {
    let active = true
    supabase.rpc('sign_in_roster').then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError) {
        setRosterError("Couldn't load names. Check your signal and try again.")
        return
      }
      setRoster(data ?? [])
    })
    return () => {
      active = false
    }
  }, [])

  async function handleSubmit() {
    if (!selected || !isValidPin(pin)) return
    setSigningIn(true)
    setError('')
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: loginEmail(selected.login_slug, loginEmailBase),
        password: pinToPassword(pin, pinSuffix),
      })
      if (signInError) {
        setError(pinErrorMessage({ status: signInError.status }))
        setPin('')
      }
    } finally {
      setSigningIn(false)
    }
  }

  function pressKey(key: string) {
    setError('')
    if (key === 'back') {
      setPin((p) => p.slice(0, -1))
    } else if (key && pin.length < 6) {
      setPin((p) => p + key)
    }
  }

  if (!selected) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-6 py-10">
        <h1 className="mb-8 text-2xl font-semibold">Who's signing in?</h1>
        {rosterError && <p className="text-tomato">{rosterError}</p>}
        {!rosterError && roster === null && <p className="text-ink/60">Loading…</p>}
        {roster !== null && roster.length === 0 && (
          <p className="text-ink/60">No one's set up yet. Ask an admin to add members.</p>
        )}
        <div className="grid w-full max-w-sm grid-cols-2 gap-4">
          {roster?.map((member) => (
            <button
              key={member.id}
              type="button"
              onClick={() => setSelected(member)}
              style={{ backgroundColor: member.color }}
              className="flex min-h-24 items-center justify-center rounded-2xl px-3 text-lg font-semibold text-white shadow-sm"
            >
              {member.display_name}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 py-10">
      <button
        type="button"
        onClick={() => {
          setSelected(null)
          setPin('')
          setError('')
        }}
        className="mb-6 flex min-h-11 items-center gap-1 self-start font-medium text-basil"
      >
        <BackArrowIcon className="h-5 w-5" />
        Back
      </button>
      <h1 className="mb-1 text-2xl font-semibold">Hi, {selected.display_name}</h1>
      <p className="mb-4 text-ink/60">Enter your PIN</p>

      <div className="mb-2 flex min-h-10 items-center gap-3 text-3xl tracking-widest">
        {showPin ? pin || ' ' : '•'.repeat(pin.length) || ' '}
      </div>
      <label className="mb-4 flex min-h-11 items-center gap-2 text-sm text-ink/70">
        <input type="checkbox" checked={showPin} onChange={(e) => setShowPin(e.target.checked)} className="h-5 w-5" />
        Show
      </label>

      {error && <p className="mb-4 text-tomato">{error}</p>}

      <div className="grid w-full max-w-xs grid-cols-3 gap-3">
        {PAD_KEYS.map((key, i) =>
          key === '' ? (
            <div key={`gap-${i}`} />
          ) : (
            <button
              key={key}
              type="button"
              aria-label={key === 'back' ? 'Delete digit' : key}
              onClick={() => pressKey(key)}
              className="flex min-h-14 items-center justify-center rounded-xl border border-line text-xl font-medium"
            >
              {key === 'back' ? <DeleteKeyIcon className="h-6 w-6" /> : key}
            </button>
          ),
        )}
      </div>

      <button
        type="button"
        onClick={() => void handleSubmit()}
        disabled={!isValidPin(pin) || signingIn}
        className="mt-6 min-h-11 w-full max-w-xs rounded-xl bg-basil px-4 font-semibold text-white disabled:opacity-40"
      >
        {signingIn ? 'Signing in…' : 'Sign in'}
      </button>
    </div>
  )
}
