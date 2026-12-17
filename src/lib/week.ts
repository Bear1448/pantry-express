// Local calendar dates only: new Date(y, m-1, d) and getDate()/setDate() all work in the
// browser's own timezone, so a week never shifts by a day the way toISOString() would for
// anyone west of UTC in the evening.

export function toDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayKey(): string {
  return toDateKey(new Date())
}

// The Sunday on or before `dateKey`'s week.
export function weekStartKey(dateKey: string): string {
  const date = fromDateKey(dateKey)
  date.setDate(date.getDate() - date.getDay())
  return toDateKey(date)
}

export function weekDates(weekStart: string): string[] {
  const start = fromDateKey(weekStart)
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start)
    date.setDate(start.getDate() + i)
    return toDateKey(date)
  })
}

export function shiftWeek(weekStart: string, weeks: number): string {
  const date = fromDateKey(weekStart)
  date.setDate(date.getDate() + weeks * 7)
  return toDateKey(date)
}

export function nextDateKey(dateKey: string): string {
  const date = fromDateKey(dateKey)
  date.setDate(date.getDate() + 1)
  return toDateKey(date)
}

export function shiftDateKey(dateKey: string, days: number): string {
  const date = fromDateKey(dateKey)
  date.setDate(date.getDate() + days)
  return toDateKey(date)
}

// Picks the rotation's least-recently-made recipe: never made beats made, and of two made
// recipes the one made longer ago wins. Ties (including "never made" ties) keep the first
// recipe in the rotation, so the pick is stable across calls.
export function pickRotationRecipe(recipeIds: string[], lastCooked: ReadonlyMap<string, string | null>): string | null {
  if (recipeIds.length === 0) return null
  return recipeIds.reduce((best, id) => {
    const bestDate = lastCooked.get(best) ?? null
    const date = lastCooked.get(id) ?? null
    if (bestDate === null) return best
    if (date === null) return id
    return date < bestDate ? id : best
  })
}
