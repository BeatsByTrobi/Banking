import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, RefreshCw, Info, Send, ChevronRight, ChevronLeft, PiggyBank } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { useAuth } from '../auth/AuthContext'
import { convert, money, SPEND_CATEGORIES } from '../lib/format'
import { BigBalance, EmojiIcon, Money, Modal, Progress, Section, Avatar } from '../components/ui'
import { TransactionList } from '../components/Transactions'
import { AddMoneyModal, DetailsModal, ExchangeModal, VaultModal } from '../components/Flows'
import { BankCard } from '../components/BankCard'
import { useToast } from '../components/Toast'
import type { Vault } from '../data/types'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function HomePage() {
  const { state, actions, totalEur } = useBank()
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [index, setIndex] = useState(0)
  const [modal, setModal] = useState<'add' | 'exchange' | 'details' | 'vault-new' | null>(null)
  const [vault, setVault] = useState<Vault | null>(null)
  const account = state.accounts[index]

  const accountTx = useMemo(() => state.transactions.filter((t) => t.accountId === account.id), [state.transactions, account.id])

  const month = useMemo(() => {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    const spent = new Map<string, number>()
    let total = 0
    for (const t of state.transactions) {
      if (t.amount >= 0 || t.status === 'declined' || new Date(t.date).getTime() < start) continue
      if (!SPEND_CATEGORIES.some((c) => c.id === t.category)) continue
      const v = convert(-t.amount, t.currency, 'EUR')
      spent.set(t.category, (spent.get(t.category) ?? 0) + v)
      total += v
    }
    return { total, top: SPEND_CATEGORIES.map((c) => ({ ...c, value: spent.get(c.id) ?? 0 })).filter((c) => c.value > 0).sort((a, b) => b.value - a.value).slice(0, 3) }
  }, [state.transactions])

  const step = (d: number) => setIndex((i) => (i + d + state.accounts.length) % state.accounts.length)
  const incoming = state.requests.filter((r) => r.direction === 'incoming')

  return (
    <div className="page home">
      <div className="home-grid">
        <div className="col">
          <section className="hero" aria-label="Account balance">
            <p className="hero-greeting">
              {greeting()}, {user?.firstName}
            </p>
            <div className="hero-switch">
              <button type="button" className="icon-btn ghost-light" onClick={() => step(-1)} aria-label="Previous account">
                <ChevronLeft size={20} />
              </button>
              <div className="hero-balance">
                <span className="hero-label">
                  {account.flag} Personal · {account.currency}
                </span>
                <BigBalance amount={account.balance} currency={account.currency} />
                <button type="button" className="pill-btn" onClick={() => setModal('details')}>
                  Account details
                </button>
              </div>
              <button type="button" className="icon-btn ghost-light" onClick={() => step(1)} aria-label="Next account">
                <ChevronRight size={20} />
              </button>
            </div>
            <div className="hero-dots" role="tablist" aria-label="Accounts">
              {state.accounts.map((a, i) => (
                <button key={a.id} type="button" role="tab" aria-selected={i === index} aria-label={a.name} className={i === index ? 'active' : ''} onClick={() => setIndex(i)} />
              ))}
            </div>
            <div className="quick-actions">
              <QuickAction icon={<Plus size={22} />} label="Add money" onClick={() => setModal('add')} />
              <QuickAction icon={<RefreshCw size={20} />} label="Exchange" onClick={() => setModal('exchange')} />
              <QuickAction icon={<Send size={20} />} label="Send" onClick={() => navigate('/payments')} />
              <QuickAction icon={<Info size={20} />} label="Details" onClick={() => setModal('details')} />
            </div>
          </section>

          <Section
            title="Transactions"
            action={
              <Link to={`/transactions?account=${account.id}`} className="link-btn">
                See all
              </Link>
            }
          >
            {accountTx.length ? <TransactionList items={accountTx} limit={8} /> : <p className="muted">No transactions yet.</p>}
          </Section>
        </div>

        <div className="col side">
          <Section title="Total wealth">
            <div className="wealth">
              <Money amount={totalEur + state.vaults.reduce((s, v) => s + v.saved, 0) + state.holdings.reduce((s, h) => s + h.quantity * h.price, 0)} className="wealth-total" />
              <ul className="wealth-list">
                <li>
                  <span>Accounts</span>
                  <Money amount={totalEur} />
                </li>
                <li>
                  <span>Vaults</span>
                  <Money amount={state.vaults.reduce((s, v) => s + v.saved, 0)} />
                </li>
                <li>
                  <span>Investments</span>
                  <Money amount={state.holdings.reduce((s, h) => s + h.quantity * h.price, 0)} />
                </li>
              </ul>
              <div className="account-chips">
                {state.accounts.map((a, i) => (
                  <button key={a.id} type="button" className={`account-chip ${i === index ? 'active' : ''}`} onClick={() => setIndex(i)}>
                    <span className="flag">{a.flag}</span>
                    <span>
                      <small>{a.currency}</small>
                      <Money amount={a.balance} currency={a.currency} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </Section>

          {incoming.length > 0 && (
            <Section title="Requests">
              <ul className="request-list">
                {incoming.map((r) => {
                  const c = state.contacts.find((x) => x.id === r.contactId)!
                  return (
                    <li key={r.id}>
                      <Avatar name={c.name} color={c.color} size={36} />
                      <span>
                        <strong>{c.name}</strong> requested <Money amount={r.amount} mask={false} />
                        {r.note && <small>{r.note}</small>}
                      </span>
                      <div className="row-actions tight">
                        <button type="button" className="btn small ghost" onClick={() => (actions.settleRequest(r.id, false), toast('Request declined'))}>
                          Decline
                        </button>
                        <button
                          type="button"
                          className="btn small primary"
                          onClick={() => {
                            try {
                              actions.settleRequest(r.id, true)
                              toast(`Paid ${money(r.amount)} to ${c.name}`)
                            } catch (e) {
                              toast((e as Error).message, 'error')
                            }
                          }}
                        >
                          Pay
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </Section>
          )}

          <Section
            title="Cards"
            action={
              <Link to="/cards" className="link-btn">
                Manage
              </Link>
            }
          >
            <div className="mini-cards">
              {state.cards.slice(0, 3).map((c) => (
                <Link key={c.id} to={`/cards?card=${c.id}`} className="mini-card-link" aria-label={`${c.label} card`}>
                  <BankCard card={c} compact />
                  <span>{c.label}</span>
                </Link>
              ))}
            </div>
          </Section>

          <Section
            title="Vaults"
            action={
              <button type="button" className="link-btn" onClick={() => setModal('vault-new')}>
                New
              </button>
            }
          >
            <ul className="vault-list">
              {state.vaults.map((v) => (
                <li key={v.id}>
                  <button type="button" onClick={() => setVault(v)}>
                    <EmojiIcon emoji={v.emoji} size={40} />
                    <span className="vault-main">
                      <span className="vault-row">
                        <strong>{v.name}</strong>
                        <Money amount={v.saved} />
                      </span>
                      <Progress value={v.saved / v.goal} label={`${v.name} progress`} />
                      <small className="muted">
                        {Math.round((v.saved / v.goal) * 100)}% of {money(v.goal)}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>

          <Section
            title="Spent this month"
            action={
              <Link to="/analytics" className="link-btn">
                Analytics
              </Link>
            }
          >
            <Money amount={month.total} className="wealth-total" />
            <ul className="top-cats">
              {month.top.map((c) => (
                <li key={c.id}>
                  <span className="swatch" style={{ background: `var(--series-${c.slot})` }} />
                  <span>{c.label}</span>
                  <Money amount={c.value} />
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      <AddMoneyModal open={modal === 'add'} onClose={() => setModal(null)} accountId={account.id} />
      <ExchangeModal open={modal === 'exchange'} onClose={() => setModal(null)} fromId={account.id} />
      <DetailsModal open={modal === 'details'} onClose={() => setModal(null)} accountId={account.id} />
      <NewVaultModal open={modal === 'vault-new'} onClose={() => setModal(null)} />
      <VaultModal vault={vault} onClose={() => setVault(null)} />
    </div>
  )
}

function QuickAction({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" className="quick-action" onClick={onClick}>
      <span>{icon}</span>
      {label}
    </button>
  )
}

const EMOJIS = ['🎯', '🏖️', '🚗', '🏡', '🎓', '💍', '🎁', '🐶']

function NewVaultModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { actions } = useBank()
  const toast = useToast()
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [emoji, setEmoji] = useState(EMOJIS[0])
  const [error, setError] = useState<string>()
  return (
    <Modal open={open} onClose={onClose} title="New vault">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          try {
            actions.createVault(name, emoji, Number(goal))
            toast(`Vault “${name}” created`)
            setName('')
            setGoal('')
            setError(undefined)
            onClose()
          } catch (err) {
            setError((err as Error).message)
          }
        }}
      >
        <div className="emoji-pick" role="radiogroup" aria-label="Vault icon">
          {EMOJIS.map((e) => (
            <button key={e} type="button" role="radio" aria-checked={emoji === e} className={emoji === e ? 'active' : ''} onClick={() => setEmoji(e)}>
              {e}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Summer trip" maxLength={28} />
        </label>
        <label className="field">
          <span>Goal (EUR)</span>
          <input inputMode="decimal" value={goal} onChange={(e) => /^\d{0,7}(\.\d{0,2})?$/.test(e.target.value) && setGoal(e.target.value)} placeholder="2,000" />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn primary block">
          <PiggyBank size={18} /> Create vault
        </button>
      </form>
    </Modal>
  )
}

