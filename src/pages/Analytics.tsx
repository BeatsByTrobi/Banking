import { useMemo, useState } from 'react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { convert, money, SPEND_CATEGORIES } from '../lib/format'
import { Donut, Ring, type Slice } from '../components/Charts'
import { Money, Section, Segmented } from '../components/ui'

const MONTHS = 6
const BUDGET = 2400
const NEUTRAL = new Set(['exchange', 'invest', 'savings'])

/** Where money came from, in fixed colour order (colour follows the source, never its rank). */
const SOURCES = [
  { id: 'uitkering', label: 'Uitkering', color: 'var(--cat-1)' },
  { id: 'income', label: 'Income', color: 'var(--cat-2)' },
  { id: 'transfers', label: 'From other players', color: 'var(--cat-3)' },
  { id: 'casino', label: 'Casino wins', color: 'var(--cat-4)' },
  { id: 'other', label: 'Bank & other', color: 'var(--cat-5)' },
  { id: 'start', label: 'Starting balance', color: 'var(--cat-7)' },
] as const

function Legend({ items, total }: { items: Slice[]; total: number }) {
  return (
    <ul className="legend">
      {items.map((s) => (
        <li key={s.id}>
          <span className="swatch" style={{ background: s.color }} aria-hidden />
          <span>{s.label}</span>
          <strong>{money(s.value)}</strong>
          <small>{total ? Math.round((s.value / total) * 100) : 0}%</small>
        </li>
      ))}
    </ul>
  )
}

