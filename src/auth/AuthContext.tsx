import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePrefs } from '../store/Prefs'
import { api, ApiError, getToken, setToken, type ServerUser } from '../lib/api'
import { IS_DEMO } from '../edition'

/**
 * Accounts live on the Larp Bank server: players sign in with email + 4-digit
 * passcode, admins with email + password. The demo account is a local sandbox
 * that never touches the server.
 */

export interface AppUser {
  id: string
  firstName: string
  lastName: string
  email: string
  handle: string
  plan: string
  isDemo: boolean
  role: 'player' | 'admin'
}

export const DEMO_USER = { email: 'demo@example.com', passcode: '1234' }

const DEMO: AppUser = { id: 'demo', firstName: 'Alex', lastName: 'Morgan', email: DEMO_USER.email, handle: '@alexmorgan', plan: 'Demo', isDemo: true, role: 'player' }
const DEMO_KEY = 'larp-demo-session'
const LOCK_KEY = 'larp-locked'

export type AuthResult = { ok: true } | { ok: false; error: string }

const fromServer = (u: ServerUser): AppUser => ({ id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, handle: u.handle, plan: u.role === 'admin' ? 'Admin' : 'Player', isDemo: false, role: u.role })
const errorOf = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong')

function readFlag(key: string) {
  try {
    return sessionStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
function writeFlag(key: string, on: boolean) {
  try {
    if (on) sessionStorage.setItem(key, '1')
    else sessionStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

interface AuthCtx {
  ready: boolean
  isAuthenticated: boolean
  isLocked: boolean
  user: AppUser | null
  notice: string | null
  login: (email: string, passcode: string) => Promise<AuthResult>
  adminLogin: (email: string, password: string) => Promise<AuthResult>
  signup: (data: { firstName: string; lastName: string; email: string; passcode: string }) => Promise<AuthResult>
  unlock: (passcode: string) => Promise<AuthResult>
  verifyPasscode: (passcode: string) => Promise<boolean>
  lock: () => void
  logout: (notice?: string) => void
  deleteAccount: () => Promise<void>
}

const AuthContext = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const { prefs } = usePrefs()
  const [user, setUser] = useState<AppUser | null>(() => (IS_DEMO && readFlag(DEMO_KEY) ? DEMO : null))
  const [ready, setReady] = useState(() => IS_DEMO || !getToken())
  const [locked, setLocked] = useState(() => readFlag(LOCK_KEY))
  const [notice, setNotice] = useState<string | null>(null)

  // Restore a server session.
  useEffect(() => {
    if (IS_DEMO || readFlag(DEMO_KEY) || !getToken()) return
    api<{ user: ServerUser }>('GET', '/me')
      .then(({ user }) => setUser(fromServer(user)))
      .catch((e) => {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) setToken(null)
        if (e instanceof ApiError && e.status === 403) setNotice(e.message)
      })
      .finally(() => setReady(true))
  }, [])

  useEffect(() => {
    writeFlag(LOCK_KEY, locked)
  }, [locked])

  const login = useCallback(async (email: string, passcode: string): Promise<AuthResult> => {
    // The demo edition is a closed sandbox: only the demo account exists there,
    // and the main edition never accepts it.
    if (IS_DEMO) {
      if (passcode !== DEMO_USER.passcode) return { ok: false, error: 'Incorrect passcode. The demo passcode is 1234.' }
      writeFlag(DEMO_KEY, true)
      setUser(DEMO)
      setLocked(false)
      return { ok: true }
    }
    try {
      const res = await api<{ token: string; user: ServerUser }>('POST', '/auth/login', { email, secret: passcode })
      setToken(res.token)
      setUser(fromServer(res.user))
      setLocked(false)
      setNotice(null)
      return { ok: true }
    } catch (e) {
      return { ok: false, error: errorOf(e) }
    }
  }, [])

  const adminLogin = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const res = await api<{ token: string; user: ServerUser }>('POST', '/auth/login', { email, secret: password, admin: true })
      writeFlag(DEMO_KEY, false)
      setToken(res.token)
      setUser(fromServer(res.user))
      setLocked(false)
      return { ok: true }
    } catch (e) {
      return { ok: false, error: errorOf(e) }
    }
  }, [])

  const signup = useCallback(async (data: { firstName: string; lastName: string; email: string; passcode: string }): Promise<AuthResult> => {
    try {
      const res = await api<{ token: string; user: ServerUser }>('POST', '/auth/signup', data)
      writeFlag(DEMO_KEY, false)
      setToken(res.token)
      setUser(fromServer(res.user))
      setLocked(false)
      return { ok: true }
    } catch (e) {
      return { ok: false, error: errorOf(e) }
    }
  }, [])

  const verifyPasscode = useCallback(
    async (p: string) => {
      if (!user) return false
      if (user.isDemo) return p === DEMO_USER.passcode
      try {
        await api('POST', '/auth/verify', { secret: p })
        return true
      } catch {
        return false
      }
    },
    [user],
  )

  const unlock = useCallback(
    async (passcode: string): Promise<AuthResult> => {
      if (!user) return { ok: false, error: 'Signed out' }
      if (user.isDemo) {
        if (passcode !== DEMO_USER.passcode) return { ok: false, error: 'Incorrect passcode.' }
      } else {
        try {
          await api('POST', '/auth/verify', { secret: passcode })
        } catch (e) {
          return { ok: false, error: errorOf(e) }
        }
      }
      setLocked(false)
      return { ok: true }
    },
    [user],
  )

  const lock = useCallback(() => setLocked(true), [])

  const logout = useCallback((message?: string) => {
    if (getToken()) api('POST', '/auth/logout').catch(() => {})
    setToken(null)
    writeFlag(DEMO_KEY, false)
    setLocked(false)
    setUser(null)
    setNotice(message ?? null)
  }, [])

  const deleteAccount = useCallback(async () => {
    if (!user || user.isDemo) return
    await api('DELETE', '/me')
    setToken(null)
    setUser(null)
  }, [user])

  // Auto-lock after inactivity (players only).
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!user || user.role === 'admin' || locked || !prefs.autoLock) return
    const reset = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(lock, prefs.autoLock * 60_000)
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'pointermove'] as const
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    reset()
    return () => {
      window.clearTimeout(timer.current)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [user, locked, prefs.autoLock, lock])

  return (
    <AuthContext.Provider
      value={{ ready, isAuthenticated: !!user, isLocked: locked && !!user, user, notice, login, adminLogin, signup, unlock, verifyPasscode, lock, logout, deleteAccount }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
