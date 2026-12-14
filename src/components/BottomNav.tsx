import { NavLink } from 'react-router'
import { AskIcon, ListIcon, PantryIcon, RecipesIcon, WeekIcon } from './icons'

const tabs = [
  { to: '/week', label: 'This Week', Icon: WeekIcon },
  { to: '/list', label: 'List', Icon: ListIcon },
  { to: '/recipes', label: 'Recipes', Icon: RecipesIcon },
  { to: '/pantry', label: 'Pantry', Icon: PantryIcon },
  { to: '/ask', label: 'Ask', Icon: AskIcon },
]

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-cream pb-[env(safe-area-inset-bottom)]">
      <ul className="flex">
        {tabs.map(({ to, label, Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex min-h-[56px] flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-medium ${
                  isActive ? 'text-basil' : 'text-ink/60'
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
