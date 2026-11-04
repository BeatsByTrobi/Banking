import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { DEMO_USER, useAuth } from '../auth/AuthContext'
import { Passcode } from '../components/Passcode'
import { BankCard } from '../components/BankCard'
import { Logo } from '../components/Layout'

export default function Login() {
  const { isAuthenticated, checkEmail, login, lockedOutUntil } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [step, setStep] = useState<'email' | 'passcode'>('email')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()

  if (isAuthenticated) return <Navigate to={from} replace />

  return (
    <div className="login">
      <section className="login-hero">
        <Logo />
        <div className="login-hero-copy">
          <h1>A bank account to try, with pretend money</h1>
          <p>Balances, cards, payments, budgets and investing in a working demo. Every euro in here is fictional.</p>
        </div>
        <div className="login-card" aria-hidden>
          <BankCard card={{ design: 'graphite', number: '4000 0012 3456 4821', expiry: '09/29', cvv: '000', frozen: false, label: 'Original', kind: 'physical' }} holder="Alex Morgan" />
        </div>
      </section>

      <section className="login-panel">
        <div className="login-mobile-logo">
          <Logo />
        </div>
        <div className="login-box">
          {step === 'email' ? (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                const r = checkEmail(email)
                if (!r.ok) return setError(r.error)
                setError(undefined)
                setStep('passcode')
              }}
            >
              <h2>Log in</h2>
              <p className="muted">Use the email of your demo account</p>
              <label className="field">
                <span>Email</span>
                <input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus aria-invalid={!!error} />
              </label>
              {error && <p className="form-error">{error}</p>}
              <button className="btn primary block">Continue</button>

              <div className="demo-creds">
                <div>
                  <strong>Demo account</strong>
                  <span>
                    <code>{DEMO_USER.email}</code> · passcode <code>{DEMO_USER.passcode}</code>
                  </span>
                </div>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    setEmail(DEMO_USER.email)
                    setError(undefined)
                    setStep('passcode')
                  }}
                >
                  Use demo
                </button>
              </div>
            </form>
          ) : (
            <div className="passcode-step">
              <button type="button" className="link-btn back" onClick={() => setStep('email')}>
                <ArrowLeft size={16} /> {email}
              </button>
              <h2>Enter passcode</h2>
              <p className="muted">4 digits</p>
              <Passcode
                error={error}
                disabled={Date.now() < lockedOutUntil}
                onComplete={(code) => {
                  const r = login(email, code)
                  if (!r.ok) {
                    setError(r.error)
                    return false
                  }
                  navigate(from, { replace: true })
                  return true
                }}
              />
              <p className="hint">
                Demo passcode <span className="keycap">{DEMO_USER.passcode}</span>
              </p>
            </div>
          )}
        </div>
        <p className="login-disclaimer">
          Lumo is a fictional bank made for a UI/UX demonstration. It holds no real money and is not affiliated with any real bank. Never enter real banking credentials here — only the demo account above works, and nothing leaves your browser.
        </p>
      </section>
    </div>
  )
}
