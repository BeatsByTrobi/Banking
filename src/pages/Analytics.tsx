import { useMemo, useState } from 'react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { convert, money, SPEND_CATEGORIES } from '../lib/format'
import { BarChart } from '../components/Charts'
import { Money, Progress, Section } from '../components/ui'

const MONTHS = 6
const BUDGET = 2400

export default function AnalyticsPage() {
  const { state } = useBank()
  const now = new Date()

  const months = useMemo(() => {
    const out = Array.from({ length: MONTHS }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1 - i), 1)
      return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString('en-GB', { month: 'short' }), long: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), spend: 0, income: 0, count: 0, cats: new Map<string, { value: number; count: number }>() }
    })
    const index = new Map(out.map((m, i) => [m.key, i]))
    for (const t of state.transactions) {
      if (t.status === 'declined') continue
      const d = new Date(t.date)
      const i = index.get(`${d.getFullYear()}-${d.getMonth()}`)
      if (i === undefined) continue
      const m = out[i]
      const v = convert(t.amount, t.currency, 'EUR')
      if (t.category === 'income') m.income += v
      if (v < 0 && SPEND_CATEGORIES.some((c) => c.id === t.category)) {
        m.spend -= v
        m.count++
        const c = m.cats.get(t.category) ?? { value: 0, count: 0 }
        c.value -= v
        c.count++
        m.cats.set(t.category, c)
      }
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.transactions])

  // Default to the last complete month so the breakdown is meaningful early in a month.
  const [sel, setSel] = useState(new Date().getDate() < 10 ? MONTHS - 2 : MONTHS - 1)
  const m = months[sel]
  const prev = months[sel - 1]
  const delta = prev && prev.spend ? (m.spend - prev.spend) / prev.spend : 0

  const slices = SPEND_CATEGORIES.map((c) => ({ id: c.id, label: c.label, value: m.cats.get(c.id)?.value ?? 0, count: m.cats.get(c.id)?.count ?? 0 })).filter((s) => s.value > 0)
  const sortedSlices = [...slices].sort((a, b) => b.value - a.value)
  const fmt = (v: number) => money(v, 'EUR', { compact: v >= 1000 })

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Analytics</h1>
          <p className="muted">Spending across all accounts, converted to EUR</p>
        </div>
        <label className="field inline">
          <span className="sr-only">Month</span>
          <select value={sel} onChange={(e) => setSel(Number(e.target.value))}>
            {months.map((mm, i) => (
              <option key={mm.key} value={i}>
                {mm.long}
              </option>
            ))}
          </select>
        </label>
      </header>

      <div className="stat-tiles">
        <div className="stat-tile">
          <small>Spent in {m.label}</small>
          <Money amount={m.spend} className="stat-value" />
          {prev && (
            <span className={`delta ${delta > 0 ? 'bad' : 'good'}`}>
              {delta > 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              {Math.abs(Math.round(delta * 100))}% vs {prev.label}
            </span>
          )}
        </div>
        <div className="stat-tile">
          <small>Income</small>
          <Money amount={m.income} className="stat-value" />
          <span className="muted small">Net {money(m.income - m.spend, 'EUR', { sign: true })}</span>
        </div>
        <div className="stat-tile">
          <small>Payments</small>
          <span className="stat-value">{m.count}</span>
          <span className="muted small">Avg {money(m.count ? m.spend / m.count : 0)}</span>
        </div>
        <div className="stat-tile">
          <small>Monthly budget</small>
          <span className="stat-value">{Math.round((m.spend / BUDGET) * 100)}%</span>
          <Progress value={m.spend / BUDGET} label="Budget used" />
          <span className={`small ${m.spend > BUDGET ? 'neg' : 'muted'}`}>
            {m.spend > BUDGET ? `${money(m.spend - BUDGET)} over ${money(BUDGET)}` : `${money(BUDGET - m.spend)} left of ${money(BUDGET)}`}
          </span>
        </div>
      </div>

      <div className="analytics-grid">
        <Section title="Spending per month" action={<span className="muted small">Select a bar to inspect a month</span>}>
          <BarChart data={months.map((x) => ({ label: x.label, value: Math.round(x.spend * 100) / 100 }))} format={fmt} highlight={sel} onSelect={setSel} label={`Monthly spending, last ${MONTHS} months, select a month`} height={300} />
        </Section>

        <Section title={`Categories · ${m.long}`}>
          {sortedSlices.length ? (
            <ul className="rank-list detailed">
              {sortedSlices.map((s) => (
                <li key={s.id}>
                  <span className="rank-label">{s.label}</span>
                  <span className="rank-value">{money(s.value)}</span>
                  <span className="rank-bar" aria-hidden>
                    <span style={{ transform: `scaleX(${s.value / sortedSlices[0].value})` }} />
                  </span>
                  <span className="rank-meta">
                    {s.count} payment{s.count === 1 ? '' : 's'} · {m.spend ? Math.round((s.value / m.spend) * 100) : 0}%
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No spending in this month</p>
          )}
        </Section>
      </div>
    </div>
  )
}
