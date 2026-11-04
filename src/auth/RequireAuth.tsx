import { useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { Passcode } from '../components/Passcode'
import { Avatar } from '../components/ui'
import { BankProvider } from '../store/BankContext'
import { MarketProvider } from '../store/Market'
import { createFreshState, createSeedState } from '../data/seed'

/** Route guard: unauthenticated visitors go to /login; a locked session shows the passcode screen. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLocked, user } = useAuth()
  const location = useLocation()
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (isLocked) return <LockScreen />
  return (
    <BankProvider key={user!.id} userId={user!.id} fresh={user!.isDemo ? createSeedState : createFreshState}>
      <MarketProvider>{children}</MarketProvider>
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
        <h1>Lumo is locked</h1>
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
        <button type="button" className="link-btn" onClick={logout}>
          Log out instead
        </button>
      </div>
    </div>
  )
}
