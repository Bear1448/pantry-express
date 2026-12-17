import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { isValidPin, loginEmail, pinErrorMessage, pinToPassword } from '../lib/pin'
import { memberColorForWhiteText } from '../lib/memberColor'
import { useMe } from '../lib/me'
import { Avatar } from '../components/Avatar'
import { PopProduce } from '../components/PopProduce'
import { Button } from '../components/Button'
import { BackIcon, DeleteKeyIcon } from '../components/icons'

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
const PIN_DOTS = 6

function Wordmark() {
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[13px] font-bold tracking-[1.5px] text-basil-pale">OUR KITCHEN</p>
          <p className="font-display text-[40px] font-extrabold leading-[0.95] text-white">
            Pantry
            <br />
            Express
          </p>
        </div>
        <PopProduce className="h-20 w-24 shrink-0" />
      </div>
      <p className="mt-3 text-[15px] font-medium text-basil-pale">What's for dinner? We've got it.</p>
    </div>
  )
}

export function SignIn() {
  const me = useMe()
  const navigate = useNavigate()

  const [roster, setRoster] = useState<RosterMember[] | null>(null)
  const [rosterError, setRosterError] = useState('')
  const [selected, setSelected] = useState<RosterMember | null>(null)
  const [pin, setPin] = useState('')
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
      <div className="min-h-dvh bg-paper">
        <header className="rounded-b-[32px] bg-basil px-5 pt-12 pb-10">
          <Wordmark />
        </header>
        <main className="relative -mt-8 min-h-[50dvh] rounded-t-[32px] bg-paper px-5 pb-10 pt-8">
          <h1 className="mb-5 text-center font-display text-2xl font-extrabold text-ink">Who's here?</h1>
          {rosterError && <p className="text-center text-tomato">{rosterError}</p>}
          {!rosterError && roster === null && <p className="text-center text-ink-2">Loading…</p>}
          {roster !== null && roster.length === 0 && (
            <p className="text-center text-ink-2">No one's set up yet. Ask an admin to add members.</p>
          )}
          <div className="mx-auto grid max-w-sm grid-cols-2 gap-3">
            {roster?.map((member) => {
              const tileColor = memberColorForWhiteText(member.color)
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setSelected(member)}
                  style={{ backgroundColor: tileColor }}
                  className="flex min-h-[88px] flex-col items-start justify-between gap-2 rounded-[22px] px-4 py-3 text-left"
                >
                  <span aria-hidden="true">
                    <Avatar name={member.display_name} color={tileColor} size="md" inverse />
                  </span>
                  <span className="font-display text-[17px] font-extrabold text-white">
                    {member.display_name}
                  </span>
                </button>
              )
            })}
          </div>
        </main>
      </div>
    )
  }

  // slim header here: the keypad, dots and error line all need to fit in a short
  // 360x640 phone without scrolling, so the tall banner and illustration go away
  const memberColor = memberColorForWhiteText(selected.color)

  return (
    <div className="min-h-dvh bg-paper">
      <header className="flex h-16 shrink-0 items-center bg-basil px-5">
        <span className="font-display text-base font-extrabold text-white">Pantry Express</span>
      </header>

      <main className="flex flex-col items-center px-5 pt-3 pb-4">
        <button
          type="button"
          onClick={() => {
            setSelected(null)
            setPin('')
            setError('')
          }}
          className="mb-2 flex min-h-11 items-center gap-1 self-start font-medium text-basil"
        >
          <BackIcon className="h-5 w-5" />
          Not me
        </button>

        <span style={{ boxShadow: `0 0 0 3px white, 0 0 0 6px ${memberColor}` }} className="mb-2 rounded-full">
          <Avatar name={selected.display_name} color={memberColor} size="pin" />
        </span>
        <h1 className="mb-1 font-display text-xl font-extrabold text-ink">Hi, {selected.display_name}</h1>
        <p className="mb-2 text-sm text-ink-2">Enter your PIN</p>

        <div className="mb-2 flex items-center gap-3">
          {Array.from({ length: PIN_DOTS }).map((_, i) => (
            <span
              key={i}
              style={i < pin.length ? { backgroundColor: memberColor, borderColor: memberColor } : undefined}
              className={`h-3.5 w-3.5 rounded-full border-2 ${i < pin.length ? '' : 'border-ink bg-transparent'}`}
            />
          ))}
        </div>

        {/* reserved height so the keypad doesn't jump when a wrong PIN sets this */}
        <p role="alert" className="mb-2 min-h-[20px] text-sm text-tomato">
          {error}
        </p>

        <div className="grid w-full max-w-xs grid-cols-3 gap-2">
          {PAD_KEYS.map((key, i) =>
            key === '' ? (
              <div key={`gap-${i}`} />
            ) : (
              <button
                key={key}
                type="button"
                aria-label={key === 'back' ? 'Delete digit' : key}
                onClick={() => pressKey(key)}
                className="flex h-[56px] items-center justify-center rounded-[14px] bg-card text-xl font-semibold text-ink"
              >
                {key === 'back' ? <DeleteKeyIcon className="h-6 w-6" /> : key}
              </button>
            ),
          )}
        </div>

        <Button
          onClick={() => void handleSubmit()}
          disabled={!isValidPin(pin) || signingIn}
          className="mt-3 w-full max-w-xs"
        >
          {signingIn ? 'Signing in…' : "Let's eat"}
        </Button>
      </main>
    </div>
  )
}
