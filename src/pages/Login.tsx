import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ShieldCheck, Sparkles, Info } from 'lucide-react'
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
      <section className="login-hero" aria-hidden>
        <Logo />
        <div className="login-hero-copy">
          <h1>
            One app for
            <br />
            all things money.
          </h1>
          <p>A design showcase of a modern banking dashboard — balances, cards, payments, analytics and investing, all with pretend money.</p>
        </div>
        <div className="login-cards">
          <BankCard card={{ design: 'aurora', number: '4000 0012 3456 4821', expiry: '09/29', cvv: '000', frozen: false, label: 'Original', kind: 'physical' }} holder="Alex Morgan" />
          <BankCard card={{ design: 'midnight', number: '4000 0098 7654 3310', expiry: '03/28', cvv: '000', frozen: false, label: 'Online', kind: 'virtual' }} holder="Alex Morgan" />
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
              <h2>Log in to Lumo</h2>
              <p className="muted">Enter the email linked to your demo account.</p>
              <label className="field">
                <span>Email</span>
                <input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus aria-invalid={!!error} />
              </label>
              {error && <p className="form-error">{error}</p>}
              <button className="btn primary block">Continue</button>

              <div className="demo-creds">
                <Sparkles size={18} />
                <div>
                  <strong>Demo account</strong>
                  <span>
                    Email <code>{DEMO_USER.email}</code> · Passcode <code>{DEMO_USER.passcode}</code>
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
              <p className="muted">Use the 4-digit demo passcode.</p>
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
                <ShieldCheck size={14} /> Demo passcode: {DEMO_USER.passcode}
              </p>
            </div>
          )}
        </div>
        <p className="login-disclaimer">
          <Info size={14} />
          Lumo is a fictional bank made for a UI/UX demonstration. It holds no real money and is not affiliated with any real bank. Never enter real banking credentials here — only the demo account above works, and nothing leaves your browser.
        </p>
      </section>
    </div>
  )
}
