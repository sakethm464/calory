import { Link, NavLink } from 'react-router-dom'
import { Icon, type IconName } from './ui'

function Tab({ to, label, icon }: { to: string; label: string; icon: IconName }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex w-20 flex-col items-center gap-1 text-[11px] ${isActive ? 'font-semibold text-pink' : 'text-text-mute'}`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`flex h-8 w-10 items-center justify-center rounded-[10px] ${isActive ? 'bg-tint' : ''}`}>
            <Icon name={icon} />
          </span>
          {label}
        </>
      )}
    </NavLink>
  )
}

export function TabBar() {
  return (
    <nav className="mx-[22px] flex shrink-0 items-start justify-around border-t border-border pt-2 pb-[max(env(safe-area-inset-bottom),10px)]">
      <Tab to="/history" label="History" icon="history" />
      <Link to="/photo" className="flex w-20 flex-col items-center gap-1 text-[11px] text-text-mute">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-pink text-white">
          <Icon name="plus" strokeWidth={2.2} />
        </span>
        Add
      </Link>
      <Tab to="/settings" label="Profile" icon="profile" />
    </nav>
  )
}
