// Tracks whether this device has shown a given member the "how it works" sheet yet. Scoped to
// the member, not just the device, since more than one person can sign in on the same phone.
const PREFIX = 'pantry-express:how-it-works-seen:'

export function hasSeenHowItWorks(memberId: string): boolean {
  try {
    return localStorage.getItem(PREFIX + memberId) === '1'
  } catch {
    // storage blocked (private browsing, quota) -- don't nag every load over it
    return true
  }
}

export function markHowItWorksSeen(memberId: string): void {
  try {
    localStorage.setItem(PREFIX + memberId, '1')
  } catch {
    // a lost flag just means the sheet might show again next time
  }
}
