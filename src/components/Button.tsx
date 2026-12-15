import type { ButtonHTMLAttributes } from 'react'

const VARIANTS = {
  primary: 'bg-basil text-white',
  secondary: 'border-2 border-ink bg-transparent text-ink',
  pill: 'rounded-full bg-saffron text-ink',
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
      className={`flex min-h-[46px] items-center justify-center px-5 text-[15px] font-semibold disabled:opacity-40 ${shape} ${VARIANTS[variant]} ${className ?? ''}`}
      {...rest}
    >
      {children}
    </button>
  )
}
