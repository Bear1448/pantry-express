type Named = { name: string; aliases: string[] }

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function plural(word: string) {
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + 'ies'
  if (/(?:s|x|z|ch|sh|tomato|potato)$/.test(word)) return word + 'es'
  if (/(?:leaf|loaf)$/.test(word)) return word.slice(0, -1) + 'ves'
  return word + 's'
}

export function findItem<T extends Named>(name: string, items: readonly T[]): T | undefined {
  const key = normalize(name)
  if (!key) return
  const matchesPlural = (value: string) => {
    const candidate = normalize(value)
    return plural(candidate) === key || plural(key) === candidate
  }
  return (
    items.find((i) => normalize(i.name) === key) ??
    items.find((i) => i.aliases.some((a) => normalize(a) === key)) ??
    items.find((i) => matchesPlural(i.name)) ??
    items.find((i) => i.aliases.some(matchesPlural))
  )
}
