import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { usePrefs } from '../store/Prefs'
import { storageKey } from '../store/BankContext'

/**
 * Client-side accounts for a pretend bank.
 *
 * Players sign up in this browser; accounts and balances live in localStorage
 * and never leave the device. Passcodes are stored as salted SHA-256 hashes.
 * This protects the routes for the game, it is not real banking security.
 */

export interface AppUser {
  id: string
  firstName: string
  lastName: string
  email: string
  handle: string
  plan: string
  isDemo: boolean
}

interface StoredUser {
  id: string
  firstName: string
  lastName: string
  email: string
  salt: string
  hash: string
  createdAt: string
}

export const DEMO_USER = {
  email: 'demo@example.com',
  passcode: '1234',
}

const DEMO: AppUser = { id: 'demo', firstName: 'Alex', lastName: 'Morgan', email: DEMO_USER.email, handle: '@alexmorgan', plan: 'Demo', isDemo: true }

const USERS_KEY = 'lumo-users'
const SESSION_KEY = 'lumo-session'
const MAX_ATTEMPTS = 5
const LOCKOUT_MS = 30_000

export type AuthResult = { ok: true } | { ok: false; error: string }

function readUsers(): StoredUser[] {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]')
  } catch {
    return []
  }
}

function writeUsers(users: StoredUser[]) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users))
  } catch {
    /* ignore */
  }
}

function toAppUser(u: StoredUser): AppUser {
  const handle = '@' + (u.firstName + u.lastName).toLowerCase().replace(/[^a-z0-9]/g, '')
  return { id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, handle, plan: 'Standard', isDemo: false }
}

async function hashPasscode(passcode: string, salt: string) {
  const data = new TextEncoder().encode(`${salt}:${passcode}`)
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data)
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Non-secure contexts (plain http on a LAN IP) have no SubtleCrypto: fall back to FNV-1a.
  let h = 0x811c9dc5
  for (const b of data) h = Math.imul(h ^ b, 0x01000193)
  return (h >>> 0).toString(16)
}

const normalise = (email: string) => email.trim().toLowerCase()
const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

function readSession(): { userId: string; locked: boolean } | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

interface AuthCtx {
  isAuthenticated: boolean
  isLocked: boolean
  user: AppUser | null
  lockedOutUntil: number
  checkEmail: (email: string) => AuthResult
  emailTaken: (email: string) => boolean
  login: (email: string, passcode: string) => Promise<AuthResult>
  signup: (data: { firstName: string; lastName: string; email: string; passcode: string }) => Promise<AuthResult>
  unlock: (passcode: string) => Promise<AuthResult>
  verifyPasscode: (passcode: string) => Promise<boolean>
  lock: () => void
  logout: () => void
  deleteAccount: () => void
}

const AuthContext = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const { prefs } = usePrefs()
  const [session, setSession] = useState(readSession)
  const [users, setUsers] = useState(readUsers)
  const [attempts, setAttempts] = useState(0)
  const [lockedOutUntil, setLockedOutUntil] = useState(0)

  useEffect(() => {
    try {
      if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
      else sessionStorage.removeItem(SESSION_KEY)
    } catch {
      /* ignore */
    }
  }, [session])

  const user = useMemo<AppUser | null>(() => {
    if (!session) return null
    if (session.userId === 'demo') return DEMO
    const u = users.find((x) => x.id === session.userId)
    return u ? toAppUser(u) : null
  }, [session, users])

  const findByEmail = useCallback((email: string) => users.find((u) => u.email === normalise(email)), [users])

  const guard = useCallback((): AuthResult | null => {
    if (Date.now() < lockedOutUntil) return { ok: false, error: `Too many attempts. Try again in ${Math.ceil((lockedOutUntil - Date.now()) / 1000)}s.` }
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

  const checkEmail = useCallback(
    (email: string): AuthResult => {
      const e = normalise(email)
      if (!validEmail(e)) return { ok: false, error: 'Enter a valid email address.' }
      if (e !== DEMO_USER.email && !findByEmail(e)) return { ok: false, error: 'No account with this email in this browser. Create one instead.' }
      return { ok: true }
    },
    [findByEmail],
  )

  const emailTaken = useCallback((email: string) => normalise(email) === DEMO_USER.email || !!findByEmail(email), [findByEmail])

  const matches = useCallback(
    async (userId: string, passcode: string) => {
      if (userId === 'demo') return passcode === DEMO_USER.passcode
      const u = users.find((x) => x.id === userId)
      return !!u && (await hashPasscode(passcode, u.salt)) === u.hash
    },
    [users],
  )

  const login = useCallback(
    async (email: string, passcode: string): Promise<AuthResult> => {
      const blocked = guard()
      if (blocked) return blocked
      const e = normalise(email)
      const id = e === DEMO_USER.email ? 'demo' : findByEmail(e)?.id
      if (!id) return { ok: false, error: 'No account with this email in this browser.' }
      if (!(await matches(id, passcode))) return fail('Incorrect passcode.')
      setAttempts(0)
      setSession({ userId: id, locked: false })
      return { ok: true }
    },
    [guard, findByEmail, matches, fail],
  )

  const signup = useCallback(
    async (data: { firstName: string; lastName: string; email: string; passcode: string }): Promise<AuthResult> => {
      const email = normalise(data.email)
      if (!data.firstName.trim() || !data.lastName.trim()) return { ok: false, error: 'Enter your first and last name.' }
      if (!validEmail(email)) return { ok: false, error: 'Enter a valid email address.' }
      if (email === DEMO_USER.email || findByEmail(email)) return { ok: false, error: 'An account with this email already exists in this browser.' }
      if (!/^\d{4}$/.test(data.passcode)) return { ok: false, error: 'Choose a 4-digit passcode.' }
      const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
      const stored: StoredUser = {
        id: `u-${Date.now().toString(36)}-${salt.slice(0, 6)}`,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email,
        salt,
        hash: await hashPasscode(data.passcode, salt),
        createdAt: new Date().toISOString(),
      }
      const next = [...readUsers(), stored]
      writeUsers(next)
      setUsers(next)
      setSession({ userId: stored.id, locked: false })
      return { ok: true }
    },
    [findByEmail],
  )

  const unlock = useCallback(
    async (passcode: string): Promise<AuthResult> => {
      const blocked = guard()
      if (blocked) return blocked
      if (!session || !(await matches(session.userId, passcode))) return fail('Incorrect passcode.')
      setAttempts(0)
      setSession((s) => (s ? { ...s, locked: false } : s))
      return { ok: true }
    },
    [guard, session, matches, fail],
  )

  const verifyPasscode = useCallback(async (p: string) => !!session && matches(session.userId, p), [session, matches])
  const lock = useCallback(() => setSession((s) => (s ? { ...s, locked: true } : s)), [])
  const logout = useCallback(() => setSession(null), [])

  const deleteAccount = useCallback(() => {
    if (!session || session.userId === 'demo') return
    const next = readUsers().filter((u) => u.id !== session.userId)
    writeUsers(next)
    setUsers(next)
    try {
      localStorage.removeItem(storageKey(session.userId))
    } catch {
      /* ignore */
    }
    setSession(null)
  }, [session])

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
        isAuthenticated: !!user,
        isLocked: !!session?.locked,
        user,
        lockedOutUntil,
        checkEmail,
        emailTaken,
        login,
        signup,
        unlock,
        verifyPasscode,
        lock,
        logout,
        deleteAccount,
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