export default function AnalyticsPage() {
  const { state } = useBank()

  const months = useMemo(() => {
    const now = new Date()
    const out = Array.from({ length: MONTHS }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1 - i), 1)
      return {
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: d.toLocaleDateString('en-GB', { month: 'short' }),
        long: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
        spend: 0,
        moneyIn: 0,
        moneyOut: 0,
        count: 0,
        cats: new Map<string, number>(),
        sources: new Map<string, number>(),
      }
    })
    const index = new Map(out.map((m, i) => [m.key, i]))
    for (const t of state.transactions) {
      if (t.status === 'declined' || NEUTRAL.has(t.category)) continue
      const d = new Date(t.date)
      const i = index.get(`${d.getFullYear()}-${d.getMonth()}`)
      if (i === undefined) continue
      const m = out[i]
      const v = convert(t.amount, t.currency, 'EUR')
      if (v > 0) {
        m.moneyIn += v
        const src = t.title === 'Starting balance' ? 'start' : t.title === 'Uitkering' ? 'uitkering' : t.category === 'income' ? 'income' : t.category === 'transfers' ? 'transfers' : t.category === 'casino' ? 'casino' : 'other'
        m.sources.set(src, (m.sources.get(src) ?? 0) + v)
      } else m.moneyOut -= v
      if (v < 0 && SPEND_CATEGORIES.some((c) => c.id === t.category)) {
        m.spend -= v
        m.count++
        m.cats.set(t.category, (m.cats.get(t.category) ?? 0) - v)
      }
    }
    return out
  }, [state.transactions])

  const active = months.map((m, i) => (m.moneyIn || m.moneyOut ? i : -1)).filter((i) => i >= 0)
  const [sel, setSel] = useState(active.includes(MONTHS - 1) || !active.length ? MONTHS - 1 : active[active.length - 1])
  const m = months[sel]
  const prev = months[sel - 1]
  const delta = prev && prev.spend ? (m.spend - prev.spend) / prev.spend : 0

  const categories: Slice[] = SPEND_CATEGORIES.map((c) => ({ id: c.id, label: c.label, value: m.cats.get(c.id) ?? 0, color: `var(--cat-${c.slot})` })).filter((s) => s.value > 0)
  const sources: Slice[] = SOURCES.map((s) => ({ id: s.id, label: s.label, value: m.sources.get(s.id) ?? 0, color: s.color })).filter((s) => s.value > 0)
  const flow: Slice[] = [
    { id: 'in', label: 'Money in', value: m.moneyIn, color: 'var(--positive)' },
    { id: 'out', label: 'Money out', value: m.moneyOut, color: 'var(--negative)' },
  ].filter((s) => s.value > 0)

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Analytics</h1>
          <p className="muted">Where your money came from and where it went, in euros</p>
        </div>
        <Segmented label="Month" value={String(sel)} onChange={(v) => setSel(Number(v))} options={months.map((mm, i) => ({ value: String(i), label: mm.label }))} />
      </header>

      <div className="stat-tiles">
        <div className="stat-tile">
          <small>Spent in {m.label}</small>
          <Money amount={m.spend} className="stat-value" />
          {prev && prev.spend > 0 && (
            <span className={`delta ${delta > 0 ? 'bad' : 'good'}`}>
              {delta > 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              {Math.abs(Math.round(delta * 100))}% vs {prev.label}
            </span>
          )}
        </div>
        <div className="stat-tile">
          <small>Money in</small>
          <Money amount={m.moneyIn} className="stat-value" />
          <span className="muted small">Net {money(m.moneyIn - m.moneyOut, 'EUR', { sign: true })}</span>
        </div>
        <div className="stat-tile">
          <small>Payments</small>
          <span className="stat-value">{m.count}</span>
          <span className="muted small">Avg {money(m.count ? m.spend / m.count : 0)}</span>
        </div>
        <div className="stat-tile">
          <small>Uitkering received</small>
          <Money amount={m.sources.get('uitkering') ?? 0} className="stat-value" />
        </div>
      </div>

      <div className="circle-grid">
        <Section title={`Where it went · ${m.long}`}>
          {categories.length ? (
            <div className="donut-wrap">
              <Donut data={categories} format={(v) => money(v)} centerLabel="Spent" />
              <Legend items={[...categories].sort((a, b) => b.value - a.value)} total={m.spend} />
            </div>
          ) : (
            <p className="muted">No shopping, food or bills this month</p>
          )}
        </Section>

        <Section title="Where it came from">
          {sources.length ? (
            <div className="donut-wrap">
              <Donut data={sources} format={(v) => money(v)} centerLabel="Earned" />
              <Legend items={sources} total={m.moneyIn} />
            </div>
          ) : (
            <p className="muted">No money came in this month</p>
          )}
        </Section>

        <Section title="In versus out">
          {flow.length ? (
            <div className="donut-wrap">
              <Donut data={flow} format={(v) => money(v)} total={m.moneyIn - m.moneyOut} centerLabel="Net" />
              <Legend items={flow} total={m.moneyIn + m.moneyOut} />
            </div>
          ) : (
            <p className="muted">Nothing moved this month</p>
          )}
          <p className="muted small">Exchanges, investments and vault transfers aren’t counted: the money stays yours.</p>
        </Section>

        <Section title="Monthly budget">
          <div className="donut-wrap">
            <Ring value={m.spend / BUDGET} label="Budget used" caption="of budget" />
            <ul className="legend">
              <li>
                <span className="swatch" style={{ background: m.spend > BUDGET ? 'var(--negative)' : 'var(--accent)' }} aria-hidden />
                <span>Spent</span>
                <strong>{money(m.spend)}</strong>
              </li>
              <li>
                <span className="swatch" style={{ background: 'var(--raised-2)' }} aria-hidden />
                <span>{m.spend > BUDGET ? 'Over budget' : 'Left'}</span>
                <strong className={m.spend > BUDGET ? 'neg' : ''}>{money(Math.abs(BUDGET - m.spend))}</strong>
              </li>
              <li>
                <span className="swatch" aria-hidden />
                <span>Budget</span>
                <strong>{money(BUDGET)}</strong>
              </li>
            </ul>
          </div>
        </Section>
      </div>
    </div>
  )
}
