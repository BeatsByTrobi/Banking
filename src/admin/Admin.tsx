import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ExternalLink, LayoutDashboard, LayoutTemplate, LifeBuoy, LogOut, Mail, Newspaper, Settings, Users } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import type { SiteSettings } from '../lib/api'
import { money, relative } from '../lib/format'
import { Logo } from '../components/Layout'
import { LiveMarket } from '../components/LiveMarket'
import { Avatar, Section, Toggle } from '../components/ui'
import { useToast } from '../components/Toast'
import { useSite } from '../store/Site'
import { Splash } from '../auth/RequireAuth'

/* ----------------------------------------------------------------- data hook */

export function useAdminData<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string>()
  const reload = useCallback(() => {
    api<T>('GET', path)
      .then((d) => (setData(d), setError(undefined)))
      .catch((e) => setError(e.message))
  }, [path])
  useEffect(() => {
    reload()
  }, [reload])
  return { data, error, reload, setData }
}

/* -------------------------------------------------------------- guard/layout */

export function AdminGuard({ children }: { children: ReactNode }) {
  const { ready, user } = useAuth()
  const location = useLocation()
  if (!ready) return <Splash message="Opening the dashboard…" />
  if (!user || user.role !== 'admin') return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Players', icon: Users },
  { to: '/admin/support', label: 'Support', icon: LifeBuoy },
  { to: '/admin/news', label: 'News', icon: Newspaper },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/newsletters', label: 'Newsletters', icon: Mail },
  { to: '/admin/landing', label: 'Landing page', icon: LayoutTemplate },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

export function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [tickets, setTickets] = useState(0)
  useEffect(() => {
    const load = () => api<{ tickets: number }>('GET', '/admin/badges').then((b) => setTickets(b.tickets)).catch(() => {})
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 20_000)
    return () => window.clearInterval(t)
  }, [])
  return (
    <div className="shell admin">
      <aside className="sidebar">
        <Logo />
        <span className="admin-tag">Admin dashboard</span>
        <nav aria-label="Admin">
          {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="nav-item">
              <Icon size={18} />
              {label}
              {to === '/admin/support' && tickets > 0 && <span className="nav-badge">{tickets}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <Link to="/welcome" className="nav-item" target="_blank">
            <ExternalLink size={18} /> View site
          </Link>
          <div className="sidebar-user">
            <Avatar name={`${user?.firstName} ${user?.lastName}`} size={32} />
            <span>
              <strong>{user?.email}</strong>
              <small>Administrator</small>
            </span>
            <button
              type="button"
              className="icon-btn sm"
              aria-label="Log out"
              onClick={() => {
                logout()
                navigate('/admin/login')
              }}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="admin-topbar">
          <Logo />
          <Link to="/welcome" className="icon-btn" aria-label="View site" target="_blank">
            <ExternalLink size={18} />
          </Link>
          <button
            type="button"
            className="icon-btn"
            aria-label="Log out"
            onClick={() => {
              logout()
              navigate('/admin/login')
            }}
          >
            <LogOut size={18} />
          </button>
        </header>
        <nav className="admin-mobile-nav" aria-label="Admin">
          {ADMIN_NAV.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end}>
              {label}
            </NavLink>
          ))}
        </nav>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export function AdminLogin() {
  const { adminLogin, user } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  if (user?.role === 'admin') return <Navigate to="/admin" replace />
  return (
    <div className="lock-screen">
      <form
        className="admin-login"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          const r = await adminLogin(email, password)
          setBusy(false)
          if (!r.ok) return setError(r.error)
          navigate('/admin', { replace: true })
        }}
      >
        <Logo />
        <h1>Admin dashboard</h1>
        <p className="muted">For the people running the Larp Bank</p>
        {user && <p className="notice">You’re signed in as a player. Signing in here switches to the admin account.</p>}
        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn primary block" disabled={busy || !email || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="muted small">
          The first admin account is printed in the server log when it starts. Reset a password with <code>npm run admin:password</code>.
        </p>
        <Link to="/welcome" className="link-btn">
          Back to the site
        </Link>
      </form>
    </div>
  )
}

