import { useMemo, useState, type ReactNode } from 'react'
import { Clock, XCircle, CreditCard, Tag, Wallet, Calendar, Hash, StickyNote, Receipt } from 'lucide-react'
import type { Transaction } from '../data/types'
import { CATEGORY_LABEL, dayLabel, money, time } from '../lib/format'
import { useBank } from '../store/BankContext'
import { EmojiIcon, Modal, Money } from './ui'
import { useToast } from './Toast'

const TONES: Partial<Record<Transaction['category'], string>> = {
  income: 'var(--tone-green)',
  topup: 'var(--tone-green)',
  transfers: 'var(--tone-blue)',
  exchange: 'var(--tone-blue)',
  invest: 'var(--tone-violet)',
  savings: 'var(--tone-violet)',
}

export function TransactionRow({ t, onClick, showAccount }: { t: Transaction; onClick: () => void; showAccount?: boolean }) {
  const { state } = useBank()
  const card = t.cardId ? state.cards.find((c) => c.id === t.cardId) : undefined
  const meta = [time(t.date), t.subtitle ?? CATEGORY_LABEL[t.category], showAccount ? t.currency : null, card ? `•• ${card.number.slice(-4)}` : null].filter(Boolean).join(' · ')
  return (
    <li>
      <button type="button" className="tx-row" onClick={onClick}>
        <EmojiIcon emoji={t.emoji} tone={TONES[t.category]} />
        <span className="tx-main">
          <span className="tx-title">{t.title}</span>
          <span className="tx-meta">
            {t.status === 'pending' && (
              <span className="badge pending">
                <Clock size={11} /> Pending
              </span>
            )}
            {t.status === 'declined' && (
              <span className="badge declined">
                <XCircle size={11} /> Declined
              </span>
            )}
            {meta}
          </span>
        </span>
        <span className={`tx-amount ${t.amount > 0 ? 'in' : ''} ${t.status === 'declined' ? 'struck' : ''}`}>
          <Money amount={t.amount} currency={t.currency} sign />
        </span>
      </button>
    </li>
  )
}

/** Transactions grouped under day headings, with a shared detail sheet. */
export function TransactionList({ items, showAccount, limit }: { items: Transaction[]; showAccount?: boolean; limit?: number }) {
  const [selected, setSelected] = useState<Transaction | null>(null)
  const groups = useMemo(() => {
    const out: { label: string; items: Transaction[] }[] = []
    for (const t of limit ? items.slice(0, limit) : items) {
      const label = dayLabel(t.date)
      const last = out[out.length - 1]
      if (last && last.label === label) last.items.push(t)
      else out.push({ label, items: [t] })
    }
    return out
  }, [items, limit])

  return (
    <>
      <div className="tx-groups">
        {groups.map((g) => (
          <div key={g.label} className="tx-group">
            <h3 className="tx-day">{g.label}</h3>
            <ul className="tx-list">
              {g.items.map((t) => (
                <TransactionRow key={t.id} t={t} onClick={() => setSelected(t)} showAccount={showAccount} />
              ))}
            </ul>
          </div>
        ))}
      </div>
      <TransactionDetail t={selected} onClose={() => setSelected(null)} />
    </>
  )
}

function TransactionDetail({ t, onClose }: { t: Transaction | null; onClose: () => void }) {
  const { state } = useBank()
  const toast = useToast()
  if (!t) return <Modal open={false} onClose={onClose}>{null}</Modal>
  const account = state.accounts.find((a) => a.id === t.accountId)
  const card = t.cardId ? state.cards.find((c) => c.id === t.cardId) : undefined
  const d = new Date(t.date)
  const rows: [ReactNode, string, string][] = [
    [<Tag size={16} />, 'Category', CATEGORY_LABEL[t.category]],
    [<Wallet size={16} />, 'Account', account ? `${account.flag} ${account.name} (${account.currency})` : t.currency],
    [<Calendar size={16} />, 'Date', `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${time(t.date)}`],
    [<Receipt size={16} />, 'Status', t.status[0].toUpperCase() + t.status.slice(1)],
  ]
  if (card) rows.splice(2, 0, [<CreditCard size={16} />, 'Card', `${card.label} •• ${card.number.slice(-4)}`])
  if (t.note) rows.push([<StickyNote size={16} />, 'Note', t.note])
  rows.push([<Hash size={16} />, 'Reference', t.id.toUpperCase()])

  return (
    <Modal open onClose={onClose}>
      <div className="tx-detail">
        <EmojiIcon emoji={t.emoji} size={64} tone={TONES[t.category]} />
        <h2>{t.title}</h2>
        <p className={`tx-detail-amount ${t.amount > 0 ? 'in' : ''} ${t.status === 'declined' ? 'struck' : ''}`}>{money(t.amount, t.currency, { sign: true })}</p>
        {t.status !== 'completed' && <span className={`badge ${t.status}`}>{t.status === 'pending' ? 'Pending' : 'Declined — no money left your account'}</span>}
        <dl className="detail-list">
          {rows.map(([icon, k, v]) => (
            <div key={k}>
              <dt>
                {icon}
                {k}
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="row-actions">
          <button type="button" className="btn ghost" onClick={() => toast('Statement generated (demo)')}>
            Get statement
          </button>
          <button type="button" className="btn ghost" onClick={() => toast('Thanks — we’ve noted this (demo)')}>
            Report an issue
          </button>
        </div>
      </div>
    </Modal>
  )
}
