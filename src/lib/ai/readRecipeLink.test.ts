import { describe, expect, it } from 'vitest'
import { buildReadRecipeLinkPrompt, parseReadRecipeLinkAnswer } from './readRecipeLink'

const url = 'https://example.test/soup'

describe('buildReadRecipeLinkPrompt', () => {
  it('fills every {{url}} placeholder', () => {
    const prompt = buildReadRecipeLinkPrompt(url)
    expect(prompt).toContain(url)
    expect(prompt).not.toContain('{{url}}')
  })
})

describe('parseReadRecipeLinkAnswer', () => {
  it('pulls the JSON out of a messy answer and keeps the real source URL, not one from the answer', () => {
    const answer = 'Sure, here you go:\n```json\n' +
      JSON.stringify({
        title: 'Tomato Soup', servings: 4, ingredients: ['4 tomatoes'], steps: ['Simmer'],
        totalMinutes: 20, imageUrl: null, sourceUrl: 'https://not-this.test',
      }) + '\n```'
    expect(parseReadRecipeLinkAnswer(answer, url)).toEqual({
      title: 'Tomato Soup', servings: 4, ingredients: ['4 tomatoes'], steps: ['Simmer'],
      totalMinutes: 20, imageUrl: null, sourceUrl: url,
    })
  })

  it('throws a friendly error without a title, ingredient or step', () => {
    expect(() => parseReadRecipeLinkAnswer('{"title": ""}', url)).toThrow('That doesn\'t look like a recipe')
  })

  it('throws a friendly error when there is no JSON object at all', () => {
    expect(() => parseReadRecipeLinkAnswer('sorry, I can\'t read that page', url)).toThrow('That doesn\'t look like a recipe')
  })

  it('throws a friendly error for a JSON array instead of an object', () => {
    expect(() => parseReadRecipeLinkAnswer('[1, 2, 3]', url)).toThrow('That doesn\'t look like a recipe')
  })
})