/* ------------------------------------------------------------------ overview */

interface Overview {
  players: number
  active24h: number
  newThisWeek: number
  suspended: number
  moneySupply: number
  casinoNet: number
  newsPublished: number
  notificationsSent: number
  openTickets: number
  recentPlayers: { id: string; firstName: string; lastName: string; email: string; createdAt: string; balance: number | null }[]
  audit: { at: string; admin: string; action: string; detail: string }[]
}

export function AdminOverview() {
  const { data, error } = useAdminData<Overview>('/admin/overview')
  return (
    <div className="page">
      <header className="page-head">
        <h1>Overview</h1>
        <p className="muted">The state of the Larp Bank right now</p>
      </header>
      {error && <div className="notice">{error}</div>}
      <div className="stat-tiles">
        <div className="stat-tile">
          <small>Players</small>
          <span className="stat-value">{data?.players ?? '—'}</span>
          <span className="muted small">{data ? `${data.newThisWeek} new this week · ${data.suspended} suspended` : ''}</span>
        </div>
        <div className="stat-tile">
          <small>Active in the last 24h</small>
          <span className="stat-value">{data?.active24h ?? '—'}</span>
          <span className="muted small">
            <Link to="/admin/support">{data ? `${data.openTickets} open support ${data.openTickets === 1 ? 'ticket' : 'tickets'}` : ''}</Link>
          </span>
        </div>
        <div className="stat-tile">
          <small>Money in circulation</small>
          <span className="stat-value">{data ? money(data.moneySupply) : '—'}</span>
          <span className="muted small">Sum of all euro balances</span>
        </div>
        <div className="stat-tile">
          <small>Casino result for players</small>
          <span className={`stat-value ${data && data.casinoNet < 0 ? 'neg' : data && data.casinoNet > 0 ? 'pos' : ''}`}>{data ? money(data.casinoNet, 'EUR', { sign: true }) : '—'}</span>
          <span className="muted small">All time, all players</span>
        </div>
      </div>

      <div className="analytics-grid">
        <Section title="Live market">
          <LiveMarket height={260} />
        </Section>
        <div className="col">
          <Section
            title="Newest players"
            action={
              <Link to="/admin/users" className="link-btn">
                All players
              </Link>
            }
          >
            {data?.recentPlayers.length ? (
              <ul className="admin-list">
                {data.recentPlayers.map((p) => (
                  <li key={p.id}>
                    <Link to={`/admin/users?open=${p.id}`}>
                      <Avatar name={`${p.firstName} ${p.lastName}`} size={32} />
                      <span>
                        <strong>
                          {p.firstName} {p.lastName}
                        </strong>
                        <small>joined {relative(p.createdAt)}</small>
                      </span>
                      <span className="mono">{p.balance === null ? '—' : money(p.balance)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No players yet. Share the site so people can sign up.</p>
            )}
          </Section>
          <Section title="Recent admin activity">
            {data?.audit.length ? (
              <ul className="audit">
                {data.audit.map((a, i) => (
                  <li key={i}>
                    <span className="mono">{a.action}</span>
                    <span>{a.detail}</span>
                    <small>
                      {a.admin} · {relative(a.at)}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Nothing yet</p>
            )}
          </Section>
        </div>
      </div>
      <p className="muted small">
        Published articles: {data?.newsPublished ?? '—'} · Notifications sent: {data?.notificationsSent ?? '—'}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ settings */

export function AdminSettings() {
  const { data, setData, error } = useAdminData<SiteSettings>('/admin/settings')
  const site = useSite()
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '' })
  const [pwError, setPwError] = useState<string>()

  if (!data) return <div className="page">{error ? <div className="notice">{error}</div> : <p className="muted">Loading…</p>}</div>
  const set = <K extends keyof SiteSettings>(k: K, v: SiteSettings[K]) => setData({ ...data, [k]: v })

  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>Settings</h1>
        <p className="muted">Rules of the game for every player</p>
      </header>
      <form
        className="col"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          try {
            setData(await api<SiteSettings>('PUT', '/admin/settings', data))
            site.refresh()
            toast('Settings saved')
          } catch (err) {
            toast((err as Error).message, 'error')
          } finally {
            setSaving(false)
          }
        }}
      >
        <Section title="Money">
          <div className="field-row">
            <label className="field">
              <span>Daily Uitkering (€)</span>
              <input inputMode="decimal" value={data.uitkering} onChange={(e) => set('uitkering', Number(e.target.value.replace(',', '.')) || 0)} />
            </label>
            <label className="field">
              <span>Starting balance for new players (€)</span>
              <input inputMode="decimal" value={data.startingBalance} onChange={(e) => set('startingBalance', Number(e.target.value.replace(',', '.')) || 0)} />
            </label>
          </div>
          <p className="muted small">The Uitkering change applies from the next daily payout. Existing balances aren’t touched.</p>
        </Section>
        <Section title="Features">
          <div className="setting-row">
            <span>
              <strong>Casino</strong>
              <small>Blackjack, slots and roulette</small>
            </span>
            <Toggle checked={data.casinoEnabled} label="Casino open" onChange={(v) => set('casinoEnabled', v)} />
          </div>
          <div className="setting-row">
            <span>
              <strong>Markets</strong>
              <small>Trading real stocks with Larp Bank money</small>
            </span>
            <Toggle checked={data.marketsEnabled} label="Markets open" onChange={(v) => set('marketsEnabled', v)} />
          </div>
          <div className="setting-row">
            <span>
              <strong>Minigames</strong>
              <small>Fishing and the shooting range</small>
            </span>
            <Toggle checked={data.gamesEnabled} label="Games open" onChange={(v) => set('gamesEnabled', v)} />
          </div>
          <div className="setting-row">
            <span>
              <strong>Sign-ups</strong>
              <small>Let new players open an account</small>
            </span>
            <Toggle checked={data.signupsOpen} label="Sign-ups open" onChange={(v) => set('signupsOpen', v)} />
          </div>
        </Section>
        <Section title="Demo">
          <label className="field">
            <span>Demo website address</span>
            <input value={data.demoUrl} maxLength={200} onChange={(e) => set('demoUrl', e.target.value)} placeholder="https://demo.groat.wtf" />
          </label>
          <p className="muted small">The demo runs as a separate site. The landing page’s “Try the demo” button links here; leave empty to hide it.</p>
        </Section>
        <Section title="Announcement banner">
          <div className="setting-row">
            <span>
              <strong>Show a banner to every player</strong>
              <small>Appears above every page in the app</small>
            </span>
            <Toggle checked={data.announcement.active} label="Show announcement" onChange={(v) => set('announcement', { ...data.announcement, active: v })} />
          </div>
          <label className="field">
            <span>Text</span>
            <input value={data.announcement.text} maxLength={240} onChange={(e) => set('announcement', { ...data.announcement, text: e.target.value })} placeholder="The market crashes at midnight. Act accordingly." />
          </label>
        </Section>
        <button className="btn primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </form>

      <Section title="Your password">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              await api('PUT', '/admin/password', pw)
              setPw({ current: '', next: '' })
              setPwError(undefined)
              toast('Password changed')
            } catch (err) {
              setPwError((err as Error).message)
            }
          }}
        >
          <div className="field-row">
            <label className="field">
              <span>Current password</span>
              <input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            </label>
            <label className="field">
              <span>New password</span>
              <input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            </label>
          </div>
          {pwError && <p className="form-error">{pwError}</p>}
          <button className="btn" disabled={!pw.current || pw.next.length < 10}>
            Change password
          </button>
        </form>
      </Section>
    </div>
  )
}
