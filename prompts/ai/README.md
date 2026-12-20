# Copy-paste prompts

The Ask screen fills one of these templates, the person pastes it into the Claude app, and pastes the
answer back. The app pulls the JSON out of the answer and checks it with the zod schemas in
`src/lib/ai/schemas.ts`, which must match the shapes below.

## Placeholders

| Placeholder | Filled with |
| --- | --- |
| `{{headcount}}` | the night's or week's headcount (8 by default) |
| `{{likes}}` | everyone's likes from Settings, one per line |
| `{{dislikes}}` | everyone's dislikes, one per line |
| `{{have}}` | pantry items marked Have |
| `{{recent}}` | dinners cooked in the last 4 weeks |
| `{{set_meals}}` | set meals, like "Tuesday: tacos" |
| `{{open_nights}}` | dates still empty in the plan |
| `{{use_up}}` | what the person typed for "use up" |
| `{{request}}` | what the person typed for a new recipe idea ("something with salmon") |
| `{{pasted_text}}` | recipe text pasted for cleanup |
| `{{url}}` | the recipe link, when automatic import can't read it |

## Recipe shape

```json
{
  "title": "Sheet-pan chicken fajitas",
  "servings": 8,
  "difficulty": "easy",
  "makes_leftovers": false,
  "total_minutes": 40,
  "tags": ["mexican", "sheet pan"],
  "ingredients": ["3 lb chicken thighs", "3 bell peppers, sliced", "2 tbsp chili powder"],
  "steps": ["Heat the oven to 425F.", "Toss everything with oil and spices.", "Roast 25 minutes."],
  "notes": "Good with rice and beans."
}
```

`plan-week.md` answers with a week instead:

```json
{
  "nights": [
    { "date": "2026-12-20", "idea": "Beef stew", "recipe": { "...": "a recipe in the shape above" } }
  ]
}
```

## Import-draft shape

`read-recipe-link.md` is the last-resort fallback when Recipes → Import link can't read a page on
its own. It answers with the same shape the importer itself builds (`src/lib/importDraft.ts`), not
the recipe shape above -- no `difficulty`, `tags` or `notes`, since those never come from the page:

```json
{
  "title": "Sheet-pan chicken fajitas",
  "servings": 8,
  "ingredients": ["3 lb chicken thighs", "3 bell peppers, sliced"],
  "steps": ["Heat the oven to 425F.", "Roast 25 minutes."],
  "totalMinutes": 40,
  "imageUrl": "https://example.com/fajitas.jpg",
  "sourceUrl": "https://example.com/fajitas"
}
```
