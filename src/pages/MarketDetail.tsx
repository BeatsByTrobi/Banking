import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Star, TrendingDown, TrendingUp } from 'lucide-react'
import { DemoError, useBank } from '../store/BankContext'
import { useMarket } from '../store/Market'
import { money } from '../lib/format'
import { fetchChart, fetchQuotes, fxSymbol, price, RANGES, toEur, type ChartData, type RangeKey } from '../lib/market'
import { AreaChart } from '../components/Charts'
import { AmountField, Section, Segmented } from '../components/ui'
import { useToast } from '../components/Toast'
import { LiveStatus } from './Markets'

const STALE_MS = 20 * 60_000

function axisLabel(t: number, range: RangeKey) {
  const d = new Date(t)
  if (range === '1D') return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (range === '5D') return d.toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (range === '5Y') return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export default function MarketDetail() {
  const symbol = decodeURIComponent(useParams().symbol ?? '').toUpperCase()
  const { state, actions } = useBank()
  const { quotes, rates, track, remember } = useMarket()
  const toast = useToast()
  const [range, setRange] = useState<RangeKey>('1D')
  const [chart, setChart] = useState<ChartData | null>(null)
  const [error, setError] = useState<string>()
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [value, setValue] = useState('')
  const [orderError, setOrderError] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => track(symbol), [symbol, track])

  useEffect(() => {
    let alive = true
    const load = () =>
      fetchChart(symbol, range)
        .then((c) => {
          if (!alive) return
          setChart(c)
          setError(undefined)
          remember(symbol, { name: c.name, currency: c.currency, exchange: c.exchange })
        })
        .catch((e) => alive && setError(e.message))
    load()
    const t = range === '1D' ? window.setInterval(() => document.visibilityState === 'visible' && load(), 30_000) : undefined
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [symbol, range, remember])

  const live = quotes[symbol]
  const currency = chart?.currency ?? state.holdings.find((h) => h.symbol === symbol)?.currency ?? 'USD'
  const name = chart?.name ?? state.holdings.find((h) => h.symbol === symbol)?.name ?? symbol
  const current = live?.price ?? chart?.price ?? NaN
  const prevClose = live?.prevClose ?? chart?.prevClose ?? current
  const change = current - prevClose
  const changePct = prevClose ? (change / prevClose) * 100 : 0
  const lastTime = live?.time ?? chart?.time ?? 0
  const closed = lastTime > 0 && Date.now() - lastTime > STALE_MS
  const eurPerUnit = toEur(1, currency, rates)
  const holding = state.holdings.find((h) => h.symbol === symbol)
  const holdingValue = holding ? holding.quantity * current * eurPerUnit : 0
  const cash = state.accounts.find((a) => a.id === 'acc-eur')?.balance ?? 0
  const watching = state.watchlist.includes(symbol)

  const series = useMemo(() => {
    if (!chart) return []
    const pts = chart.points.map((p) => ({ label: axisLabel(p.t, range), value: p.v }))
    if (range === '1D' && live && pts.length) pts[pts.length - 1] = { ...pts[pts.length - 1], value: live.price }
    return pts
  }, [chart, range, live])

  const rangeChange = series.length > 1 ? series[series.length - 1].value - series[0].value : 0
  const amount = Number(value) || 0
  const shares = eurPerUnit > 0 && current > 0 ? amount / (current * eurPerUnit) : 0

  async function submit() {
    setOrderError(undefined)
    setBusy(true)
    try {
      // Fill at a freshly fetched price, not whatever was on screen.
      const fresh = await fetchChart(symbol, '1D')
      let perUnit = toEur(1, fresh.currency, rates)
      if (!Number.isFinite(perUnit)) {
        const fx = fxSymbol(fresh.currency)
        const q = fx ? (await fetchQuotes([fx]))[fx] : null
        perUnit = q ? toEur(1, fresh.currency, { ...rates, [fx!.slice(3, 6)]: q.price }) : NaN
      }
      actions.trade({ symbol, name: fresh.name, currency: fresh.currency, price: fresh.price, eurPerUnit: perUnit, eurAmount: side === 'buy' ? amount : -amount })
      toast(`${side === 'buy' ? 'Bought' : 'Sold'} ${(amount / (fresh.price * perUnit)).toFixed(4)} ${symbol} for ${money(amount)}`)
      setValue('')
    } catch (e) {
      setOrderError(e instanceof DemoError || e instanceof Error ? e.message : 'Order failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <Link to="/markets" className="link-btn">
        <ArrowLeft size={16} /> Markets
      </Link>

      <header className="page-head row">
        <div>
          <h1>{name}</h1>
          <p className="muted">
            {symbol}
            {chart?.exchange ? ` · ${chart.exchange}` : ''} · {currency}
          </p>
        </div>
        <button type="button" className={`btn ${watching ? '' : 'primary'}`} onClick={() => actions.toggleWatch(symbol)} aria-pressed={watching}>
          <Star size={16} fill={watching ? 'currentColor' : 'none'} /> {watching ? 'Watching' : 'Watch'}
        </button>
      </header>

      {error && !chart ? (
        <div className="notice">{error}</div>
      ) : (
        <div className="analytics-grid">
          <Section className="portfolio">
            <div className="portfolio-head">
              <div>
                <div className="portfolio-value">{price(current, currency)}</div>
                <span className={`delta ${change >= 0 ? 'good' : 'bad'}`}>
                  {change >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                  {change >= 0 ? '+' : '−'}
                  {price(Math.abs(change), currency)} ({changePct.toFixed(2)}%) today
                </span>
                {currency !== 'EUR' && Number.isFinite(eurPerUnit) && <small>≈ {money(current * eurPerUnit)} per share</small>}
              </div>
              <Segmented label="Time range" value={range} onChange={setRange} options={(Object.keys(RANGES) as RangeKey[]).map((r) => ({ value: r, label: r }))} />
            </div>
            {series.length > 1 ? (
              <AreaChart data={series} format={(v) => price(v, currency)} label={`${symbol} price, ${range}`} height={300} color={rangeChange >= 0 ? 'var(--accent)' : 'var(--negative)'} />
            ) : (
              <div className="chart-placeholder">{error ?? 'Loading chart…'}</div>
            )}
            <div className="detail-foot">
              <LiveStatus />
              {closed && <span className="muted small">Market closed · last trade {new Date(lastTime).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
            </div>
          </Section>

          <div className="col">
            <Section title="Trade">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!busy && amount > 0) submit()
                }}
              >
                <Segmented
                  label="Order side"
                  value={side}
                  onChange={(v) => {
                    setSide(v)
                    setOrderError(undefined)
                  }}
                  options={[
                    { value: 'buy', label: 'Buy' },
                    { value: 'sell', label: 'Sell' },
                  ]}
                />
                <AmountField value={value} onChange={setValue} currency="EUR" />
                <p className="muted small center">
                  ≈ {shares.toFixed(4)} shares at {price(current, currency)}
                </p>
                {side === 'sell' && holding && (
                  <div className="chips">
                    {[0.25, 0.5, 1].map((f) => (
                      <button key={f} type="button" className="chip-btn" onClick={() => setValue((Math.floor(holdingValue * f * 100) / 100).toString())}>
                        {f === 1 ? 'All' : `${f * 100}%`}
                      </button>
                    ))}
                  </div>
                )}
                <p className="muted small center">{side === 'buy' ? `${money(cash)} available in your Euro account` : holding ? `You hold ${money(holdingValue)}` : 'You don’t own this stock yet'}</p>
                {orderError && <p className="form-error">{orderError}</p>}
                <button className={`btn block ${side === 'buy' ? 'primary' : 'danger'}`} disabled={!amount || busy || (side === 'sell' && !holding)}>
                  {busy ? 'Placing order…' : `${side === 'buy' ? 'Buy' : 'Sell'} ${amount ? money(amount) : ''}`}
                </button>
                <p className="disclaimer">Fills at the live price{closed ? ' (last close while the market is shut)' : ''}. Pretend money, real prices.</p>
              </form>
            </Section>

            {holding && (
              <Section title="Your position">
                <dl className="detail-list">
                  <div>
                    <dt>Shares</dt>
                    <dd>{holding.quantity.toFixed(4)}</dd>
                  </div>
                  <div>
                    <dt>Value</dt>
                    <dd>{money(holdingValue)}</dd>
                  </div>
                  <div>
                    <dt>Average price</dt>
                    <dd>{price(holding.avgPrice, holding.currency)}</dd>
                  </div>
                  <div>
                    <dt>Return</dt>
                    <dd className={holdingValue - holding.costEur > -0.005 ? 'pos' : 'neg'}>
                      {money(Math.abs(holdingValue - holding.costEur) < 0.005 ? 0 : holdingValue - holding.costEur, 'EUR', { sign: true })} ·{' '}
                      {(Math.abs(holdingValue - holding.costEur) < 0.005 ? 0 : ((holdingValue - holding.costEur) / holding.costEur) * 100).toFixed(2)}%
                    </dd>
                  </div>
                </dl>
              </Section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
