const VARIANTS = {
  'set-meal': { label: 'SET MEAL', className: 'bg-basil-tint text-basil' },
  'try-it': { label: 'TRY-IT', className: 'bg-saffron-tint text-ink' },
  'ai-draft': { label: 'AI DRAFT', className: 'bg-saffron-tint text-ink' },
} as const

export type TagVariant = keyof typeof VARIANTS

interface TagProps {
  variant: TagVariant
  className?: string
}

export function Tag({ variant, className }: TagProps) {
  const { label, className: variantClassName } = VARIANTS[variant]
  return (
    <span
      className={`inline-flex items-center rounded-[8px] px-2 py-1 text-[11px] font-bold tracking-wide ${variantClassName} ${className ?? ''}`}
    >
      {label}
    </span>
  )
}
