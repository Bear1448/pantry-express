// Node-only helpers for scripts/members.mjs. Never import this from src/ or api/ —
// it reads the Supabase service role key straight out of the environment.
import { createClient } from '@supabase/supabase-js'

export function pinToPassword(pin, pinSuffix) {
  return `pin:${pin}:${pinSuffix}`
}

export function isValidPin(pin) {
  return /^\d{4,6}$/.test(pin)
}

export function loginEmail(slug, loginEmailBase) {
  const at = loginEmailBase.indexOf('@')
  if (at === -1) {
    throw new Error('VITE_LOGIN_EMAIL is not a valid email address')
  }
  return `${loginEmailBase.slice(0, at)}+${slug}${loginEmailBase.slice(at)}`
}

function isPlaceholderValue(value) {
  return value.startsWith('your-') || value.includes('YOUR-PROJECT') || value === 'pick-any-words-and-keep-them'
}

export function requiredEnv(name) {
  const value = process.env[name]
  if (!value) {
    throw new Error(
      `Missing ${name}. Run with --env-file=.env.local, e.g.:\n` +
        `  node --env-file=.env.local scripts/members.mjs ...`,
    )
  }
  if (isPlaceholderValue(value)) {
    throw new Error(`${name} is still the .env.example placeholder. Fill in a real value in .env.local.`)
  }
  return value
}

export function serviceClient() {
  const url = requiredEnv('SUPABASE_URL')
  const key = requiredEnv('SUPABASE_SERVICE_ROLE_KEY')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

export function loginSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

// Each one has at least 4.5:1 contrast with white text (WCAG AA for normal text).
export const MEMBER_COLOR_PALETTE = [
  '#2F7D4F', // basil green
  '#1F6FB2', // blue
  '#A1397A', // plum
  '#B2560D', // burnt orange
  '#1F7A7A', // teal
  '#5B5FA6', // indigo
]

export function isValidHexColor(color) {
  return /^#[0-9a-fA-F]{6}$/.test(color)
}

export function paletteColor(sortOrder) {
  return MEMBER_COLOR_PALETTE[sortOrder % MEMBER_COLOR_PALETTE.length]
}
