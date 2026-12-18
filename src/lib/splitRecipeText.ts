export function splitRecipeText(text: string) {
  const ingredients: string[] = []
  const steps: string[] = []
  const intro: string[] = []
  let section = intro
  for (const line of text.split(/\r\n?|\n/).map((s) => s.trim())) {
    const isIngredients = /^ingredients?\s*:?$/i.test(line)
    const isSteps = /^(directions|instructions|steps|method)\s*:?$/i.test(line)
    // a recipe site's page often has its card twice (print view, a "jump to recipe" link
    // target, or just a responsive layout's mobile and desktop copies both in the DOM), so
    // selecting and copying the page can paste the whole recipe twice. Once we've already
    // got both halves, a heading showing up again means the second copy is starting, not a
    // new ingredient sub-group -- stop there instead of merging its lines into the first.
    if ((isIngredients || isSteps) && ingredients.length && steps.length) break
    if (isIngredients) section = ingredients
    else if (isSteps) section = steps
    else if (line) section.push(line)
  }
  if (!ingredients.length && !steps.length) return null
  return { title: intro[0] ?? '', ingredients: [...intro.slice(1), ...ingredients], steps }
}
