import { memberColorForWhiteText } from '../lib/memberColor'

const SIZES = {
  sm: 'h-7 w-7 text-sm',
  md: 'h-9 w-9 text-base',
  // the PIN screen's avatar: 56px, between md and lg
  pin: 'h-14 w-14 text-xl',
  lg: 'h-16 w-16 text-2xl',
} as const

export type AvatarSize = keyof typeof SIZES

interface AvatarProps {
  name: string
  color: string
  size?: AvatarSize
  // white badge with the initial in the member color, for tiles already filled with that color
  inverse?: boolean
  className?: string
}

export function Avatar({ name, color, size = 'md', inverse = false, className }: AvatarProps) {
  const initial = name.trim().charAt(0).toUpperCase()
  // the non-inverse badge always carries white text, so its fill has to pass 4.5:1
  const style = inverse ? { color } : { backgroundColor: memberColorForWhiteText(color) }
  return (
    <span
      style={style}
      className={`flex shrink-0 items-center justify-center rounded-full font-extrabold ${inverse ? 'bg-white' : 'text-white'} ${SIZES[size]} ${className ?? ''}`}
    >
      {initial}
    </span>
  )
}
