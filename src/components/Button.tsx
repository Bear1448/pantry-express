import type { ButtonHTMLAttributes } from 'react'

const VARIANTS = {
  primary: 'bg-basil text-white disabled:bg-basil-tint disabled:text-ink-2',
  secondary: 'border-2 border-ink bg-transparent text-ink disabled:opacity-40',
  pill: 'rounded-full bg-saffron text-ink disabled:opacity-40',
  danger: 'border-2 border-tomato bg-transparent text-tomato disabled:opacity-40',
} as const

export type ButtonVariant = keyof typeof VARIANTS

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
}

export function Button({ variant = 'primary', className, children, ...rest }: ButtonProps) {
  const shape = variant === 'pill' ? 'rounded-full' : 'rounded-[14px]'
  return (
    <button
      type="button"
      className={`flex min-h-[46px] items-center justify-center px-5 text-[15px] font-semibold ${shape} ${VARIANTS[variant]} ${className ?? ''}`}
      {...rest}
    >
      {children}
    </button>
  )
}
