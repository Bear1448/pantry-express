// Lives in two places on purpose: the app needs it in the browser, scripts/lib.mjs needs it
// in Node (to refuse a --color that's too pale). memberColor.test.ts checks the two
// contrastWithWhite implementations agree.
const WHITE_TEXT_MIN_CONTRAST = 4.5

function channelLuminance(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function relativeLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b)
}

// WCAG 2.1 contrast ratio between this color and white text on top of it.
export function contrastWithWhite(hex: string): number {
  return 1.05 / (relativeLuminance(hex) + 0.05)
}

function darken(hex: string, amount: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const scale = 1 - amount
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0')
  return `#${toHex(r * scale)}${toHex(g * scale)}${toHex(b * scale)}`
}

// The member's own color, darkened just enough that white text on top of it reaches
// 4.5:1. Most member colors already pass and come back unchanged.
export function memberColorForWhiteText(hex: string): string {
  let color = hex
  let amount = 0
  while (contrastWithWhite(color) < WHITE_TEXT_MIN_CONTRAST && amount < 0.95) {
    amount += 0.05
    color = darken(hex, amount)
  }
  return color
}
