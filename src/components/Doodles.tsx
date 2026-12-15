import type { ReactElement } from 'react'
import type { Tab } from './TabHeader'

// Original line doodles for tab header bands, one set per tab so each tab feels
// different. Decorative only: 30% opacity, stroke art, no fill, aria-hidden.
interface DoodlesProps {
  tab: Tab
  className?: string
}

function LeafDoodle(): ReactElement {
  return (
    <>
      <path d="M118 18c-26 0-47 21-47 47 26 0 47-21 47-47Z" />
      <path d="M80 60c9-13 18-25 30-36" />
      <circle cx="30" cy="96" r="3" />
      <circle cx="43" cy="109" r="2" />
    </>
  )
}

function CarrotDoodle(): ReactElement {
  return (
    <>
      <path d="M70 30h40l-20 95Z" />
      <path d="M90 30c-6-10-16-15-27-13M90 30c6-10 16-15 27-13M90 30V13" />
      <path d="M84 112l-7 11M96 112l7 11" />
      <circle cx="30" cy="110" r="3" />
    </>
  )
}

function LemonDoodle(): ReactElement {
  return (
    <>
      <circle cx="115" cy="45" r="24" />
      <path d="M115 21v48M91 45h48M99 29l32 32M131 29l-32 32" />
      <circle cx="35" cy="102" r="3" />
    </>
  )
}

function JarDoodle(): ReactElement {
  return (
    <>
      <rect x="95" y="16" width="28" height="9" rx="2" />
      <path d="M97 25h24l4 11v46a7 7 0 0 1-7 7h-18a7 7 0 0 1-7-7V36Z" />
      <path d="M99 54h24" />
      <circle cx="40" cy="106" r="3" />
    </>
  )
}

function DotsDoodle(): ReactElement {
  return (
    <>
      <circle cx="120" cy="30" r="4" />
      <circle cx="141" cy="54" r="6" />
      <circle cx="105" cy="60" r="3" />
      <circle cx="130" cy="86" r="5" />
      <circle cx="40" cy="106" r="3" />
    </>
  )
}

const SETS: Record<Tab, () => ReactElement> = {
  week: LeafDoodle,
  list: CarrotDoodle,
  recipes: LemonDoodle,
  pantry: JarDoodle,
  ask: DotsDoodle,
  settings: DotsDoodle,
}

export function Doodles({ tab, className }: DoodlesProps) {
  const Shapes = SETS[tab]
  // lilac at the same 30% reads as almost nothing against ink, so settings gets more
  const style = tab === 'settings' ? 'text-lilac opacity-45' : 'text-ink opacity-30'
  return (
    <svg
      viewBox="0 0 160 140"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`${style} ${className ?? ''}`}
    >
      <Shapes />
    </svg>
  )
}
