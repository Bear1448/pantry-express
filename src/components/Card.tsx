import type { HTMLAttributes } from 'react'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  feature?: boolean
}

export function Card({ feature = false, className, children, ...rest }: CardProps) {
  const radius = feature ? 'rounded-[24px]' : 'rounded-[16px]'
  return (
    <div className={`bg-card ${radius} ${className ?? ''}`} {...rest}>
      {children}
    </div>
  )
}
