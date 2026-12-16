import { expect, it } from 'vitest'
import { splitRecipeText } from './splitRecipeText'

it.each(['Directions', 'Instructions:', 'STEPS', 'Method'])('splits %s without parsing amounts', (heading) => {
  expect(splitRecipeText(' Soup\r\n INGREDIENTS: \n1 1/2 cups stock\n\n Salt\n' + heading + '\nMix\nHeat'))
    .toEqual({ title: 'Soup', ingredients: ['1 1/2 cups stock', 'Salt'], steps: ['Mix', 'Heat'] })
})
it('allows a missing title and repeated sections', () => {
  expect(splitRecipeText('Ingredients\nOil\nDirections\nHeat\nIngredients\nEggs'))
    .toEqual({ title: '', ingredients: ['Oil', 'Eggs'], steps: ['Heat'] })
})
it('asks for headings when nothing can be split', () => {
  expect(splitRecipeText('Mix ingredients well')).toBeNull()
})
