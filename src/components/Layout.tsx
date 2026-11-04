import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Home, ArrowLeftRight, CreditCard, PieChart, TrendingUp, User, Bell, Search, Lock, LogOut, Eye, EyeOff, FlaskConical } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { useBank } from '../store/BankContext'
import { usePrefs } from '../store/Prefs'
import { relative } from '../lib/format'
import { Avatar } from './ui'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/payments', label: 'Payments', icon: ArrowLeftRight },
  { to: '/cards', label: 'Cards', icon: CreditCard },
  { to: '/analytics', label: 'Analytics', icon: PieChart },
  { to: '/invest', label: 'Invest', icon: TrendingUp },
]

export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark">L</span>
      lumo
      <span className="demo-pill">DEMO</span>
    </span>
  )
}

function Notifications() {
  const { state, actions } = useBank()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const unread = state.notifications.filter((n) => !n.read).length

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="popover-wrap" ref={ref}>
      <button type="button" className="icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Bell size={20} />
        {unread > 0 && <span className="dot-badge">{unread}</span>}
      </button>
      {open && (
        <div className="popover">
          <header>
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="link-btn" onClick={actions.markNotificationsRead}>
                Mark all read
              </button>
            )}
          </header>
          <ul>
            {state.notifications.length === 0 && <li className="muted">You’re all caught up.</li>}
            {state.notifications.map((n) => (
              <li key={n.id} className={n.read ? '' : 'unread'}>
                <strong>{n.title}</strong>
                <span>{n.body}</span>
                <small>{relative(n.date)}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function TopBar() {
  const { user, lock } = useAuth()
  const { prefs, setPref } = usePrefs()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  return (
    <header className="topbar">
      <div className="topbar-mobile-logo">
        <Logo />
      </div>
      <form
        className="search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          navigate(`/transactions?q=${encodeURIComponent(q)}`)
        }}
      >
        <Search size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search transactions" aria-label="Search transactions" />
      </form>
      <div className="topbar-actions">
        <button type="button" className="icon-btn" onClick={() => setPref('hideBalances', !prefs.hideBalances)} aria-label={prefs.hideBalances ? 'Show balances' : 'Hide balances'} title={prefs.hideBalances ? 'Show balances' : 'Hide balances'}>
          {prefs.hideBalances ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
        <Notifications />
        <button type="button" className="icon-btn hide-mobile" onClick={lock} aria-label="Lock app" title="Lock app">
          <Lock size={20} />
        </button>
        <NavLink to="/profile" className="avatar-link" aria-label="Profile">
          <Avatar name={`${user?.firstName} ${user?.lastName}`} color="linear-gradient(135deg,#7b61ff,#19c2c9)" size={36} />
        </NavLink>
      </div>
    </header>
  )
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="shell">
      <aside className="sidebar">
        <Logo />
        <nav aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="nav-item">
              <Icon size={20} />
              {label}
            </NavLink>
          ))}
          <NavLink to="/profile" className="nav-item">
            <User size={20} />
            Profile
          </NavLink>
        </nav>
        <div className="sidebar-foot">
          <div className="demo-note">
            <FlaskConical size={16} />
            <span>
              <strong>Demo environment</strong>
              Fictional money. Nothing here is real.
            </span>
          </div>
          <div className="sidebar-user">
            <Avatar name={`${user?.firstName} ${user?.lastName}`} color="linear-gradient(135deg,#7b61ff,#19c2c9)" size={34} />
            <span>
              <strong>
                {user?.firstName} {user?.lastName}
              </strong>
              <small>{user?.plan}</small>
            </span>
            <button type="button" className="icon-btn sm" onClick={logout} aria-label="Log out" title="Log out">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main">
        <TopBar />
        <main className="content" id="content">
          <Outlet />
        </main>
        <footer className="app-foot">Lumo is a fictional bank built as a UI/UX showcase. No real accounts, cards, money or payments.</footer>
      </div>
      <nav className="bottom-nav" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon size={22} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
