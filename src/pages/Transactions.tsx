import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Search, SearchX } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { CATEGORY_LABEL, convert, money } from '../lib/format'
import { TransactionList } from '../components/Transactions'
import { Empty, Section } from '../components/ui'
import type { Category } from '../data/types'

export default function TransactionsPage() {
  const { state } = useBank()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const account = params.get('account') ?? 'all'
  const category = (params.get('category') ?? 'all') as Category | 'all'
  const flow = params.get('flow') ?? 'all'

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (!value || value === 'all') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return state.transactions.filter(
      (t) =>
        (account === 'all' || t.accountId === account) &&
        (category === 'all' || t.category === category) &&
        (flow === 'all' || (flow === 'in' ? t.amount > 0 : t.amount < 0)) &&
        (!needle || `${t.title} ${t.subtitle ?? ''} ${t.note ?? ''} ${CATEGORY_LABEL[t.category]}`.toLowerCase().includes(needle)),
    )
  }, [state.transactions, q, account, category, flow])

  const totals = useMemo(() => {
    let inn = 0
    let out = 0
    for (const t of items) {
      if (t.status === 'declined') continue
      const v = convert(t.amount, t.currency, 'EUR')
      if (v > 0) inn += v
      else out -= v
    }
    return { inn, out }
  }, [items])

  const categories = Array.from(new Set(state.transactions.map((t) => t.category)))

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Transactions</h1>
          <p className="muted">
            {items.length} results · <span className="pos">{money(totals.inn, 'EUR', { sign: true })}</span> in · {money(-totals.out)} out
          </p>
        </div>
        <Link to="/transactions/new" className="btn primary">
          <Plus size={16} /> New transaction
        </Link>
      </header>
      <Section>
        <div className="filters">
          <label className="search inline">
            <Search size={18} />
            <input value={q} onChange={(e) => set('q', e.target.value)} placeholder="Search merchant, person or note" aria-label="Search transactions" />
          </label>
          <select value={account} onChange={(e) => set('account', e.target.value)} aria-label="Account">
            <option value="all">Accounts</option>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
              </option>
            ))}
          </select>
          <select value={category} onChange={(e) => set('category', e.target.value)} aria-label="Category">
            <option value="all">Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
          <select value={flow} onChange={(e) => set('flow', e.target.value)} aria-label="Direction">
            <option value="all">In & out</option>
            <option value="in">Money in</option>
            <option value="out">Money out</option>
          </select>
        </div>
        {items.length ? <TransactionList items={items} showAccount={account === 'all'} /> : <Empty icon={<SearchX size={28} />} title="No transactions found" body="Try a different search or filter." />}
      </Section>
    </div>
  )
}
