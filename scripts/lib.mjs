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

function channelLuminance(value) {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function relativeLuminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b)
}

// WCAG 2.1 contrast ratio between this color and white text on top of it. Also lives
// in src/lib/memberColor.ts; memberColor.test.ts checks the two agree.
export function contrastWithWhite(hex) {
  return 1.05 / (relativeLuminance(hex) + 0.05)
}
