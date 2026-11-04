import { useEffect, type MouseEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { useSite } from '../store/Site'
import { DEMO_URL } from '../edition'
import { useAuth } from '../auth/AuthContext'
import { Logo } from '../components/Layout'
import { BankCard } from '../components/BankCard'
import { LiveMarket } from '../components/LiveMarket'
import { ICONS } from '../components/icons'
import { money } from '../lib/format'
import { NewsCards, useNews } from './News'
import { DEFAULT_LANDING } from '../lib/landing'
import type { IconKey } from '../data/types'

/** Public home of the Larp Bank. Copy comes from the admin CMS (Landing page). */
export default function Landing() {
  const { settings, landing, refresh } = useSite()
  // Always show the latest CMS content when the page opens.
  useEffect(() => {
    refresh()
  }, [refresh])
  const { user } = useAuth()
  const content = landing ?? DEFAULT_LANDING
  const { items: news } = useNews(3)
  if (user?.role === 'admin') return <Navigate to="/admin" replace />

  return (
    <div className="landing">
      <header className="landing-nav">
        <Logo />
        <nav aria-label="Sections">
          <a href="#features" onClick={(e) => scrollTo(e, 'features')}>
            Features
          </a>
          <a href="#markets" onClick={(e) => scrollTo(e, 'markets')}>
            Markets
          </a>
          <a href="#news" onClick={(e) => scrollTo(e, 'news')}>
            News
          </a>
          <a href="#faq" onClick={(e) => scrollTo(e, 'faq')}>
            FAQ
          </a>
        </nav>
        <div className="landing-nav-actions">
          {user ? (
            <Link to="/" className="btn primary small">
              Open the app
            </Link>
          ) : (
            <>
              <Link to="/login" className="link-btn">
                Log in
              </Link>
              <Link to="/signup" className="btn primary small">
                {content.ctaPrimary}
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-copy">
          <h1>{content.heroTitle}</h1>
          <p>{content.heroSubtitle}</p>
          <div className="landing-ctas">
            <Link to={user ? '/' : '/signup'} className="btn primary">
              {user ? 'Open the app' : content.ctaPrimary} <ArrowRight size={16} />
            </Link>
            {!user && content.ctaSecondary && (settings.demoUrl || DEMO_URL) && (
              <a href={settings.demoUrl || DEMO_URL} className="btn">
                {content.ctaSecondary}
              </a>
            )}
          </div>
          <dl className="landing-facts">
            <div>
              <dt>Starting balance</dt>
              <dd>{money(settings.startingBalance)}</dd>
            </div>
            <div>
              <dt>Daily Uitkering</dt>
              <dd>{money(settings.uitkering)}</dd>
            </div>
            <div>
              <dt>Real money involved</dt>
              <dd>None</dd>
            </div>
          </dl>
        </div>
        <div className="landing-visual" aria-hidden>
          <div className="preview">
            <div className="preview-top">
              <span className="muted small">Euro account</span>
              <span className="specimen">Larp Bank</span>
            </div>
            <div className="preview-balance">
              {money(settings.startingBalance + settings.uitkering * 3).replace(/\.\d+$/, '')}
              <small>.00</small>
            </div>
            <ul className="preview-rows">
              <li>
                <span>Uitkering</span>
                <span className="pos">+{money(settings.uitkering)}</span>
              </li>
              <li>
                <span>Blackjack · You win</span>
                <span className="pos">+€50.00</span>
              </li>
              <li>
                <span>Bought ASML.AS</span>
                <span>−€120.00</span>
              </li>
            </ul>
            <div className="preview-card">
              <BankCard card={{ design: 'graphite', number: '4000 0012 3456 4821', expiry: '09/29', cvv: '000', frozen: false, label: 'Debit', kind: 'physical' }} holder="Your character" />
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="landing-section">
        <h2>Everything a character needs from a bank</h2>
        <div className="feature-grid">
          {content.features.map((f) => {
            const Icon = ICONS[(f.icon as IconKey) in ICONS ? (f.icon as IconKey) : 'wallet']
            return (
              <article key={f.title} className="feature">
                <span className="icon-well">
                  <Icon size={18} />
                </span>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </article>
            )
          })}
        </div>
      </section>

      <section id="markets" className="landing-section">
        <div className="landing-split">
          <div>
            <h2>The market is real. The money isn’t.</h2>
            <p className="muted">Players trade real companies at live prices with their Larp Bank euros. This graph is the actual market, updating as you watch.</p>
          </div>
          <div className="panel">
            <LiveMarket height={220} compact />
          </div>
        </div>
      </section>

      <section id="news" className="landing-section">
        <h2>News from the bank</h2>
        {news === null ? <p className="muted">Loading…</p> : news.length ? <NewsCards items={news} base="/welcome/news" /> : <p className="muted">No news yet. Check back soon.</p>}
      </section>

      {content.faq.length > 0 && (
        <section id="faq" className="landing-section">
          <h2>Questions</h2>
          <div className="faq">
            {content.faq.map((f) => (
              <details key={f.q}>
                <summary>
                  {f.q}
                  <ChevronDown size={16} />
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      <footer className="landing-foot">
        <p>
          Groat is a Larp Bank, a banking app for live-action roleplay. It is not a real bank and holds no real money. Market data comes from Yahoo Finance and is used for a game.
        </p>
        <Link to="/admin/login" className="link-btn">
          Bank staff
        </Link>
      </footer>
    </div>
  )
}

function scrollTo(e: MouseEvent, id: string) {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
