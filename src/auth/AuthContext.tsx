import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePrefs } from '../store/Prefs'

/**
 * Client-side, demo-only authentication.
 *
 * There is no server and nothing typed here ever leaves the browser. The only
 * accepted login is the published demo account below — this protects the
 * routes for the sake of the UX showcase, it is not real security.
 */
export const DEMO_USER = {
  email: 'demo@example.com',
  passcode: '1234',
  firstName: 'Alex',
  lastName: 'Morgan',
  handle: '@alexmorgan',
  phone: '+00 000 000 0000',
  plan: 'Demo Premium',
}

const SESSION_KEY = 'lumo-demo-session'
const MAX_ATTEMPTS = 5
const LOCKOUT_MS = 30_000

export type AuthResult = { ok: true } | { ok: false; error: string }

interface AuthCtx {
  isAuthenticated: boolean
  isLocked: boolean
  user: typeof DEMO_USER | null
  lockedOutUntil: number
  checkEmail: (email: string) => AuthResult
  login: (email: string, passcode: string) => AuthResult
  unlock: (passcode: string) => AuthResult
  verifyPasscode: (passcode: string) => boolean
  lock: () => void
  logout: () => void
}

const AuthContext = createContext<AuthCtx | null>(null)

function readSession(): { email: string; locked: boolean } | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeSession(v: { email: string; locked: boolean } | null) {
  try {
    if (v) sessionStorage.setItem(SESSION_KEY, JSON.stringify(v))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { prefs } = usePrefs()
  const [session, setSession] = useState(readSession)
  const [attempts, setAttempts] = useState(0)
  const [lockedOutUntil, setLockedOutUntil] = useState(0)

  useEffect(() => {
    writeSession(session)
  }, [session])

  const guard = useCallback((): AuthResult | null => {
    if (Date.now() < lockedOutUntil) {
      return { ok: false, error: `Too many attempts. Try again in ${Math.ceil((lockedOutUntil - Date.now()) / 1000)}s.` }
    }
    return null
  }, [lockedOutUntil])

  const fail = useCallback(
    (message: string): AuthResult => {
      const next = attempts + 1
      if (next >= MAX_ATTEMPTS) {
        setAttempts(0)
        setLockedOutUntil(Date.now() + LOCKOUT_MS)
        return { ok: false, error: 'Too many attempts. Passcode entry is paused for 30 seconds.' }
      }
      setAttempts(next)
      return { ok: false, error: `${message} ${MAX_ATTEMPTS - next} attempt${MAX_ATTEMPTS - next === 1 ? '' : 's'} left.` }
    },
    [attempts],
  )

  const checkEmail = useCallback((email: string): AuthResult => {
    const e = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { ok: false, error: 'Enter a valid email address.' }
    if (e !== DEMO_USER.email) return { ok: false, error: `This is a demo — sign in with ${DEMO_USER.email}.` }
    return { ok: true }
  }, [])

  const login = useCallback(
    (email: string, passcode: string): AuthResult => {
      const blocked = guard()
      if (blocked) return blocked
      const emailOk = checkEmail(email)
      if (!emailOk.ok) return emailOk
      if (passcode !== DEMO_USER.passcode) return fail('Incorrect passcode.')
      setAttempts(0)
      setSession({ email: DEMO_USER.email, locked: false })
      return { ok: true }
    },
    [checkEmail, fail, guard],
  )

  const unlock = useCallback(
    (passcode: string): AuthResult => {
      const blocked = guard()
      if (blocked) return blocked
      if (passcode !== DEMO_USER.passcode) return fail('Incorrect passcode.')
      setAttempts(0)
      setSession((s) => (s ? { ...s, locked: false } : s))
      return { ok: true }
    },
    [fail, guard],
  )

  const verifyPasscode = useCallback((p: string) => p === DEMO_USER.passcode, [])
  const lock = useCallback(() => setSession((s) => (s ? { ...s, locked: true } : s)), [])
  const logout = useCallback(() => setSession(null), [])

  // Auto-lock after a period of inactivity.
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!session || session.locked || !prefs.autoLock) return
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
  }, [session, prefs.autoLock, lock])

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: !!session,
        isLocked: !!session?.locked,
        user: session ? DEMO_USER : null,
        lockedOutUntil,
        checkEmail,
        login,
        unlock,
        verifyPasscode,
        lock,
        logout,
      }}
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
