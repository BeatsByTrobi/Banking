import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { DEMO_URL } from '../edition'
import { Passcode } from '../components/Passcode'
import { BankCard } from '../components/BankCard'
import { Logo } from '../components/Layout'
import { useSite } from '../store/Site'
import { money } from '../lib/format'

type Step = 'email' | 'passcode' | 'signup' | 'choose' | 'confirm'

export default function Login() {
  const { isAuthenticated, user, notice, login, signup } = useAuth()
  const { settings } = useSite()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [step, setStep] = useState<Step>(location.pathname === '/signup' ? 'signup' : 'email')
  const [email, setEmail] = useState('')
  const demoUrl = settings.demoUrl || DEMO_URL
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [chosen, setChosen] = useState('')
  const [error, setError] = useState<string>()

  if (isAuthenticated) return <Navigate to={user?.role === 'admin' ? '/admin' : from} replace />
  const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())

  const go = (s: Step) => {
    setError(undefined)
    setStep(s)
  }

  return (
    <div className="login">
      <section className="login-hero">
        <Logo />
        <div className="login-hero-copy">
          <h1>The bank for your larp</h1>
          <p>
            Every character starts with {money(settings.startingBalance).replace('.00', '')} and collects a {money(settings.uitkering).replace('.00', '')} Uitkering every day. Play the casino, trade real
            stocks at live prices, and follow news from the bank. The money only exists in the game.
          </p>
        </div>
        <div className="login-card" aria-hidden>
          <BankCard card={{ design: 'graphite', number: '4000 0012 3456 4821', expiry: '09/29', cvv: '000', frozen: false, label: 'Debit', kind: 'physical' }} holder="Your name" />
        </div>
      </section>

      <section className="login-panel">
        <div className="login-mobile-logo">
          <Logo />
        </div>
        <div className="login-box">
          {step === 'email' && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                if (!validEmail(email)) return setError('Enter a valid email address.')
                go('passcode')
              }}
            >
              <h2>Log in</h2>
              <p className="muted">Use the email you signed up with</p>
              {notice && <p className="form-error">{notice}</p>}
              <label className="field">
                <span>Email</span>
                <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus aria-invalid={!!error} />
              </label>
              {error && <p className="form-error">{error}</p>}
              <button className="btn primary block">Continue</button>
              <p className="switch-line">
                New here?{' '}
                <button type="button" className="link-btn inline" onClick={() => go('signup')}>
                  Create an account
                </button>
              </p>
              {demoUrl && (
                <p className="switch-line">
                  Just looking?{' '}
                  <a href={demoUrl} className="link-btn inline">
                    Try the demo
                  </a>
                </p>
              )}

            </form>
          )}

          {step === 'passcode' && (
            <div className="passcode-step">
              <button type="button" className="link-btn back" onClick={() => go('email')}>
                <ArrowLeft size={16} /> {email}
              </button>
              <h2>Enter passcode</h2>
              <p className="muted">4 digits</p>
              <Passcode
                error={error}
                onComplete={async (code) => {
                  const r = await login(email, code)
                  if (!r.ok) {
                    setError(r.error)
                    return false
                  }
                  navigate(from, { replace: true })
                  return true
                }}
              />
            </div>
          )}

          {step === 'signup' && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                if (!firstName.trim() || !lastName.trim()) return setError('Enter your first and last name.')
                if (!validEmail(email)) return setError('Enter a valid email address.')
                go('choose')
              }}
            >
              <button type="button" className="link-btn back" onClick={() => go('email')}>
                <ArrowLeft size={16} /> Log in instead
              </button>
              <h2>Create an account</h2>
              <p className="muted">Your character starts with {money(settings.startingBalance)} in Larp Bank money</p>
              {!settings.signupsOpen && <p className="form-error">Sign-ups are closed at the moment. Ask your game organisers.</p>}
              <div className="field-row">
                <label className="field">
                  <span>First name</span>
                  <input autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={30} autoFocus />
                </label>
                <label className="field">
                  <span>Last name</span>
                  <input autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={30} />
                </label>
              </div>
              <label className="field">
                <span>Email</span>
                <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </label>
              {error && <p className="form-error">{error}</p>}
              <button className="btn primary block">Continue</button>
            </form>
          )}

          {step === 'choose' && (
            <div className="passcode-step">
              <button type="button" className="link-btn back" onClick={() => go('signup')}>
                <ArrowLeft size={16} /> Back
              </button>
              <h2>Choose a passcode</h2>
              <p className="muted">4 digits you’ll use to log in. Don’t reuse a real PIN.</p>
              <Passcode
                error={error}
                onComplete={(code) => {
                  setChosen(code)
                  go('confirm')
                  return true
                }}
              />
            </div>
          )}

          {step === 'confirm' && (
            <div className="passcode-step">
              <button type="button" className="link-btn back" onClick={() => go('choose')}>
                <ArrowLeft size={16} /> Back
              </button>
              <h2>Confirm passcode</h2>
              <p className="muted">Enter the same 4 digits again</p>
              <Passcode
                error={error}
                onComplete={async (code) => {
                  if (code !== chosen) {
                    setError('Passcodes don’t match. Try again.')
                    return false
                  }
                  const r = await signup({ firstName, lastName, email, passcode: code })
                  if (!r.ok) {
                    // Problems with the details (e.g. email taken) are fixed on the first step.
                    setStep('signup')
                    setError(r.error)
                    return false
                  }
                  navigate('/', { replace: true })
                  return true
                }}
              />
            </div>
          )}
        </div>
        <p className="login-disclaimer">
          Groat is a Larp Bank for live-action roleplay. It is not a real bank and holds no real money. Never enter real banking details or a real PIN.{' '}
          <Link to="/welcome" className="link-btn inline">
            About Larp Bank
          </Link>
        </p>
      </section>
    </div>
  )
}
