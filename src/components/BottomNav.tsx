import { NavLink } from 'react-router'
import { BowlIcon, CalendarIcon, ChatBubbleIcon, ChecklistIcon, JarIcon } from './icons'

const tabs = [
  { to: '/week', label: 'This Week', Icon: CalendarIcon, pill: 'bg-saffron' },
  { to: '/list', label: 'List', Icon: ChecklistIcon, pill: 'bg-lime' },
  { to: '/recipes', label: 'Recipes', Icon: BowlIcon, pill: 'bg-coral' },
  { to: '/pantry', label: 'Pantry', Icon: JarIcon, pill: 'bg-sky' },
  { to: '/ask', label: 'Ask', Icon: ChatBubbleIcon, pill: 'bg-lilac' },
]

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 h-[76px] border-t border-line bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="flex h-full">
        {tabs.map(({ to, label, Icon, pill }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex h-full min-h-11 flex-col items-center justify-center gap-1 text-xs ${
                  isActive ? 'font-extrabold text-ink' : 'font-medium text-ink-2'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-[30px] w-[52px] items-center justify-center rounded-full ${isActive ? pill : ''}`}
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
