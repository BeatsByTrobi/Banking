import { useMemo, useState } from 'react'
import { TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { money, number } from '../lib/format'
import { AreaChart, Sparkline } from '../components/Charts'
import { Section, Segmented } from '../components/ui'
import { TradeModal } from '../components/Flows'
import type { Holding } from '../data/types'

const RANGES = { '1W': 7, '1M': 30, '3M': 90, '1Y': 365 } as const
type Range = keyof typeof RANGES

export default function InvestPage() {
  const { state, totalEur } = useBank()
  const [range, setRange] = useState<Range>('1M')
  const [kind, setKind] = useState<'all' | 'stock' | 'crypto'>('all')
  const [trade, setTrade] = useState<Holding | null>(null)

  const holdings = state.holdings.filter((h) => kind === 'all' || h.kind === kind)
  const days = RANGES[range]

  const series = useMemo(() => {
    const today = new Date()
    return Array.from({ length: days }, (_, k) => {
      const i = 365 - days + k
      const d = new Date(today)
      d.setDate(d.getDate() - (days - 1 - k))
      const value = holdings.reduce((s, h) => s + h.quantity * h.history[i], 0)
      return { label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: Math.round(value * 100) / 100 }
    })
  }, [holdings, days])

  const value = series[series.length - 1]?.value ?? 0
  const start = series[0]?.value ?? 0
  const change = value - start
  const pct = start ? change / start : 0

  return (
    <div className="page">
      <header className="page-head">
        <h1>Invest</h1>
        <p className="muted">Practise investing in fictional stocks and crypto with demo money.</p>
      </header>

      <div className="notice">
        <AlertTriangle size={18} />
        <span>All assets, prices and returns are simulated. Nothing here is real or investment advice.</span>
      </div>

      <Section className="portfolio">
        <div className="portfolio-head">
          <div>
            <small className="muted">Portfolio value</small>
            <div className="portfolio-value">{money(value)}</div>
            <span className={`delta ${change >= 0 ? 'good' : 'bad'}`}>
              {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {money(change, 'EUR', { sign: true })} ({(pct * 100).toFixed(2)}%) · {range}
            </span>
          </div>
          <div className="portfolio-controls">
            <Segmented
              label="Asset type"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'all', label: 'All' },
                { value: 'stock', label: 'Stocks' },
                { value: 'crypto', label: 'Crypto' },
              ]}
            />
            <Segmented label="Time range" value={range} onChange={setRange} options={(Object.keys(RANGES) as Range[]).map((r) => ({ value: r, label: r }))} />
          </div>
        </div>
        {series.length > 1 && <AreaChart data={series} format={(v) => money(v)} label="Portfolio value" height={240} color={change >= 0 ? 'var(--positive)' : 'var(--negative)'} />}
        <p className="muted small">Cash available to invest: {money(state.accounts.find((a) => a.id === 'acc-eur')!.balance)} · Total balance {money(totalEur)}</p>
      </Section>

      <Section title="Holdings">
        <ul className="holdings">
          {holdings.map((h) => {
            const hist = h.history.slice(365 - days)
            const p0 = hist[0]
            const up = h.price >= p0
            const chg = (h.price - p0) / p0
            return (
              <li key={h.id}>
                <button type="button" onClick={() => setTrade(h)}>
                  <span className="ticker" style={{ background: h.color }}>
                    {h.symbol.slice(0, 2)}
                  </span>
                  <span className="holding-main">
                    <strong>{h.name}</strong>
                    <small>
                      {number(h.quantity, h.kind === 'crypto' ? 4 : 2)} {h.symbol} · {money(h.price)}
                    </small>
                  </span>
                  <Sparkline values={hist} up={up} />
                  <span className="holding-value">
                    <strong>{money(h.quantity * h.price)}</strong>
                    <small className={up ? 'pos' : 'neg'}>
                      {up ? '▲' : '▼'} {(Math.abs(chg) * 100).toFixed(2)}%
                    </small>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Section>

      <TradeModal holding={trade} onClose={() => setTrade(null)} />
    </div>
  )
}
