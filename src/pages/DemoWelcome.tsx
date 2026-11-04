import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { DEMO_USER, useAuth } from '../auth/AuthContext'
import { Logo } from '../components/Layout'
import { BankCard } from '../components/BankCard'
import { MAIN_URL } from '../edition'

/** Entry screen of the demo site (demo.groat.wtf). */
export default function DemoWelcome() {
  const { isAuthenticated, login } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  if (isAuthenticated) return <Navigate to="/" replace />
  return (
    <div className="login">
      <section className="login-hero">
        <Logo />
        <div className="login-hero-copy">
          <h1>Look around a Larp Bank</h1>
          <p>This is the Groat demo: a full account filled with sample characters, payments, cards, quests and investments. Play with anything. Nothing here touches the real bank.</p>
        </div>
        <div className="login-card" aria-hidden>
          <BankCard card={{ design: 'graphite', number: '4000 0012 3456 4821', expiry: '09/29', cvv: '000', frozen: false, label: 'Debit', kind: 'physical' }} holder="Alex Morgan" />
        </div>
      </section>
      <section className="login-panel">
        <div className="login-mobile-logo">
          <Logo />
        </div>
        <div className="login-box">
          <h2>Groat demo</h2>
          <p className="muted">A sandbox that lives in this browser only</p>
          <button
            type="button"
            className="btn primary block demo-enter"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await login(DEMO_USER.email, DEMO_USER.passcode)
              navigate('/', { replace: true })
            }}
          >
            Enter the demo
          </button>
          <p className="switch-line">
            The lock screen passcode is <span className="keycap">{DEMO_USER.passcode}</span>
          </p>
          <p className="switch-line">
            Ready for the real thing?{' '}
            <a href={MAIN_URL} className="link-btn inline">
              Open a Groat account
            </a>
          </p>
        </div>
        <p className="login-disclaimer">The demo can’t send messages to the bank, open support tickets or receive news. Its data stays on this device and can be reset from Profile.</p>
      </section>
    </div>
  )
}
