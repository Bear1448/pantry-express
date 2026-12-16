import { parse, type DefaultTreeAdapterMap } from 'parse5'
import { decodeHTML } from 'entities'

export interface ParsedRecipe {
  title: string
  servings: number | null
  ingredients: string[]
  steps: string[]
  totalMinutes: number | null
  imageUrl: string | null
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value]
}

function clean(value: unknown) {
  return typeof value === 'string' ? decodeHTML(value).replace(/\s+/g, ' ').trim() : ''
}

function servings(value: unknown) {
  for (const entry of list(value)) {
    const count = typeof entry === 'number' ? entry : Number(clean(entry).match(/\d+/)?.[0])
    if (Number.isSafeInteger(count) && count > 0) return count
  }
  return null
}

function minutes(value: unknown) {
  const parts = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(clean(value))
  if (!parts) return null
  const [, days = 0, hours = 0, mins = 0, seconds = 0] = parts
  const total = Math.ceil(+days * 1440 + +hours * 60 + +mins + +seconds / 60)
  return Number.isSafeInteger(total) && total > 0 ? total : null
}

function instructions(value: unknown) {
  const result: string[] = []
  const pending = [...list(value)].reverse()
  while (pending.length) {
    const step = pending.pop()
    if (record(step) && step.itemListElement) {
      for (const child of [...list(step.itemListElement)].reverse()) pending.push(child)
    } else {
      const text = record(step) ? step.text ?? step.name : step
      if (typeof text === 'string') result.push(...text.split(/\r?\n/).map(clean).filter(Boolean))
    }
  }
  return result
}

function recipeIn(data: unknown): ParsedRecipe | null {
  const nodes = [...list(data)]
  for (const node of nodes) {
    if (!record(node)) continue
    if (node['@graph']) for (const child of list(node['@graph'])) nodes.push(child)
    const recipe = list(node['@type']).some((t) => /^(?:https?:\/\/schema\.org\/)?Recipe$/i.test(clean(t)))
    const title = clean(node.name)
    if (!recipe || !title) continue
    const images = list(node.image).map((image) => clean(record(image) ? image.url ?? image.contentUrl : image))
    return {
      title,
      servings: servings(node.recipeYield),
      ingredients: list(node.recipeIngredient).map(clean).filter(Boolean),
      steps: instructions(node.recipeInstructions),
      totalMinutes: minutes(node.totalTime),
      imageUrl: images.find(Boolean) ?? null,
    }
  }
  return null
}

export function readRecipeJsonLd(html: string): ParsedRecipe | null {
  const pending: DefaultTreeAdapterMap['node'][] = [parse(html)]
  while (pending.length) {
    const node = pending.pop()!
    if (!('childNodes' in node)) continue
    if ('tagName' in node && node.tagName === 'script') {
      const type = node.attrs.find((attr) => attr.name === 'type')?.value.split(';')[0]
      if (type?.trim().toLowerCase() !== 'application/ld+json') continue
      const script = node.childNodes[0]
      if (!script || !('value' in script)) continue
      let data: unknown
      try {
        data = JSON.parse(script.value.trim())
      } catch {
        // A broken analytics block shouldn't hide a later recipe.
        continue
      }
      const recipe = recipeIn(data)
      if (recipe) return recipe
    } else {
      for (let i = node.childNodes.length - 1; i >= 0; i--) pending.push(node.childNodes[i])
    }
  }
  return null
}
