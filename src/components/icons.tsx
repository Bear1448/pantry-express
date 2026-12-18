// Inline stroke icons, no icon library. Same viewBox and stroke weight throughout.
interface IconProps {
  className?: string
}

const common = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="16" rx="2" />
      <path d="M3 9.5h18" />
      <path d="M8 2.5v4M16 2.5v4" />
    </svg>
  )
}

export function ChecklistIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M9 6h12M9 12h12M9 18h12" />
      <path d="M3.5 6.5l1 1 2-2M3.5 12.5l1 1 2-2M3.5 18.5l1 1 2-2" />
    </svg>
  )
}

export function BowlIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M3.5 12h17a7.5 7.5 0 0 1-7.5 7.5h-2A7.5 7.5 0 0 1 3.5 12Z" />
      <path d="M8 9.5c0-2.5 1.8-4.5 4-4.5s4 2 4 4.5" />
      <path d="M12 2.5v2.5" />
    </svg>
  )
}

export function JarIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <rect x="6" y="3" width="12" height="3.5" rx="1" />
      <path d="M7.5 6.5h9l1 3.5v9.5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V10Z" />
      <path d="M8 13h8" />
    </svg>
  )
}

export function ChatBubbleIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M4 5h16v11H9l-4 4V5Z" />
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

export function BackIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </svg>
  )
}

export function PlusIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function MinusIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M5 12h14" />
    </svg>
  )
}

// rotate-180 gives the down arrow, same as ThumbsUpIcon's two states
export function ChevronUpIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M5 15l7-7 7 7" />
    </svg>
  )
}

export function XIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function CheckIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  )
}

export function ThumbsUpIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M7 11v9H4.5a1.5 1.5 0 0 1-1.5-1.5V12.5A1.5 1.5 0 0 1 4.5 11H7Z" />
      <path d="M7 11l4.5-7.5a2 2 0 0 1 2.3.9c.3.6.3 1.3 0 1.9L12.5 9H18a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 16.8 20H9a2 2 0 0 1-2-2v-7Z" />
    </svg>
  )
}

export function SparkleIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
      <path d="M12 7c0 3-2 5-5 5 3 0 5 2 5 5 0-3 2-5 5-5-3 0-5-2-5-5Z" />
    </svg>
  )
}

export function PeopleIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 6a3 3 0 0 1 0 5.8M18 19.5a5 5 0 0 0-3.2-4.7" />
    </svg>
  )
}

export function CrossedDishIcon({ className }: IconProps) {
  return (
    <svg {...common} className={className} aria-hidden="true">
      <path d="M3.5 12h17a7.5 7.5 0 0 1-7.5 7.5h-2A7.5 7.5 0 0 1 3.5 12Z" />
      <path d="M8 9.5c0-2.5 1.8-4.5 4-4.5s4 2 4 4.5" />
      <path d="M12 2.5v2.5" />
      <path d="M4 20L20 4" />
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
