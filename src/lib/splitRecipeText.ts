export function splitRecipeText(text: string) {
  const ingredients: string[] = []
  const steps: string[] = []
  const intro: string[] = []
  let section = intro
  for (const line of text.split(/\r\n?|\n/).map((s) => s.trim())) {
    if (/^ingredients?\s*:?$/i.test(line)) section = ingredients
    else if (/^(directions|instructions|steps|method)\s*:?$/i.test(line)) section = steps
    else if (line) section.push(line)
  }
  if (!ingredients.length && !steps.length) return null
  return { title: intro[0] ?? '', ingredients: [...intro.slice(1), ...ingredients], steps }
}
