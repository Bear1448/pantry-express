export interface ParsedIngredientLine {
  qty: number | null
  unit: string | null
  name: string
  note: string | null
}

// every spelling we've seen -> the one name the rest of the app uses (scale.ts counts on these)
const UNITS: Record<string, string> = {
  cup: 'cup', cups: 'cup', c: 'cup',
  tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tbl: 'tbsp',
  teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp', tsps: 'tsp',
  pound: 'lb', pounds: 'lb', lb: 'lb', lbs: 'lb',
  ounce: 'oz', ounces: 'oz', oz: 'oz',
  gram: 'g', grams: 'g', g: 'g', gr: 'g',
  kilogram: 'kg', kilograms: 'kg', kg: 'kg',
  milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml', ml: 'ml',
  liter: 'l', liters: 'l', litre: 'l', litres: 'l', l: 'l',
  pint: 'pint', pints: 'pint', pt: 'pint',
  quart: 'quart', quarts: 'quart', qt: 'quart',
  gallon: 'gallon', gallons: 'gallon', gal: 'gallon',
  can: 'can', cans: 'can',
  jar: 'jar', jars: 'jar',
  package: 'package', packages: 'package', pkg: 'package',
  bottle: 'bottle', bottles: 'bottle',
  bag: 'bag', bags: 'bag',
  box: 'box', boxes: 'box',
  carton: 'carton', cartons: 'carton',
  clove: 'clove', cloves: 'clove',
  pinch: 'pinch', pinches: 'pinch',
  dash: 'dash', dashes: 'dash',
  slice: 'slice', slices: 'slice',
  piece: 'piece', pieces: 'piece',
  stick: 'stick', sticks: 'stick',
  sprig: 'sprig', sprigs: 'sprig',
  bunch: 'bunch', bunches: 'bunch',
  head: 'head', heads: 'head',
  stalk: 'stalk', stalks: 'stalk',
  handful: 'handful', handfuls: 'handful',
}

// "T" vs "t" is the old cookbook way of telling tablespoon from teaspoon, so check case first
const CASE_SENSITIVE_UNITS: Record<string, string> = { T: 'tbsp', t: 'tsp' }

// stuff that comes in a container keeps its words: "1 can diced tomatoes" is a thing you buy,
// "2 cups chopped onion" is an onion you chop
const CONTAINERS = new Set(['can', 'jar', 'package', 'bottle', 'bag', 'box', 'carton'])

const SIZES = new Set(['small', 'medium', 'large', 'extra-large', 'jumbo'])

const PREP = new Set([
  'chopped', 'minced', 'diced', 'sliced', 'grated', 'shredded', 'crushed', 'cubed', 'julienned',
  'melted', 'softened', 'beaten', 'peeled', 'halved', 'quartered', 'trimmed', 'rinsed', 'drained',
  'packed', 'sifted', 'toasted', 'cooked', 'uncooked', 'thawed', 'frozen',
  'finely', 'roughly', 'coarsely', 'thinly', 'thickly', 'freshly', 'lightly', 'firmly',
])

const TRAILING = ['to taste', 'as needed', 'for serving', 'for garnish', 'optional']

const UNICODE_FRACTIONS: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5',
  '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
}

const AMOUNT = String.raw`\d+(?:\.\d+)?\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?`
const QTY_AT_START = new RegExp(String.raw`^(${AMOUNT})(?:\s*(?:-|to)\s*(${AMOUNT}))?(?=\s|$)`, 'i')

function toNumber(amount: string): number | null {
  const parts = amount.trim().split(/\s+/)
  let total = 0
  for (const part of parts) {
    if (part.includes('/')) {
      const [top, bottom] = part.split('/').map(Number)
      if (!bottom) return null
      total += top / bottom
    } else {
      total += Number(part)
    }
  }
  return Number.isFinite(total) ? total : null
}

function normalize(line: string): string {
  let s = line.trim()
  // "1½" and "1 ½" both mean one and a half
  s = s.replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (f) => ` ${UNICODE_FRACTIONS[f]}`)
  s = s.replace(/⁄/g, '/').replace(/[–—]/g, '-')
  // pasted lists often keep their bullets
  s = s.replace(/^\s*[-•*▢□]\s+/, '')
  return s.replace(/\s+/g, ' ').trim()
}

