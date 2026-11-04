import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Home, ArrowLeftRight, CreditCard, Dices, Fish, LifeBuoy, ScrollText, Inbox, Megaphone, Newspaper, PieChart, TrendingUp, User, Bell, Search, Lock, LogOut, Eye, EyeOff, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { useBank } from '../store/BankContext'
import { useSite } from '../store/Site'
import { useSync } from '../store/Sync'
import { IS_DEMO, MAIN_URL } from '../edition'
import { usePrefs } from '../store/Prefs'
import { relative } from '../lib/format'
import { Avatar } from './ui'

type NavItem = { to: string; label: string; icon: typeof Home; end?: boolean; mobile?: boolean; flag?: 'casinoEnabled' | 'marketsEnabled' | 'gamesEnabled' }
const NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/payments', label: 'Payments', icon: ArrowLeftRight },
  { to: '/cards', label: 'Cards', icon: CreditCard, mobile: false },
  { to: '/quests', label: 'Quests', icon: ScrollText },
  { to: '/games', label: 'Games', icon: Fish, flag: 'gamesEnabled' },
  { to: '/casino', label: 'Casino', icon: Dices, flag: 'casinoEnabled', mobile: false },
  { to: '/markets', label: 'Markets', icon: TrendingUp, flag: 'marketsEnabled' },
  { to: '/news', label: 'News', icon: Newspaper, mobile: false },
  { to: '/inbox', label: 'Inbox', icon: Inbox, mobile: false },
  { to: '/support', label: 'Support', icon: LifeBuoy, mobile: false },
  { to: '/analytics', label: 'Analytics', icon: PieChart, mobile: false },
]

function useNav() {
  const { settings } = useSite()
  return NAV.filter((n) => !n.flag || settings[n.flag])
}

export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark" aria-hidden />
      groat
      <span className="specimen">Larp Bank</span>
    </span>
  )
}

type BellItem = { id: string; title: string; body: string; date: string; read: boolean; link?: string | null; server: boolean; kind?: string }

function Notifications() {
  const { state, actions } = useBank()
  const sync = useSync()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    setOpen(false)
  }, [pathname])
  const items: BellItem[] = [
    ...sync.notifications.map((n) => ({ id: n.id, title: n.title, body: n.body, date: n.createdAt, read: n.read, link: n.link, server: true, kind: n.kind })),
    ...state.notifications.map((n) => ({ id: n.id, title: n.title, body: n.body, date: n.date, read: n.read, server: false })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  const unread = items.filter((n) => !n.read).length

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

  const markAll = () => {
    actions.markNotificationsRead()
    sync.markRead('all')
  }

  return (
    <div className="popover-wrap" ref={ref}>
      <button type="button" className="icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Bell size={18} />
        {unread > 0 && <span className="dot-badge">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="popover">
          <header>
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="link-btn" onClick={markAll}>
                Mark all read
              </button>
            )}
          </header>
          <ul>
            {items.length === 0 && <li className="muted">You’re all caught up</li>}
            {items.slice(0, 40).map((n) => (
              <li key={n.id} className={n.read ? '' : 'unread'}>
                <button
                  type="button"
                  className="notif"
                  onClick={() => {
                    if (n.server && !n.read) sync.markRead([n.id])
                    if (n.link) {
                      setOpen(false)
                      navigate(n.link)
                    }
                  }}
                >
                  {n.kind && n.kind !== 'notification' && <span className="notif-kind">{n.kind === 'news' ? 'News' : 'Newsletter'}</span>}
                  <strong>{n.title}</strong>
                  {n.body && <span>{n.body}</span>}
                  <small>{relative(n.date)}</small>
                </button>
              </li>
            ))}
          </ul>
          <footer>
            <Link to="/inbox" className="link-btn" onClick={() => setOpen(false)}>
              Open inbox
            </Link>
            <Link to="/support" className="link-btn" onClick={() => setOpen(false)}>
              Ask support
            </Link>
          </footer>
        </div>
      )}
    </div>
  )
}

/** Site-wide message set by the bank's admins. */
function Announcement() {
  const { settings } = useSite()
  const [hidden, setHidden] = useState<string | null>(null)
  const a = settings.announcement
  if (!a.active || !a.text || hidden === a.text) return null
  return (
    <div className="announcement" role="status">
      <Megaphone size={16} />
      <span>{a.text}</span>
      <button type="button" className="icon-btn sm" aria-label="Dismiss announcement" onClick={() => setHidden(a.text)}>
        <X size={16} />
      </button>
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
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search transactions" />
      </form>
      <div className="topbar-actions">
        <button type="button" className="icon-btn" onClick={() => setPref('hideBalances', !prefs.hideBalances)} aria-label={prefs.hideBalances ? 'Show balances' : 'Hide balances'} title={prefs.hideBalances ? 'Show balances' : 'Hide balances'}>
          {prefs.hideBalances ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <Notifications />
        <button type="button" className="icon-btn hide-mobile" onClick={lock} aria-label="Lock app" title="Lock app">
          <Lock size={18} />
        </button>
        <NavLink to="/profile" className="avatar-link" aria-label="Profile">
          <Avatar name={`${user?.firstName} ${user?.lastName}`} size={32} />
        </NavLink>
      </div>
    </header>
  )
}

export function AppLayout() {
  const nav = useNav()
  const { unreadTickets } = useSync()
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
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="nav-item">
              <Icon size={18} />
              {label}
              {to === '/support' && unreadTickets > 0 && <span className="nav-badge">{unreadTickets}</span>}
            </NavLink>
          ))}
          <NavLink to="/profile" className="nav-item">
            <User size={18} />
            Profile
          </NavLink>
        </nav>
        <div className="sidebar-foot">
          <p className="demo-note">Larp Bank money only exists in the game. It can’t be bought or cashed out</p>
          <div className="sidebar-user">
            <Avatar name={`${user?.firstName} ${user?.lastName}`} size={32} />
            <span>
              <strong>
                {user?.firstName} {user?.lastName}
              </strong>
              <small>{user?.plan}</small>
            </span>
            <button type="button" className="icon-btn sm" onClick={() => logout()} aria-label="Log out" title="Log out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main">
        <TopBar />
        {IS_DEMO && (
          <div className="announcement demo-ribbon" role="status">
            <span>
              You’re in the Groat demo. Sample data, kept on this device only.{' '}
              <a href={MAIN_URL} className="link-btn inline">
                Open a real account
              </a>
            </span>
          </div>
        )}
        <Announcement />
        <main className="content" id="content">
          <Outlet />
        </main>
        <footer className="app-foot">Groat is a Larp Bank, a banking app for live-action roleplay. It is not a real bank: no real accounts, cards, money or payments. Stock prices are real, the euros used to trade them are not.</footer>
      </div>
      <nav className="bottom-nav" aria-label="Main">
        {nav.filter((n) => n.mobile !== false).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
