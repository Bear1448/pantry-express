import { parse, type DefaultTreeAdapterMap } from 'parse5'
import { decodeHTML } from 'entities'
import type { ParsedRecipe } from './jsonld'

type Node = DefaultTreeAdapterMap['node']
type Element = DefaultTreeAdapterMap['element']

function isElement(node: Node): node is Element {
  return 'tagName' in node
}

function attr(el: Element, name: string): string | null {
  return el.attrs.find((a) => a.name === name)?.value ?? null
}

function classList(el: Element): string[] {
  return (attr(el, 'class') ?? '').split(/\s+/).filter(Boolean)
}

function hasClass(el: Element, name: string): boolean {
  return classList(el).includes(name)
}

function clean(value: string): string {
  return decodeHTML(value).replace(/\s+/g, ' ').trim()
}

function textContent(node: Node): string {
  if (isElement(node) && (node.tagName === 'script' || node.tagName === 'style')) return ''
  if ('value' in node) return node.value
  if ('childNodes' in node) return node.childNodes.map(textContent).join('')
  return ''
}

// Iterative, not recursive, since a whole fetched page (up to 2MB) can nest deeper than a
// call stack wants to go.
function findAll(root: Node, test: (el: Element) => boolean): Element[] {
  const result: Element[] = []
  const stack: Node[] = [root]
  while (stack.length) {
    const node = stack.pop()!
    if (isElement(node) && test(node)) result.push(node)
    if ('childNodes' in node) for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i])
  }
  return result
}

function parseServings(text: string): number | null {
  const count = Number(text.match(/\d+/)?.[0])
  return Number.isSafeInteger(count) && count > 0 ? count : null
}

function parseMinutes(text: string): number | null {
  const iso = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(text.trim())
  if (iso) {
    const [, days = 0, hours = 0, mins = 0, seconds = 0] = iso
    const total = Math.ceil(+days * 1440 + +hours * 60 + +mins + +seconds / 60)
    return Number.isSafeInteger(total) && total > 0 ? total : null
  }
  // microdata's text fallback (no machine-readable datetime attribute): "30 minutes", "1 hour 20 mins"
  const hours = Number(text.match(/(\d+)\s*(?:hour|hr)/i)?.[1] ?? 0)
  const mins = Number(text.match(/(\d+)\s*(?:min)/i)?.[1] ?? 0)
  const total = hours * 60 + mins
  return total > 0 ? total : null
}

// -- Microdata (itemscope/itemtype/itemprop) --------------------------------------------------

