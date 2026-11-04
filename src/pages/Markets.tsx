import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, TrendingDown, TrendingUp, AlertTriangle, LineChart } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { useMarket } from '../store/Market'
import { money } from '../lib/format'
import { price, searchSymbols, type SearchResult } from '../lib/market'
import { Sparkline } from '../components/Charts'
import { Empty, Section } from '../components/ui'
import { LiveMarket } from '../components/LiveMarket'

export function LiveStatus() {
  const { status } = useMarket()
  if (status.kind === 'error')
    return (
      <span className="live-status error">
        <AlertTriangle size={16} /> {status.message}
      </span>
    )
  if (status.kind === 'loading') return <span className="live-status">Connecting to the market…</span>
  return (
    <span className="live-status live">
      <span className="live-dot" aria-hidden />
      Live prices · updated {new Date(status.updatedAt!).toLocaleTimeString('en-GB')}
    </span>
  )
}

function pct(a: number, b: number) {
  return b ? ((a - b) / b) * 100 : 0
}

function QuoteRow({ symbol }: { symbol: string }) {
  const { quotes, meta } = useMarket()
  const q = quotes[symbol]
  const m = meta[symbol]
  const change = q ? pct(q.price, q.prevClose) : 0
  return (
    <li>
      <Link to={`/markets/${encodeURIComponent(symbol)}`} className="quote-row">
        <span className="ticker">{symbol.replace(/\..*$/, '').slice(0, 5)}</span>
        <span className="holding-main">
          <strong>{m?.name ?? symbol}</strong>
          <small>{symbol}</small>
        </span>
        {q && q.closes.length > 2 ? <Sparkline values={q.closes} up={change >= 0} /> : <span className="sparkline-slot" />}
        <span className="holding-value">
          <strong>{q && m ? price(q.price, m.currency) : '—'}</strong>
          <small className={change >= 0 ? 'pos' : 'neg'}>{q ? `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(2)}%` : ''}</small>
        </span>
      </Link>
    </li>
  )
}

export default function MarketsPage() {
  const { state } = useBank()
  const { quotes, portfolio, holdingValueEur } = useMarket()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string>()

  useEffect(() => {
    if (!q.trim()) {
      setResults([])
      setSearchError(undefined)
      return
    }
    setSearching(true)
    const t = window.setTimeout(() => {
      searchSymbols(q)
        .then((r) => {
          setResults(r)
          setSearchError(r.length ? undefined : 'No stocks or ETFs match')
        })
        .catch((e) => setSearchError(e.message))
        .finally(() => setSearching(false))
    }, 300)
    return () => window.clearTimeout(t)
  }, [q])

  const cash = state.accounts.find((a) => a.id === 'acc-eur')?.balance ?? 0
  const dayPct = portfolio.value - portfolio.dayChange ? (portfolio.dayChange / (portfolio.value - portfolio.dayChange)) * 100 : 0
  const gainPct = portfolio.cost ? (portfolio.gain / portfolio.cost) * 100 : 0

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Markets</h1>
          <p className="muted">Real companies, real prices, pretend money</p>
        </div>
        <LiveStatus />
      </header>

      <Section className="portfolio">
        <LiveMarket height={260} />
      </Section>

      <div className="stat-tiles three">
        <div className="stat-tile">
          <small>Portfolio value</small>
          <span className="stat-value">{money(portfolio.value)}</span>
          <span className={`delta ${portfolio.dayChange >= 0 ? 'good' : 'bad'}`}>
            {portfolio.dayChange >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            {money(portfolio.dayChange, 'EUR', { sign: true })} ({dayPct.toFixed(2)}%) today
          </span>
        </div>
        <div className="stat-tile">
          <small>Total return</small>
          <span className="stat-value">{money(portfolio.gain, 'EUR', { sign: true })}</span>
          <span className="muted small">
            {gainPct >= 0 ? '+' : ''}
            {gainPct.toFixed(2)}% on {money(portfolio.cost)} invested
          </span>
        </div>
        <div className="stat-tile">
          <small>Cash to invest</small>
          <span className="stat-value">{money(cash)}</span>
          <span className="muted small">Euro account</span>
        </div>
      </div>

      <div className="two-col">
        <div className="col">
          <Section title="Your investments">
            {state.holdings.length ? (
              <ul className="holdings">
                {state.holdings.map((h) => {
                  const value = holdingValueEur(h)
                  const gain = value - h.costEur
                  const live = quotes[h.symbol]
                  return (
                    <li key={h.symbol}>
                      <Link to={`/markets/${encodeURIComponent(h.symbol)}`} className="quote-row">
                        <span className="ticker">{h.symbol.replace(/\..*$/, '').slice(0, 5)}</span>
                        <span className="holding-main">
                          <strong>{h.name}</strong>
                          <small>
                            {h.quantity.toFixed(h.quantity < 10 ? 4 : 2)} shares · {live ? price(live.price, h.currency) : price(h.avgPrice, h.currency)}
                          </small>
                        </span>
                        <span className="holding-value">
                          <strong>{Number.isFinite(value) ? money(value) : '—'}</strong>
                          <small className={gain > -0.005 ? 'pos' : 'neg'}>
                            {Number.isFinite(gain) ? `${money(gain, 'EUR', { sign: true })} · ${((gain / h.costEur) * 100).toFixed(1)}%` : ''}
                          </small>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <Empty icon={<LineChart size={24} />} title="No investments yet" body="Search for a company or pick one from the watchlist to buy your first shares." />
            )}
          </Section>
        </div>

        <div className="col side">
          <Section title="Find a stock">
            <label className="search inline">
              <Search size={18} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Company or ticker" aria-label="Search stocks" />
            </label>
            {q.trim() && (
              <ul className="search-results">
                {searching && !results.length && <li className="muted small">Searching…</li>}
                {searchError && !searching && <li className="muted small">{searchError}</li>}
                {results.map((r) => (
                  <li key={r.symbol}>
                    <button type="button" onClick={() => navigate(`/markets/${encodeURIComponent(r.symbol)}`)}>
                      <span className="ticker">{r.symbol.replace(/\..*$/, '').slice(0, 5)}</span>
                      <span className="holding-main">
                        <strong>{r.name}</strong>
                        <small>
                          {r.symbol} · {r.exchange} · {r.type}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Watchlist">
            {state.watchlist.length ? (
              <ul className="holdings">
                {state.watchlist.map((s) => (
                  <QuoteRow key={s} symbol={s} />
                ))}
              </ul>
            ) : (
              <p className="muted">Star a stock to follow it here</p>
            )}
          </Section>
        </div>
      </div>

      <p className="disclaimer left">
        Prices from Yahoo Finance, refreshed every 15 seconds while this page is open. Some exchanges are delayed by up to 15 minutes. Orders fill instantly at the latest price,
        also when the market is closed. Pretend money only, not investment advice.
      </p>
    </div>
  )
}
