import { contrastWithWhite } from './memberColor'

export function categoryTextColor(color: string) {
  return contrastWithWhite(color) >= 4.5 ? 'text-white' : 'text-ink'
}