function itemTypes(el: Element): string[] {
  return (attr(el, 'itemtype') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/^https?:\/\/schema\.org\//i, ''))
}

function hasItemScope(el: Element): boolean {
  return attr(el, 'itemscope') !== null
}

// Properties belonging to an entity nested inside the recipe (its author, nutrition info,
// aggregate rating, a linked video...) are never what we want -- most commonly an author's
// own itemprop="name", which would otherwise outrank the recipe's own title.
const NESTED_ENTITIES = new Set([
  'Person', 'Organization', 'NutritionInformation', 'AggregateRating', 'Review', 'Rating',
  'ImageObject', 'VideoObject', 'Brand', 'Comment',
])

function propValue(el: Element | undefined): string {
  if (!el) return ''
  const content = attr(el, 'content')
  if (content !== null) return content
  if (el.tagName === 'img') return attr(el, 'src') ?? ''
  if (el.tagName === 'link' || el.tagName === 'a') return attr(el, 'href') ?? ''
  if (el.tagName === 'time') return attr(el, 'datetime') ?? clean(textContent(el))
  if (el.tagName === 'data' || el.tagName === 'meter') return attr(el, 'value') ?? clean(textContent(el))
  return clean(textContent(el))
}

// Collects every itemprop under `root`, skipping the subtree of a nested, unrelated entity
// (see NESTED_ENTITIES) so e.g. an author's itemprop="name" never shadows the recipe's own.
function collectProps(root: Element): Map<string, Element[]> {
  const props = new Map<string, Element[]>()
  const stack: Array<{ el: Element; top: boolean }> = [{ el: root, top: true }]
  while (stack.length) {
    const { el, top } = stack.pop()!
    if (!top && hasItemScope(el) && itemTypes(el).some((t) => NESTED_ENTITIES.has(t))) continue
    const ip = attr(el, 'itemprop')
    if (ip) for (const name of ip.split(/\s+/).filter(Boolean)) {
      if (!props.has(name)) props.set(name, [])
      props.get(name)!.push(el)
    }
    for (let i = el.childNodes.length - 1; i >= 0; i--) {
      const child = el.childNodes[i]
      if (isElement(child)) stack.push({ el: child, top: false })
    }
  }
  return props
}

export function readRecipeMicrodata(html: string): ParsedRecipe | null {
  const root = parse(html)
  const recipeEl = findAll(root, (el) => hasItemScope(el) && itemTypes(el).includes('Recipe'))[0]
  if (!recipeEl) return null
  const props = collectProps(recipeEl)

  const title = clean(propValue(props.get('name')?.[0]))
  const ingredients = [...(props.get('recipeIngredient') ?? []), ...(props.get('ingredients') ?? [])]
    .map((el) => clean(propValue(el)))
    .filter(Boolean)
  const steps = (props.get('recipeInstructions') ?? []).flatMap((el) => {
    // a HowToStep often nests its own text in a further itemprop="text" (or "name")
    const inner = collectProps(el)
    const value = clean(propValue(inner.get('text')?.[0] ?? inner.get('name')?.[0] ?? el))
    return value ? value.split(/\r?\n/).map(clean).filter(Boolean) : []
  })
  if (!title || (!ingredients.length && !steps.length)) return null

  const servings = props.get('recipeYield')?.map((el) => parseServings(propValue(el))).find((v) => v != null) ?? null
  const totalMinutes = props.get('totalTime')?.map((el) => parseMinutes(propValue(el))).find((v) => v != null) ?? null
  const imageUrl = clean(propValue(props.get('image')?.[0])) || null
  return { title, servings, ingredients, steps, totalMinutes, imageUrl }
}

// -- The big WordPress recipe-card plugins ----------------------------------------------------

function textLines(els: Element[]): string[] {
  return els.map((el) => clean(textContent(el))).filter(Boolean)
}

function byClass(root: Node, name: string): Element[] {
  return findAll(root, (el) => hasClass(el, name))
}

function listItemsIn(container: Element | undefined): Element[] {
  return container ? findAll(container, (el) => el.tagName === 'li') : []
}

// A plugin's own title class, else the page's first <h1>, else its <title> tag (split off
// any " | Site Name" suffix) -- the ingredients and steps only ever come from inside the
// card itself, but a one-line title is no risk of pulling in ads or a life story.
function pageTitle(root: Node): string {
  const h1El = findAll(root, (el) => el.tagName === 'h1')[0]
  const h1 = h1El ? clean(textContent(h1El)) : ''
  if (h1) return h1
  const titleEl = findAll(root, (el) => el.tagName === 'title')[0]
  const raw = titleEl ? clean(textContent(titleEl)) : ''
  return raw.split(/\s[-|–—]\s/)[0].trim()
}

export function readRecipeCard(html: string): ParsedRecipe | null {
  const root = parse(html)

  let ingredients = textLines(byClass(root, 'wprm-recipe-ingredient'))
  let steps = textLines(byClass(root, 'wprm-recipe-instruction-text'))
  let titleEl = byClass(root, 'wprm-recipe-name')[0]

  if (!ingredients.length) ingredients = textLines(listItemsIn(byClass(root, 'tasty-recipes-ingredients')[0]))
  if (!steps.length) steps = textLines(listItemsIn(byClass(root, 'tasty-recipes-instructions')[0]))
  if (!titleEl) titleEl = byClass(root, 'tasty-recipes-title')[0]

  if (!ingredients.length) ingredients = textLines(listItemsIn(byClass(root, 'mv-create-ingredients')[0]))
  if (!steps.length) steps = textLines(listItemsIn(byClass(root, 'mv-create-instructions')[0]))
  if (!titleEl) titleEl = byClass(root, 'mv-create-title')[0]

  if (!ingredients.length && !steps.length) return null
  const title = (titleEl ? clean(textContent(titleEl)) : '') || pageTitle(root)
  if (!title) return null
  return { title, servings: null, ingredients, steps, totalMinutes: null, imageUrl: null }
}

export function readRecipeHtml(html: string): ParsedRecipe | null {
  return readRecipeMicrodata(html) ?? readRecipeCard(html)
}