export function parseIngredientLine(line: string): ParsedIngredientLine {
  const raw = line.trim()
  let s = normalize(line)

  const descriptorNotes: string[] = []
  const otherNotes: string[] = []

  // "(14 oz)" is always extra info, never the thing itself
  s = s.replace(/\(([^)]*)\)/g, (_, inside: string) => {
    if (inside.trim()) otherNotes.push(inside.trim())
    return ' '
  })
  s = s.replace(/\s+/g, ' ').trim()

  // "garlic, minced": everything after the first comma is how to prep it
  const comma = s.indexOf(',')
  if (comma !== -1) {
    const after = s.slice(comma + 1).trim()
    if (after) otherNotes.push(after)
    s = s.slice(0, comma).trim()
  }

  for (const phrase of TRAILING) {
    if (s.toLowerCase().endsWith(` ${phrase}`)) {
      s = s.slice(0, -phrase.length).trim()
      otherNotes.push(phrase)
      break
    }
  }

  let qty: number | null = null
  const match = s.match(QTY_AT_START)
  // a number we can't do math on (like 1/0) means we don't really get this line
  if (match && toNumber(match[1]) === null) return { qty: null, unit: null, name: raw, note: null }
  if (match) {
    const first = toNumber(match[1])
    const second = match[2] ? toNumber(match[2]) : null
    if (first !== null && second !== null) {
      // "1-1/2" is one and a half, "3-4" is a range and we shop for the top end
      qty = second < 1 && second < first && Number.isInteger(first) ? first + second : Math.max(first, second)
    } else {
      qty = first
    }
    s = s.slice(match[0].length).trim()
  } else if (/^an?\s/i.test(s)) {
    // "a pinch of salt" only counts as 1 if a unit follows, otherwise "a" is just part of the name
    const next = s.split(' ')[1] ?? ''
    if (unitFor(next)) {
      qty = 1
      s = s.replace(/^an?\s/i, '')
    }
  }

  let words = s ? s.split(' ') : []

  // "1 large can tomatoes": the size belongs to the can, keep it as a note
  if (words.length > 1 && SIZES.has(words[0].toLowerCase()) && unitFor(words[1])) {
    descriptorNotes.push(words[0].toLowerCase())
    words = words.slice(1)
  }

  let unit: string | null = null
  if (words.length > 2 && unitFor(`${words[0]} ${words[1]}`)) {
    unit = unitFor(`${words[0]} ${words[1]}`)
    words = words.slice(2)
  } else if (words.length > 1 && unitFor(words[0])) {
    unit = unitFor(words[0])
    words = words.slice(1)
  }
  if (words[0]?.toLowerCase() === 'of') words = words.slice(1)

  if (!unit || !CONTAINERS.has(unit)) {
    // peel prep and size words off the front, but always leave at least one word for the name
    while (words.length > 1 && isDescriptor(words[0])) {
      descriptorNotes.push(words[0].toLowerCase())
      words = words.slice(1)
    }
  }

  const name = words.join(' ').trim()
  if (!name) {
    // nothing left to call it, so don't pretend we understood the line
    return { qty: null, unit: null, name: raw, note: null }
  }

  const notes = [descriptorNotes.join(' '), ...otherNotes].filter(Boolean)
  return { qty, unit, name, note: notes.length ? notes.join(', ') : null }
}

function unitFor(word: string): string | null {
  if (CASE_SENSITIVE_UNITS[word]) return CASE_SENSITIVE_UNITS[word]
  const w = word.toLowerCase().replace(/\.$/, '').replace(/\./g, '')
  if (w === 'fl oz' || w === 'fluid ounce' || w === 'fluid ounces') return 'fl oz'
  return UNITS[w] ?? null
}

function isDescriptor(word: string): boolean {
  const w = word.toLowerCase()
  return SIZES.has(w) || PREP.has(w)
}
