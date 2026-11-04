import { useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from './AuthContext'
import { Passcode } from '../components/Passcode'
import { Avatar } from '../components/ui'

/** Route guard: unauthenticated visitors go to /login; a locked session shows the passcode screen. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLocked } = useAuth()
  const location = useLocation()
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (isLocked) return <LockScreen />
  return <>{children}</>
}

function LockScreen() {
  const { user, unlock, logout } = useAuth()
  const [error, setError] = useState<string>()
  return (
    <div className="lock-screen">
      <div className="lock-card">
        <Avatar name={`${user?.firstName} ${user?.lastName}`} color="linear-gradient(135deg,#7b61ff,#19c2c9)" size={64} />
        <h1>Welcome back, {user?.firstName}</h1>
        <p className="muted">Lumo locked after inactivity. Enter your passcode to continue.</p>
        <Passcode
          error={error}
          onComplete={(code) => {
            const r = unlock(code)
            if (!r.ok) setError(r.error)
            return r.ok
          }}
        />
        <p className="hint">Demo passcode: 1234</p>
        <button type="button" className="link-btn" onClick={logout}>
          <LogOut size={15} /> Log out instead
        </button>
      </div>
    </div>
  )
}
