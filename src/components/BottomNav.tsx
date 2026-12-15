import { NavLink } from 'react-router'
import { BowlIcon, CalendarIcon, ChatBubbleIcon, ChecklistIcon, JarIcon } from './icons'

const tabs = [
  { to: '/week', label: 'This Week', Icon: CalendarIcon },
  { to: '/list', label: 'List', Icon: ChecklistIcon },
  { to: '/recipes', label: 'Recipes', Icon: BowlIcon },
  { to: '/pantry', label: 'Pantry', Icon: JarIcon },
  { to: '/ask', label: 'Ask', Icon: ChatBubbleIcon },
]

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 h-[76px] border-t border-line bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="flex h-full">
        {tabs.map(({ to, label, Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex h-full min-h-11 flex-col items-center justify-center gap-1 text-xs ${
                  isActive ? 'font-semibold text-basil' : 'font-medium text-ink-2'
                }`
              }
            >
              <Icon className="h-6 w-6" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
