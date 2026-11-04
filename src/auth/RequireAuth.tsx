import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { Passcode } from '../components/Passcode'
import { Avatar } from '../components/ui'
import { BankProvider, forfeitOpenBet, loadLocal, saveLocal } from '../store/BankContext'
import { SyncProvider } from '../store/Sync'
import { api, ApiError, type SiteSettings } from '../lib/api'
import { STATE_VERSION } from '../data/seed'
import { IS_DEMO } from '../edition'
import type { BankState } from '../data/types'
import { MarketProvider } from '../store/Market'
import { createFreshState, createSeedState } from '../data/seed'

/**
 * Route guard for the player app. Visitors who aren't signed in see the landing
 * page; admins go to their dashboard; a locked session shows the passcode screen.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { ready, isAuthenticated, isLocked, user } = useAuth()
  const location = useLocation()
  if (!ready) return <Splash />
  if (!isAuthenticated) return <Navigate to={!IS_DEMO && location.pathname === '/' ? '/welcome' : '/login'} replace state={{ from: location.pathname + location.search }} />
  if (user!.role === 'admin') return <Navigate to="/admin" replace />
  if (isLocked) return <LockScreen />
  return (
    <BankLoader key={user!.id}>
      <MarketProvider>
        <SyncProvider>{children}</SyncProvider>
      </MarketProvider>
    </BankLoader>
  )
}

export function Splash({ message = 'Opening your account…' }: { message?: string }) {
  return (
    <div className="lock-screen">
      <p className="muted">{message}</p>
    </div>
  )
}

/** Loads the player's bank: from the server for real players, from this browser for the demo. */
function BankLoader({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const [initial, setInitial] = useState<BankState | null>(null)
  const [error, setError] = useState<string>()
  const pending = useRef<BankState | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const flush = useCallback((keepalive = false) => {
    window.clearTimeout(timer.current)
    const state = pending.current
    if (!state) return
    pending.current = null
    api('PUT', '/bank', { state }, { keepalive }).catch(() => {
      // Keep it for the next attempt.
      pending.current ??= state
    })
  }, [])

  const persist = useCallback(
    (state: BankState) => {
      if (user!.isDemo) return saveLocal('demo', state)
      pending.current = state
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => flush(), 800)
    },
    [user, flush],
  )

  useEffect(() => {
    if (user!.isDemo) {
      setInitial(loadLocal('demo', createSeedState))
      return
    }
    api<{ state: BankState | null; settings: SiteSettings }>('GET', '/bank')
      .then(({ state, settings }) => {
        if (state && state.version === STATE_VERSION) return setInitial(forfeitOpenBet(state))
        const fresh = createFreshState(new Date(), settings.startingBalance)
        setInitial(fresh)
        pending.current = fresh
        flush()
      })
      .catch((e) => {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) logout(e.message)
        else setError(e.message)
      })
  }, [user, flush, logout])

  // Save on the way out.
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush(true)
    const onLeave = () => flush(true)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onLeave)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onLeave)
      flush(true)
    }
  }, [flush])

  if (error) return <Splash message={error} />
  if (!initial) return <Splash />
  return (
    <BankProvider initial={initial} persist={persist} fresh={user!.isDemo ? createSeedState : () => createFreshState()}>
      {children}
    </BankProvider>
  )
}

function LockScreen() {
  const { user, unlock, logout } = useAuth()
  const [error, setError] = useState<string>()
  return (
    <div className="lock-screen">
      <div className="lock-card">
        <Avatar name={`${user?.firstName} ${user?.lastName}`} size={64} />
        <h1>Groat is locked</h1>
        <p className="muted">Enter the passcode for {user?.email}</p>
        <Passcode
          error={error}
          onComplete={async (code) => {
            const r = await unlock(code)
            if (!r.ok) setError(r.error)
            return r.ok
          }}
        />
        {user?.isDemo && (
          <p className="hint">
            Demo passcode <span className="keycap">1234</span>
          </p>
        )}
        <button type="button" className="link-btn" onClick={() => logout()}>
          Log out instead
        </button>
      </div>
    </div>
  )
}
