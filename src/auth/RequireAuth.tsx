import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { Passcode } from '../components/Passcode'
import { Avatar } from '../components/ui'
import { BankProvider, forfeitOpenBet, loadLocal, saveLocal, type BankControl } from '../store/BankContext'
import { BankRemoteContext } from '../store/BankRemote'
import { useToast } from '../components/Toast'
import { SyncProvider } from '../store/Sync'
import { api, ApiError, type SiteSettings } from '../lib/api'
import { STATE_VERSION } from '../data/seed'
import { IS_DEMO } from '../edition'
import type { BankState } from '../data/types'
import { createFreshState, createSeedState, migrateState } from '../data/seed'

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
      <SyncProvider>{children}</SyncProvider>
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
  const toast = useToast()
  const [initial, setInitial] = useState<BankState | null>(null)
  const [error, setError] = useState<string>()
  const pending = useRef<BankState | null>(null)
  const timer = useRef<number | undefined>(undefined)
  // The server revision this window's state is based on, and whether a save is on its way.
  const rev = useRef(0)
  const saving = useRef(false)
  const reloading = useRef(false)
  const control = useRef<BankControl | null>(null)
  const channel = useRef<BroadcastChannel | null>(null)
  const flushRef = useRef<(keepalive?: boolean) => void>(() => {})

  /** Swap in the state saved on the server, dropping what this window hasn't saved yet. */
  const reload = useCallback(async (notice?: string) => {
    if (reloading.current) return
    reloading.current = true
    try {
      const { state, rev: r } = await api<{ state: BankState | null; rev: number }>('GET', '/bank')
      if (!state || state.version !== STATE_VERSION) return
      window.clearTimeout(timer.current)
      pending.current = null
      rev.current = r
      control.current?.replace(migrateState(state))
      if (notice) toast(notice)
    } catch {
      /* the next sync tries again */
    } finally {
      reloading.current = false
    }
  }, [toast])

  // One save at a time, each based on the revision the last one returned.
  const flush = useCallback(
    (keepalive = false) => {
      window.clearTimeout(timer.current)
      const state = pending.current
      if (!state || (saving.current && !keepalive)) return
      pending.current = null
      saving.current = true
      let retryIn = 800
      api<{ rev: number }>('PUT', '/bank', { state, rev: rev.current }, { keepalive })
        .then((r) => {
          rev.current = r.rev
          channel.current?.postMessage(r.rev)
        })
        .catch((e) => {
          if (e instanceof ApiError && e.status === 409) {
            pending.current = null
            return reload('Your account changed in another window. This is the latest; your last change here wasn’t saved.')
          }
          if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return logout(e.message)
          // Keep it for the next attempt.
          pending.current ??= state
          retryIn = 5000
        })
        .finally(() => {
          saving.current = false
          if (pending.current) timer.current = window.setTimeout(() => flushRef.current(), retryIn)
        })
    },
    [reload, logout],
  )
  useEffect(() => {
    flushRef.current = flush
  }, [flush])

  const persist = useCallback(
    (state: BankState) => {
      if (user!.isDemo) return saveLocal('demo', state)
      pending.current = state
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => flush(), 800)
    },
    [user, flush],
  )

  /** Another window saved: load its state, unless this one has changes of its own on the way. */
  const seen = useCallback(
    (r: number) => {
      if (r > rev.current && !pending.current && !saving.current) reload()
    },
    [reload],
  )
  const remote = useMemo(() => ({ seen }), [seen])

  useEffect(() => {
    if (user!.isDemo) {
      setInitial(loadLocal('demo', createSeedState))
      return
    }
    api<{ state: BankState | null; rev: number; settings: SiteSettings }>('GET', '/bank')
      .then(({ state, rev: r, settings }) => {
        rev.current = r ?? 0
        if (state && state.version === STATE_VERSION) {
          const loaded = forfeitOpenBet(migrateState(state))
          setInitial(loaded)
          // Save a forfeited bet right away, so the next load doesn't book it again.
          if (state.activeBet) {
            pending.current = loaded
            flush()
          }
          return
        }
        if (state && state.version > STATE_VERSION) return setError('A newer version of Trick is out. Reload the page to continue.')
        // No account yet, or one from an older version (the server keeps a copy of it).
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

  // Windows of the same player tell each other when they saved.
  useEffect(() => {
    if (user!.isDemo || typeof BroadcastChannel === 'undefined') return
    const c = new BroadcastChannel(`trick-bank:${user!.id}`)
    c.onmessage = (e) => typeof e.data === 'number' && seen(e.data)
    channel.current = c
    return () => {
      channel.current = null
      c.close()
    }
  }, [user, seen])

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
    <BankRemoteContext.Provider value={remote}>
      <BankProvider initial={initial} persist={persist} control={control} fresh={user!.isDemo ? createSeedState : () => createFreshState()}>
        {children}
      </BankProvider>
    </BankRemoteContext.Provider>
  )
}

function LockScreen() {
  const { user, unlock, logout } = useAuth()
  const [error, setError] = useState<string>()
  return (
    <div className="lock-screen">
      <div className="lock-card">
        <Avatar name={`${user?.firstName} ${user?.lastName}`} size={64} />
        <h1>Trick is locked</h1>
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
