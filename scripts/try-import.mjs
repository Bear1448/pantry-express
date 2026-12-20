// Diagnostic tool for recipe link import: for each URL, shows which layer found the recipe
// (direct JSON-LD, direct HTML -- microdata or a plugin card --, Jina JSON-LD, Jina text, or
// none), the title and ingredient/step counts, and the real error from every layer that
// failed. No database, no secret key -- it calls the same importRecipeLayered() the app
// itself uses, so what it reports is exactly what Import link would do.
//   node scripts/try-import.mjs [url ...]
// With no URLs, reads every link in docs/import-test-urls.md.
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

function urlsFromDoc() {
  const text = readFileSync('docs/import-test-urls.md', 'utf8')
  return [...text.matchAll(/https?:\/\/\S+/g)].map((m) => m[0])
}

async function main() {
  const urls = process.argv.slice(2).length ? process.argv.slice(2) : urlsFromDoc()
  const server = await createServer({ server: { middlewareMode: true }, envFile: false })
  try {
    const { importRecipeLayered } = await server.ssrLoadModule('/server/importLayers.ts')
    for (const url of urls) {
      console.log('\n' + '='.repeat(70))
      console.log(url)
      let attempt
      try {
        attempt = await importRecipeLayered(url)
      } catch (error) {
        console.log(`layer: none (refused: ${error instanceof Error ? error.message : error})`)
        continue
      }
      console.log(`layer: ${attempt.layer}`)
      if (attempt.recipe) {
        console.log(`title: ${attempt.recipe.title}`)
        console.log(`ingredients: ${attempt.recipe.ingredients.length}  steps: ${attempt.recipe.steps.length}`)
      }
      for (const [layer, reason] of Object.entries(attempt.errors)) {
        console.log(`  ${layer} failed: ${reason}`)
      }
    }
  } finally {
    await server.close()
  }
}

main()
