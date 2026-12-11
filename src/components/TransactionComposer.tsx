import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, PenLine, Search } from 'lucide-react'
import { CATEGORY_LABEL, money, time } from '../lib/format'
import { BRAND_GROUPS, BRANDS, brandById, CATEGORY_ICON, type BrandGroup } from '../lib/brands'
import type { Account, Category, Currency, Transaction } from '../data/types'
import type { GrantTx } from '../lib/api'
import { Section, Toggle } from './ui'
import { BrandMark, TxIcon } from './icons'

/** Categories a transaction can be booked under (matches TX_CATEGORIES in server/api.mjs). */
export const TX_CATEGORIES: Category[] = ['shopping', 'groceries', 'restaurants', 'entertainment', 'bills', 'transport', 'travel', 'housing', 'income', 'transfers', 'topup', 'savings', 'casino']

type Direction = 'out' | 'in'
type Status = NonNullable<Transaction['status']>

export interface ComposedTx {
  direction: Direction
  /** Absolute amount. */
  value: number
  /** Signed amount: negative for outgoing. */
  amount: number
  accountId: string
  notify: boolean
  tx: GrantTx & { title: string; category: Category; status: Status }
}

const EMPTY = { amount: '', subtitle: '', note: '', date: '', custom: '' }

/** `<input type="datetime-local">` value for a Date, in local time. */
function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/**
 * The transaction form shared by Admin › Transactions and the player's own
 * "New transaction" page: direction, merchant (brand or custom), details and a
 * live preview of the statement row.
 */
