// Stretches a PIN into something Supabase will accept as a password (it wants 6+ chars).
// Lives in two places on purpose: the app needs it in the browser, scripts/lib.mjs needs it
// in Node. pin.test.ts checks they still agree.
export function pinToPassword(pin: string, pinSuffix: string): string {
  return `pin:${pin}:${pinSuffix}`
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin)
}

export function loginEmail(slug: string, loginEmailBase: string): string {
  const at = loginEmailBase.indexOf('@')
  if (at === -1) {
    throw new Error('VITE_LOGIN_EMAIL is not a valid email address')
  }
  return `${loginEmailBase.slice(0, at)}+${slug}${loginEmailBase.slice(at)}`
}

// Same rule scripts/members.mjs enforces when adding or resetting a PIN: 4 to 6 digits,
// 6 for an admin (more to guess since an admin can change anyone's role).
export function pinRuleError(pin: string, role: 'admin' | 'cook' | 'helper'): string {
  if (!isValidPin(pin)) return 'PIN must be 4 to 6 digits.'
  if (role === 'admin' && pin.length !== 6) return 'Admins must use a 6-digit PIN.'
  return ''
}

interface AuthErrorLike {
  status?: number
}

export function pinErrorMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) return ''
  if (error.status === 429) {
    return 'Too many tries. Wait a minute and try again.'
  }
  if (error.status === 400) {
    return "That PIN didn't work. Try again."
  }
  return "Couldn't connect. Check your signal and try again."
}
