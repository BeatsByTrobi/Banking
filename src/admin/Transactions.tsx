import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, Check, PenLine, Search, X } from 'lucide-react'
import { api, type Grant, type ServerUser } from '../lib/api'
import { CATEGORY_LABEL, money, relative, time } from '../lib/format'
import { BRAND_GROUPS, BRANDS, brandById, CATEGORY_ICON, type BrandGroup } from '../lib/brands'
import type { Category, Transaction } from '../data/types'
import { Avatar, Section, Segmented, Toggle } from '../components/ui'
import { BrandMark, TxIcon } from '../components/icons'
import { useToast } from '../components/Toast'
import { useAdminData } from './Admin'

/** Categories an admin can pick (matches TX_CATEGORIES in server/api.mjs). */
const CATEGORIES: Category[] = ['shopping', 'groceries', 'restaurants', 'entertainment', 'bills', 'transport', 'travel', 'housing', 'income', 'transfers', 'topup', 'savings', 'casino']

type Direction = 'out' | 'in'
type Status = NonNullable<Transaction['status']>
type AdminTx = Grant & { deliveredAt: string | null; player: { id: string; name: string }; by: string | null }

const EMPTY = { amount: '', subtitle: '', note: '', date: '', custom: '' }

/** `<input type="datetime-local">` value for a Date, in local time. */
function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function AdminTransactions() {
  const [params] = useSearchParams()
  const players = useAdminData<(ServerUser & { balance: number | null })[]>('/admin/users')
  const history = useAdminData<AdminTx[]>('/admin/transactions?limit=60')
  const toast = useToast()

  const [audience, setAudience] = useState<'some' | 'all'>('some')
  const [picked, setPicked] = useState<string[]>(() => (params.get('player') ? [params.get('player')!] : []))
  const [q, setQ] = useState('')
  const [direction, setDirection] = useState<Direction>('out')
  const [brandId, setBrandId] = useState<string | null>('apple')
  const [brandQ, setBrandQ] = useState('')
  const [group, setGroup] = useState<BrandGroup | 'all'>('all')
  const [category, setCategory] = useState<Category>('shopping')
  const [status, setStatus] = useState<Status>('completed')
  const [card, setCard] = useState(true)
  const [notify, setNotify] = useState(true)
  const [form, setForm] = useState(EMPTY)
  const [sending, setSending] = useState(false)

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

  const playerList = useMemo(
    () => (players.data ?? []).filter((u) => `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(q.toLowerCase())),
    [players.data, q],
  )
  const brandList = useMemo(() => {
    const term = brandQ.trim().toLowerCase()
    return BRANDS.filter((b) => (group === 'all' || b.group === group) && (!term || b.name.toLowerCase().includes(term)))
  }, [brandQ, group])
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  const recipients = audience === 'all' ? (players.data ?? []).filter((u) => u.status === 'active').length : picked.length
  const ready = recipients > 0 && value > 0 && !!title && !sending

  const preview: Transaction = {
    id: 'preview',
    accountId: 'acc-eur',
    title: title || 'Merchant',
    subtitle: form.subtitle.trim() || undefined,
    amount: signed,
    currency: 'EUR',
    date: form.date ? new Date(form.date).toISOString() : new Date().toISOString(),
    category,
    icon: brand?.icon ?? CATEGORY_ICON[category] ?? 'wallet',
    status,
    brand: brand?.id,
  }

  async function submit() {
    setSending(true)
    try {
      const r = await api<{ count: number }>('POST', '/admin/transactions', {
        userIds: audience === 'all' ? 'all' : picked,
        direction,
        amount: value,
        title,
        brand: brand?.id,
        category,
        subtitle: form.subtitle.trim(),
        note: form.note.trim(),
        date: form.date ? new Date(form.date).toISOString() : undefined,
        status,
        card: direction === 'out' && card,
        notify,
      })
      toast(`${title} ${money(signed, 'EUR', { sign: true })} booked for ${r.count} ${r.count === 1 ? 'player' : 'players'}`)
      setForm({ ...EMPTY, custom: form.custom })
      history.reload()
      players.reload()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setSending(false)
    }
  }

  async function cancel(t: AdminTx) {
    try {
      await api('DELETE', `/admin/transactions/${t.id}`)
      toast('Transaction cancelled')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    history.reload()
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Transactions</h1>
        <p className="muted">Book purchases, subscriptions and income from well-known brands onto players’ accounts. The balance changes with it</p>
      </header>

      <div className="tx-builder">
        <form
          className="col"
          onSubmit={(e) => {
            e.preventDefault()
            if (ready) submit()
          }}
        >
          <Section title="1. Players">
            <Segmented
              label="Players"
              value={audience}
              onChange={setAudience}
              options={[
                { value: 'some', label: 'Specific players' },
                { value: 'all', label: 'All active players' },
              ]}
            />
            {audience === 'some' ? (
              <div className="picker">
                <label className="search inline">
                  <Search size={18} />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find players" aria-label="Find players" />
                </label>
                <ul>
                  {playerList.map((u) => (
                    <li key={u.id}>
                      <label>
                        <input type="checkbox" checked={picked.includes(u.id)} onChange={() => toggle(u.id)} />
                        <Avatar name={`${u.firstName} ${u.lastName}`} size={32} />
                        <span>
                          <strong>
                            {u.firstName} {u.lastName}
                          </strong>
                          <small>
                            {u.email} · {u.balance === null ? 'no balance yet' : money(u.balance)}
                          </small>
                        </span>
                      </label>
                    </li>
                  ))}
                  {players.data && !playerList.length && <li className="muted small">No players found</li>}
                </ul>
                <p className="muted small">{picked.length} selected</p>
              </div>
            ) : (
              <p className="muted small tx-note">Every active player gets their own copy of this transaction ({recipients} right now).</p>
            )}
          </Section>

          <Section title="2. Direction">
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

          <Section title="3. Merchant">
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
                <input value={form.custom} maxLength={80} onChange={(e) => setForm({ ...form, custom: e.target.value })} placeholder="e.g. The Rusty Anchor tavern" autoFocus />
              </label>
            )}
          </Section>

          <Section title="4. Details">
            <div className="field-row">
              <label className="field">
                <span>Amount (€)</span>
                <input inputMode="decimal" value={form.amount} onChange={(e) => /^\d{0,7}([.,]\d{0,2})?$/.test(e.target.value) && setForm({ ...form, amount: e.target.value })} placeholder="1299.00" />
              </label>
              <label className="field">
                <span>Category</span>
                <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                  {CATEGORIES.map((c) => (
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
                  Backdated to {new Date(form.date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.{' '}
                  <button type="button" className="link-btn inline" onClick={() => setForm({ ...form, date: '' })}>
                    Use now
                  </button>
                </>
              ) : (
                'Leave the date empty to book it at the moment the player’s app picks it up.'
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
                  <small>Shows the player’s card on the transaction</small>
                </span>
                <Toggle checked={card} label="Paid by card" onChange={setCard} />
              </div>
            )}
            <div className="setting-row">
              <span>
                <strong>Notify the player</strong>
                <small>A notification in their bell and inbox</small>
              </span>
              <Toggle checked={notify} label="Notify the player" onChange={setNotify} />
            </div>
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
                  <span className={`tx-amount ${signed > 0 ? 'in' : ''} ${status === 'declined' ? 'struck' : ''}`}>{money(signed, 'EUR', { sign: true })}</span>
                </div>
              </li>
            </ul>
            <p className="muted small tx-note">
              {status === 'declined'
                ? 'Declined: it shows in the history, but the balance doesn’t change.'
                : value > 0
                  ? `${recipients === 1 ? 'The player’s' : `Each of the ${recipients || 0} players’`} balance goes ${direction === 'in' ? 'up' : 'down'} by ${money(value)} on their next sync (within about 20 seconds when they’re online).`
                  : 'Enter an amount to see the effect on the balance.'}
            </p>
            <button className="btn primary block" disabled={!ready}>
              {sending ? 'Booking…' : recipients > 1 ? `Book for ${recipients} players` : 'Book transaction'}
            </button>
          </Section>
        </form>

        <Section title="Recently booked" className="tx-history">
          {history.error && <div className="notice">{history.error}</div>}
          {history.data?.length ? (
            <ul className="admin-tx booked">
              {history.data.map((t) => {
                const cat: Category = t.tx?.category ?? (t.amount > 0 ? 'income' : 'transfers')
                // Plain pay/charge adjustments (no transaction details) show the bank's own icon.
                const view = { brand: t.tx?.brand, category: t.tx ? cat : ('income' as Category), icon: t.tx ? (t.tx.icon ?? CATEGORY_ICON[cat] ?? 'wallet') : ('benefit' as const), title: t.tx?.title ?? t.reason }
                return (
                  <li key={t.id}>
                    <TxIcon t={view} size={36} />
                    <span>
                      <strong>{view.title}</strong>
                      <small>
                        <Link to={`/admin/users?open=${t.player.id}`}>{t.player.name}</Link>
                        {t.tx?.subtitle ? ` · ${t.tx.subtitle}` : ''} · {relative(t.createdAt)}
                        {t.tx?.status && t.tx.status !== 'completed' ? ` · ${t.tx.status}` : ''}
                      </small>
                    </span>
                    <span className="booked-side">
                      <span className={`mono ${t.amount > 0 ? 'pos' : ''}`}>{money(t.amount, 'EUR', { sign: true })}</span>
                      {t.deliveredAt ? (
                        <small className="delivered">
                          <Check size={12} /> Booked
                        </small>
                      ) : (
                        <span className="waiting">
                          <small>Waiting for sync</small>
                          <button type="button" className="icon-btn sm" aria-label={`Cancel ${view.title} for ${t.player.name}`} title="Cancel" onClick={() => cancel(t)}>
                            <X size={14} />
                          </button>
                        </span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="muted">{history.data ? 'Nothing booked yet' : 'Loading…'}</p>
          )}
        </Section>
      </div>
    </div>
  )
}