export function TransactionComposer({
  before,
  accounts,
  firstStep = 1,
  showNotify,
  canSubmit = true,
  effect,
  submitLabel,
  onSubmit,
}: {
  /** Sections shown above the form (e.g. the admin's player picker). */
  before?: ReactNode
  /** The player's accounts; a picker appears when there is more than one. */
  accounts?: Account[]
  firstStep?: number
  showNotify?: boolean
  canSubmit?: boolean
  effect: (c: ComposedTx, currency: Currency) => string
  submitLabel: (c: ComposedTx) => string
  /** Return true to clear the form. */
  onSubmit: (c: ComposedTx) => Promise<boolean> | boolean
}) {
  const [direction, setDirection] = useState<Direction>('out')
  const [brandId, setBrandId] = useState<string | null>('apple')
  const [brandQ, setBrandQ] = useState('')
  const [group, setGroup] = useState<BrandGroup | 'all'>('all')
  const [category, setCategory] = useState<Category>('shopping')
  const [status, setStatus] = useState<Status>('completed')
  const [card, setCard] = useState(true)
  const [notify, setNotify] = useState(true)
  const [accountId, setAccountId] = useState(accounts?.[0]?.id ?? 'acc-eur')
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)

  const currency: Currency = accounts?.find((a) => a.id === accountId)?.currency ?? 'EUR'
  const brand = brandById(brandId)
  const title = brand ? brand.name : form.custom.trim()
  const value = Number(form.amount.replace(',', '.')) || 0
  const signed = direction === 'in' ? value : -value

  // Picking a brand or switching direction suggests a sensible category.
  useEffect(() => {
    if (direction === 'in') setCategory(brand?.category === 'transfers' ? 'transfers' : 'income')
    else if (brand) setCategory(brand.category)
    else setCategory((c) => (c === 'income' ? 'shopping' : c))
  }, [brand, direction])

  const brandList = useMemo(() => {
    const term = brandQ.trim().toLowerCase()
    return BRANDS.filter((b) => (group === 'all' || b.group === group) && (!term || b.name.toLowerCase().includes(term)))
  }, [brandQ, group])

  const composed: ComposedTx = {
    direction,
    value,
    amount: signed,
    accountId,
    notify,
    tx: {
      title,
      brand: brand?.id,
      category,
      subtitle: form.subtitle.trim() || undefined,
      note: form.note.trim() || undefined,
      date: form.date ? new Date(form.date).toISOString() : undefined,
      status,
      card: direction === 'out' && card,
    },
  }
  const ready = canSubmit && value > 0 && !!title && !busy

  const preview: Transaction = {
    id: 'preview',
    accountId,
    title: title || 'Merchant',
    subtitle: composed.tx.subtitle,
    amount: signed,
    currency,
    date: composed.tx.date ?? new Date().toISOString(),
    category,
    icon: brand?.icon ?? CATEGORY_ICON[category] ?? 'wallet',
    status,
    brand: brand?.id,
  }

  async function submit() {
    setBusy(true)
    try {
      if (await onSubmit(composed)) setForm({ ...EMPTY, custom: form.custom })
    } finally {
      setBusy(false)
    }
  }

  const step = (n: number, label: string) => `${firstStep + n}. ${label}`

  return (
    <form
      className="col"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) submit()
      }}
    >
      {before}

      <Section title={step(0, 'Direction')}>
        <div className="direction-pick" role="radiogroup" aria-label="Direction">
          <button type="button" role="radio" aria-checked={direction === 'out'} className={direction === 'out' ? 'active out' : ''} onClick={() => setDirection('out')}>
            <ArrowUpRight size={20} />
            <span>
              <strong>Outgoing</strong>
              <small>A purchase or bill. Money leaves the account</small>
            </span>
          </button>
          <button type="button" role="radio" aria-checked={direction === 'in'} className={direction === 'in' ? 'active in' : ''} onClick={() => setDirection('in')}>
            <ArrowDownLeft size={20} />
            <span>
              <strong>Incoming</strong>
              <small>Salary, a refund or a payout. Money comes in</small>
            </span>
          </button>
        </div>
      </Section>

      <Section title={step(1, 'Merchant')}>
        <div className="brand-toolbar">
          <label className="search inline">
            <Search size={18} />
            <input value={brandQ} onChange={(e) => setBrandQ(e.target.value)} placeholder="Search brands" aria-label="Search brands" />
          </label>
          <select value={group} onChange={(e) => setGroup(e.target.value as BrandGroup | 'all')} aria-label="Brand group">
            <option value="all">All brands</option>
            {BRAND_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div className="brand-grid" role="radiogroup" aria-label="Merchant">
          <button type="button" role="radio" aria-checked={!brand} className={`brand-tile ${!brand ? 'active' : ''}`} onClick={() => setBrandId(null)}>
            <span className="brand-mark custom" style={{ width: 36, height: 36 }} aria-hidden>
              <PenLine size={16} />
            </span>
            <span>Custom</span>
          </button>
          {brandList.map((b) => (
            <button key={b.id} type="button" role="radio" aria-checked={brandId === b.id} className={`brand-tile ${brandId === b.id ? 'active' : ''}`} onClick={() => setBrandId(b.id)} title={b.name}>
              <BrandMark brand={b} size={36} />
              <span>{b.name}</span>
            </button>
          ))}
        </div>
        {!brandList.length && <p className="muted small">No brand matches “{brandQ}”. Use Custom to type any name.</p>}
        {!brand && (
          <label className="field">
            <span>Merchant or sender name</span>
            <input value={form.custom} maxLength={80} onChange={(e) => setForm({ ...form, custom: e.target.value })} placeholder="e.g. Café de Zwaan" autoFocus />
          </label>
        )}
      </Section>

      <Section title={step(2, 'Details')}>
        {accounts && accounts.length > 1 && (
          <label className="field">
            <span>Account</span>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency}) · {money(a.balance, a.currency)}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="field-row">
          <label className="field">
            <span>Amount ({money(0, currency).replace(/[\d.,\s]/g, '')})</span>
            <input inputMode="decimal" value={form.amount} onChange={(e) => /^\d{0,8}([.,]\d{0,2})?$/.test(e.target.value) && setForm({ ...form, amount: e.target.value })} placeholder="1299.00" />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {TX_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Description (optional)</span>
          <input
            value={form.subtitle}
            maxLength={80}
            onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
            placeholder={direction === 'in' ? 'Salary, Refund, Prize…' : brand?.id === 'apple' ? 'iPhone 17 Pro' : brand?.category === 'entertainment' || brand?.category === 'bills' ? 'Monthly subscription' : 'What was bought'}
          />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Date and time</span>
            <input type="datetime-local" value={form.date} max={localInput(new Date())} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </label>
          <label className="field">
            <span>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="declined">Declined (no money moves)</option>
            </select>
          </label>
        </div>
        <p className="muted small tx-note">
          {form.date ? (
            <>
              Dated {new Date(form.date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.{' '}
              <button type="button" className="link-btn inline" onClick={() => setForm({ ...form, date: '' })}>
                Use now
              </button>
            </>
          ) : (
            'Leave the date empty to book it right now.'
          )}
        </p>
        <label className="field">
          <span>Note (optional, shown in the transaction details)</span>
          <input value={form.note} maxLength={200} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Order #A-20931" />
        </label>
        {direction === 'out' && (
          <div className="setting-row">
            <span>
              <strong>Paid by card</strong>
              <small>Shows the card on the transaction</small>
            </span>
            <Toggle checked={card} label="Paid by card" onChange={setCard} />
          </div>
        )}
        {showNotify && (
          <div className="setting-row">
            <span>
              <strong>Notify the player</strong>
              <small>A notification in their bell and inbox</small>
            </span>
            <Toggle checked={notify} label="Notify the player" onChange={setNotify} />
          </div>
        )}
      </Section>

      <Section title="Preview" className="tx-preview">
        <ul className="tx-list">
          <li>
            <div className="tx-row static">
              <TxIcon t={preview} />
              <span className="tx-main">
                <span className="tx-title">{preview.title}</span>
                <span className="tx-meta">
                  {status !== 'completed' && <span className={`status ${status}`}>{status === 'pending' ? 'Pending' : 'Declined'}</span>}
                  {[form.date ? new Date(preview.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'Today', time(preview.date), preview.subtitle ?? CATEGORY_LABEL[category], direction === 'out' && card ? 'card' : null].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className={`tx-amount ${signed > 0 ? 'in' : ''} ${status === 'declined' ? 'struck' : ''}`}>{money(signed, currency, { sign: true })}</span>
            </div>
          </li>
        </ul>
        <p className="muted small tx-note">
          {status === 'declined' ? 'Declined: it shows in the history, but the balance doesn’t change.' : value > 0 ? effect(composed, currency) : 'Enter an amount to see the effect on the balance.'}
        </p>
        <button className="btn primary block" disabled={!ready}>
          {busy ? 'Booking…' : submitLabel(composed)}
        </button>
      </Section>
    </form>
  )
}
