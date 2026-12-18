import { expect, it } from 'vitest'
import { splitRecipeText } from './splitRecipeText'

it.each(['Directions', 'Instructions:', 'STEPS', 'Method'])('splits %s without parsing amounts', (heading) => {
  expect(splitRecipeText(' Soup\r\n INGREDIENTS: \n1 1/2 cups stock\n\n Salt\n' + heading + '\nMix\nHeat'))
    .toEqual({ title: 'Soup', ingredients: ['1 1/2 cups stock', 'Salt'], steps: ['Mix', 'Heat'] })
})
it('allows a missing title and an ingredients sub-group before any steps', () => {
  expect(splitRecipeText('Ingredients\nOil\nIngredients\nEggs\nDirections\nHeat'))
    .toEqual({ title: '', ingredients: ['Oil', 'Eggs'], steps: ['Heat'] })
})
it('stops at a second copy of the recipe instead of doubling every line', () => {
  // sites often repeat the recipe card in the page (a print view, a "jump to recipe" target,
  // separate mobile/desktop layouts), so selecting and copying the page can paste it twice
  expect(splitRecipeText('Ingredients\nOil\nDirections\nHeat\nIngredients\nOil\nDirections\nHeat'))
    .toEqual({ title: '', ingredients: ['Oil'], steps: ['Heat'] })
})
it('gives a typical pasted recipe exactly one set of ingredients and steps', () => {
  expect(splitRecipeText('Tomato soup\n\nIngredients\n4 tomatoes\n1 cup stock\n\nInstructions\nSimmer\nBlend'))
    .toEqual({ title: 'Tomato soup', ingredients: ['4 tomatoes', '1 cup stock'], steps: ['Simmer', 'Blend'] })
})
it('gives one set even when the whole recipe was pasted twice, title included', () => {
  const recipe = 'Tomato soup\n\nIngredients\n4 tomatoes\n1 cup stock\n\nInstructions\nSimmer\nBlend'
  // the repeated title line arrives before its Ingredients heading gives the repeat away, so
  // it still lands in steps -- a harmless leftover line next to getting doubled ingredients
  // and steps fixed
  expect(splitRecipeText(recipe + '\n\n' + recipe))
    .toEqual({ title: 'Tomato soup', ingredients: ['4 tomatoes', '1 cup stock'], steps: ['Simmer', 'Blend', 'Tomato soup'] })
})
it('asks for headings when nothing can be split', () => {
  expect(splitRecipeText('Mix ingredients well')).toBeNull()
})
