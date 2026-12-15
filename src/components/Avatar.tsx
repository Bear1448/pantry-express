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
  className?: string
}

export function Avatar({ name, color, size = 'md', className }: AvatarProps) {
  const initial = name.trim().charAt(0).toUpperCase()
  return (
    <span
      style={{ backgroundColor: color }}
      className={`flex shrink-0 items-center justify-center rounded-full font-extrabold text-white ${SIZES[size]} ${className ?? ''}`}
    >
      {initial}
    </span>
  )
}
