// Inline stroke icons, no icon library. Same viewBox and stroke weight throughout.
interface IconProps {
  className?: string
}

const common = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

export function WeekIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="16" rx="2" />
      <path d="M3 9.5h18" />
      <path d="M8 2.5v4M16 2.5v4" />
    </svg>
  )
}

export function ListIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4 6l.01.01M4 12l.01.01M4 18l.01.01" strokeWidth={2.5} />
    </svg>
  )
}

export function RecipesIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3Z" />
      <path d="M5 17a3 3 0 0 1 3-3h11" />
    </svg>
  )
}

export function PantryIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M12 3v18" />
      <path d="M9.5 11h.01M14.5 11h.01" strokeWidth={2.5} />
    </svg>
  )
}

export function AskIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M4 5h16v11H9l-4 4V5Z" />
      <path d="M12 14v-.5c0-.9.55-1.3 1.1-1.75.5-.4.9-.8.9-1.45a2 2 0 1 0-4 0" />
      <path d="M12 16.5h.01" strokeWidth={2.5} />
    </svg>
  )
}

export function BackArrowIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </svg>
  )
}

export function DeleteKeyIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M8.5 6h10.5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H8.5a1 1 0 0 1-.78-.375L3 12l4.72-5.625A1 1 0 0 1 8.5 6Z" />
      <path d="M12 10l5 4M17 10l-5 4" />
    </svg>
  )
}

export function GearIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 13a7.4 7.4 0 0 0 0-2l2-1.3-2-3.4-2.3.8a7.6 7.6 0 0 0-1.7-1l-.4-2.4h-4l-.4 2.4a7.6 7.6 0 0 0-1.7 1l-2.3-.8-2 3.4 2 1.3a7.4 7.4 0 0 0 0 2l-2 1.3 2 3.4 2.3-.8a7.6 7.6 0 0 0 1.7 1l.4 2.4h4l.4-2.4a7.6 7.6 0 0 0 1.7-1l2.3.8 2-3.4Z" />
    </svg>
  )
}
