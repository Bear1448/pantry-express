import { describe, expect, it } from 'vitest'
import { copyPaste, extractJson } from './copyPaste'

const RECIPE_JSON = {
  title: 'Sheet-pan Fajitas',
  servings: 8,
  difficulty: 'easy',
  makes_leftovers: false,
  total_minutes: 40,
  tags: ['mexican'],
  ingredients: ['3 lb chicken thighs'],
  steps: ['Roast everything.'],
  notes: null,
}

describe('extractJson', () => {
  it('parses a bare JSON object', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 })
  })

  it('pulls JSON out of a code fence', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 })
  })

  it('ignores a sentence before and after the object', () => {
    expect(extractJson('Sure, here you go:\n\n{"a":1}\n\nEnjoy!')).toEqual({ a: 1 })
  })

  it('does not stop at a brace inside a string', () => {
    expect(extractJson('{"a":"a note with a } inside it","b":2}')).toEqual({ a: 'a note with a } inside it', b: 2 })
  })

  it('balances nested objects', () => {
    expect(extractJson('{"a":{"b":1}}')).toEqual({ a: { b: 1 } })
  })

  it('throws when there is no JSON object at all', () => {
    expect(() => extractJson('sorry, I can’t help with that')).toThrow()
  })

  it('throws when the object never closes', () => {
    expect(() => extractJson('{"a":1')).toThrow()
  })
})

describe('copyPaste.buildPrompt', () => {
  it('fills every placeholder in the template', () => {
    const prompt = copyPaste.buildPrompt('use-it-up', {
      headcount: '8',
      likes: 'tacos',
      dislikes: 'mushrooms',
      have: 'rice, beans',
      recent: '',
      set_meals: '',
      open_nights: '',
      use_up: 'spinach',
      request: '',
      pasted_text: '',
    })
    expect(prompt).toContain('use up spinach')
    expect(prompt).toContain('serve 8 people')
    expect(prompt).toContain('rice, beans')
    expect(prompt).toContain('mushrooms')
    expect(prompt).not.toMatch(/\{\{\w+\}\}/)
  })
})

describe('copyPaste.parseAnswer', () => {
  it('parses a clean recipe answer', () => {
    const draft = copyPaste.parseAnswer('new-recipe', JSON.stringify(RECIPE_JSON))
    expect(draft).toEqual({ kind: 'recipe', value: RECIPE_JSON })
  })

  it('parses a recipe answer wrapped in a code fence with a sentence before it', () => {
    const text = `Here's one that should work well:\n\n\`\`\`json\n${JSON.stringify(RECIPE_JSON)}\n\`\`\``
    const draft = copyPaste.parseAnswer('new-recipe', text)
    expect(draft).toEqual({ kind: 'recipe', value: RECIPE_JSON })
  })

  it('fills in a missing optional field rather than failing the whole answer', () => {
    const { notes, ...withoutNotes } = RECIPE_JSON
    void notes
    const draft = copyPaste.parseAnswer('new-recipe', JSON.stringify(withoutNotes))
    expect(draft).toEqual({ kind: 'recipe', value: RECIPE_JSON })
  })

  it('throws a plain error for plain prose with no JSON', () => {
    expect(() => copyPaste.parseAnswer('new-recipe', "I'd suggest tacos tonight!")).toThrow(
      "That doesn't look like a recipe. Ask Claude to answer with the JSON only.",
    )
  })

  it('throws a plain error when a required field is missing', () => {
    expect(() => copyPaste.parseAnswer('new-recipe', '{"servings":4}')).toThrow(
      "That doesn't look like a recipe. Ask Claude to answer with the JSON only.",
    )
  })

  it('parses a plan-week answer with multiple nights', () => {
    const planJson = { nights: [{ date: '2026-12-20', idea: 'Beef stew', recipe: RECIPE_JSON }] }
    const draft = copyPaste.parseAnswer('plan-week', JSON.stringify(planJson))
    expect(draft).toEqual({ kind: 'plan', value: planJson })
  })

  it('throws the plan-specific error for a bad plan-week answer', () => {
    expect(() => copyPaste.parseAnswer('plan-week', JSON.stringify(RECIPE_JSON))).toThrow(
      "That doesn't look like a week plan. Ask Claude to answer with the JSON only.",
    )
  })
})
