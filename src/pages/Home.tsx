import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeftRight, Dices, Info, LineChart, Send } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { useAuth } from '../auth/AuthContext'
import { convert, money, SPEND_CATEGORIES } from '../lib/format'
import { CurrencyBadge, ICONS, IconWell } from '../components/icons'
import { BigBalance, Money, Modal, Progress, Section, Avatar } from '../components/ui'
import { TransactionList } from '../components/Transactions'
import { DetailsModal, ExchangeModal, VaultModal } from '../components/Flows'
import { UitkeringCard } from '../components/Uitkering'
import { NewsSection } from './News'
import { QuestCard } from './Quests'
import { useMarket } from '../store/Market'
import { BankCard } from '../components/BankCard'
import { useToast } from '../components/Toast'
import type { IconKey, Vault } from '../data/types'

export default function HomePage() {
  const { state, actions, totalEur } = useBank()
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [index, setIndex] = useState(0)
  const [modal, setModal] = useState<'exchange' | 'details' | 'vault-new' | null>(null)
  const { portfolio } = useMarket()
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

  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  const heroCard = state.cards.find((c) => c.accountId === account.id && !c.frozen) ?? state.cards.find((c) => c.accountId === account.id) ?? state.cards[0]
  const { monthIn, monthOut } = useMemo(() => {
    const start = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
    let monthIn = 0
    let monthOut = 0
    for (const t of accountTx) {
      if (t.status === 'declined' || new Date(t.date).getTime() < start) continue
      if (t.amount > 0) monthIn += t.amount
      else monthOut += t.amount
    }
    return { monthIn, monthOut }
  }, [accountTx])
  const incoming = state.requests.filter((r) => r.direction === 'incoming')

  return (
    <div className="page home">
      <div className="home-grid">
        <div className="col">
          <section className="hero" aria-label="Account balance">
            <div className="hero-main">
              <div className="hero-top">
                <span className="hero-date">{today}</span>
                {state.accounts.length > 1 && (
                  <div className="segmented" role="tablist" aria-label="Accounts">
                    {state.accounts.map((a, i) => (
                      <button key={a.id} type="button" role="tab" aria-selected={i === index} className={i === index ? 'active' : ''} onClick={() => setIndex(i)}>
                        {a.currency}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="hero-balance">
                <span className="hero-label">
                  <CurrencyBadge currency={account.currency} size={18} />
                  {account.name} account
                </span>
                <BigBalance amount={account.balance} currency={account.currency} />
                <span className="hero-sub">
                  This month <span className={monthIn > 0 ? 'pos' : ''}>{money(monthIn, account.currency, { sign: monthIn > 0 })}</span> in · {money(-monthOut, account.currency)} out
                </span>
              </div>
              <div className="quick-actions">
                <QuickAction primary icon={<Dices size={18} />} label="Casino" onClick={() => navigate('/casino')} />
                {state.accounts.length > 1 ? (
                  <QuickAction icon={<ArrowLeftRight size={18} />} label="Exchange" onClick={() => setModal('exchange')} />
                ) : (
                  <QuickAction icon={<LineChart size={18} />} label="Markets" onClick={() => navigate('/markets')} />
                )}
                <QuickAction icon={<Send size={18} />} label="Send" onClick={() => navigate('/payments')} />
                <QuickAction icon={<Info size={18} />} label="Details" onClick={() => setModal('details')} />
              </div>
            </div>
            {heroCard && (
              <Link to={`/cards?card=${heroCard.id}`} className="hero-card" aria-label={`${heroCard.label} card`}>
                <BankCard card={heroCard} holder={`${user?.firstName} ${user?.lastName}`} />
              </Link>
            )}
          </section>

          <NewsSection />

          <Section
            title="Transactions"
            action={
              <Link to={`/transactions?account=${account.id}`} className="link-btn">
                See all
              </Link>
            }
          >
            {accountTx.length ? <TransactionList items={accountTx} limit={8} /> : <p className="muted">No transactions yet</p>}
          </Section>
        </div>

        <div className="col side">
          <QuestCard />

          <Section>
            <UitkeringCard />
          </Section>

          <Section title="Total wealth">
            <div className="wealth">
              <Money amount={totalEur + state.vaults.reduce((s, v) => s + v.saved, 0) + portfolio.value} className="wealth-total" />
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
                  <Money amount={portfolio.value} />
                </li>
              </ul>
              {state.accounts.length > 1 && (
              <div className="account-chips">
                {state.accounts.map((a, i) => (
                  <button key={a.id} type="button" className={`account-chip ${i === index ? 'active' : ''}`} onClick={() => setIndex(i)} aria-pressed={i === index}>
                    <CurrencyBadge currency={a.currency} size={32} />
                    <span className="account-chip-name">
                      {a.name}
                      <small>{a.currency}</small>
                    </span>
                    <Money amount={a.balance} currency={a.currency} className="account-chip-value" />
                  </button>
                ))}
              </div>
              )}
            </div>
          </Section>

          {incoming.length > 0 && (
            <Section title="Requests">
              <ul className="request-list">
                {incoming.map((r) => {
                  const c = state.contacts.find((x) => x.id === r.contactId)!
                  return (
                    <li key={r.id}>
                      <Avatar name={c.name} size={40} />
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
            {state.vaults.length === 0 && <p className="muted">Set money aside for a goal. Create your first vault</p>}
            <ul className="vault-list">
              {state.vaults.map((v) => (
                <li key={v.id}>
                  <button type="button" onClick={() => setVault(v)}>
                    <IconWell icon={v.icon} size={40} />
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
            {month.top.length === 0 && <p className="muted small">Nothing spent on shopping, food or bills yet this month</p>}
            <ul className="rank-list">
              {month.top.map((c) => (
                <li key={c.id}>
                  <span className="rank-label">{c.label}</span>
                  <Money amount={c.value} className="rank-value" />
                  <span className="rank-bar" aria-hidden>
                    <span style={{ transform: `scaleX(${c.value / (month.top[0]?.value || 1)})` }} />
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      <ExchangeModal open={modal === 'exchange'} onClose={() => setModal(null)} fromId={account.id} />
      <DetailsModal open={modal === 'details'} onClose={() => setModal(null)} accountId={account.id} />
      <NewVaultModal open={modal === 'vault-new'} onClose={() => setModal(null)} />
      <VaultModal vault={vault} onClose={() => setVault(null)} />
    </div>
  )
}

function QuickAction({ icon, label, onClick, primary }: { icon: ReactNode; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button type="button" className={`quick-action ${primary ? 'primary' : ''}`} onClick={onClick}>
      <span>{icon}</span>
      {label}
    </button>
  )
}

const VAULT_ICONS: IconKey[] = ['target', 'palm', 'car', 'home', 'graduation', 'gift', 'laptop', 'umbrella']

function NewVaultModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { actions } = useBank()
  const toast = useToast()
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [icon, setIcon] = useState<IconKey>(VAULT_ICONS[0])
  const [error, setError] = useState<string>()
  return (
    <Modal open={open} onClose={onClose} title="New vault">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          try {
            actions.createVault(name, icon, Number(goal))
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
        <div className="icon-pick" role="radiogroup" aria-label="Vault icon">
          {VAULT_ICONS.map((k) => {
            const Icon = ICONS[k]
            return (
              <button key={k} type="button" role="radio" aria-checked={icon === k} aria-label={k} className={icon === k ? 'active' : ''} onClick={() => setIcon(k)}>
                <Icon size={18} />
              </button>
            )
          })}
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
          Create vault
        </button>
      </form>
    </Modal>
  )
}

