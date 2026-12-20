import { readRecipeJsonLd, type ParsedRecipe } from '../src/lib/jsonld.js'
import { readRecipeHtml } from '../src/lib/recipeHtml.js'
import { splitRecipeText } from '../src/lib/splitRecipeText.js'
import { PageError, recipePage, unsafe } from './recipePage.js'
import { jinaReaderCardText, jinaReaderPage } from './jinaReader.js'

export type ImportLayer = 'direct json-ld' | 'direct html' | 'jina json-ld' | 'jina text' | 'none'

export interface ImportAttempt {
  layer: ImportLayer
  recipe: ParsedRecipe | null
  // the direct fetch's own error, kept around so a total failure can report something more
  // specific than "no recipe found" when it's the one piece of real information we have
  directError: PageError | null
  errors: Partial<Record<'direct' | 'jina json-ld' | 'jina text', string>>
}

function fromPlainText(text: string): ParsedRecipe | null {
  const parts = splitRecipeText(text)
  return parts && { ...parts, servings: null, totalMinutes: null, imageUrl: null }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// Each layer only runs if the one before it found nothing. The whole thing keeps Vercel's
// 60-second function limit in mind: the direct attempt gets 12s, and the Jina phase (which
// can make up to two requests) shares one 30s budget across both of them.
export async function importRecipeLayered(url: string): Promise<ImportAttempt> {
  const errors: ImportAttempt['errors'] = {}
  let directError: PageError | null = null

  let html: string | null = null
  try {
    html = await recipePage(url, undefined, undefined, 12_000)
  } catch (error) {
    if (error instanceof PageError && error.message === unsafe) throw error
    if (error instanceof PageError) directError = error
    errors.direct = message(error)
  }

  if (html) {
    const jsonLd = readRecipeJsonLd(html)
    if (jsonLd) return { layer: 'direct json-ld', recipe: jsonLd, directError, errors }
    const fromHtml = readRecipeHtml(html)
    if (fromHtml) return { layer: 'direct html', recipe: fromHtml, directError, errors }
  }

  const jinaSignal = AbortSignal.timeout(30_000)

  try {
    const reader = await jinaReaderPage(url, jinaSignal)
    const recipe = readRecipeJsonLd(reader.body) ?? readRecipeHtml(reader.body)
    if (recipe) return { layer: 'jina json-ld', recipe, directError, errors }
  } catch (error) {
    errors['jina json-ld'] = message(error)
  }

  try {
    const text = await jinaReaderCardText(url, jinaSignal)
    if (!text) {
      errors['jina text'] = 'The recipe-card selector matched nothing.'
    } else {
      const recipe = fromPlainText(text)
      if (recipe) return { layer: 'jina text', recipe, directError, errors }
      errors['jina text'] = 'No Ingredients or Directions heading in the recipe card text.'
    }
  } catch (error) {
    errors['jina text'] = message(error)
  }

  return { layer: 'none', recipe: null, directError, errors }
}
