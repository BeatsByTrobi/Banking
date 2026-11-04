import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Snowflake, Eye, EyeOff, Copy, Plus, Globe, Wifi, Banknote, ShoppingCart, Trash2, Gauge } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { useAuth } from '../auth/AuthContext'
import { convert, money } from '../lib/format'
import { BankCard, DESIGNS } from '../components/BankCard'
import { Modal, Money, Progress, Section, Toggle } from '../components/ui'
import { Passcode } from '../components/Passcode'
import { TransactionList } from '../components/Transactions'
import { useToast } from '../components/Toast'
import type { CardDesign, CardSettings } from '../data/types'

const SETTINGS: { key: keyof CardSettings; label: string; hint: string; icon: typeof Globe }[] = [
  { key: 'online', label: 'Online payments', hint: 'Shopping on websites and in apps', icon: ShoppingCart },
  { key: 'contactless', label: 'Contactless', hint: 'Tap to pay in shops', icon: Wifi },
  { key: 'atm', label: 'ATM withdrawals', hint: 'Cash from cash machines', icon: Banknote },
  { key: 'abroad', label: 'Payments abroad', hint: 'Use your card in other countries', icon: Globe },
]

export default function CardsPage() {
  const { state, actions } = useBank()
  const { user, verifyPasscode } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('card') ?? state.cards[0]?.id
  const card = state.cards.find((c) => c.id === selectedId) ?? state.cards[0]
  const [revealed, setRevealed] = useState(false)
  const [askPass, setAskPass] = useState(false)
  const [passError, setPassError] = useState<string>()
  const [creating, setCreating] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    setRevealed(false)
  }, [card?.id])
  useEffect(() => {
    if (!revealed) return
    const t = window.setTimeout(() => setRevealed(false), 30_000)
    return () => window.clearTimeout(t)
  }, [revealed])

  const spent = useMemo(() => {
    if (!card) return 0
    const start = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
    return state.transactions
      .filter((t) => t.cardId === card.id && t.amount < 0 && t.status !== 'declined' && new Date(t.date).getTime() >= start)
      .reduce((s, t) => s - convert(t.amount, t.currency, 'EUR'), 0)
  }, [state.transactions, card])

  const cardTx = useMemo(() => (card ? state.transactions.filter((t) => t.cardId === card.id) : []), [state.transactions, card])

  if (!card) {
    return (
      <div className="page">
        <header className="page-head">
          <h1>Cards</h1>
        </header>
        <button type="button" className="btn primary" onClick={() => setCreating(true)}>
          <Plus size={18} /> New virtual card
        </button>
        <NewCardModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => setParams({ card: id })} />
      </div>
    )
  }

  const account = state.accounts.find((a) => a.id === card.accountId)!

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Cards</h1>
          <p className="muted">Freeze, reveal and control your demo cards.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => setCreating(true)}>
          <Plus size={18} /> New card
        </button>
      </header>

      <div className="card-picker" role="tablist" aria-label="Your cards">
        {state.cards.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={c.id === card.id} className={c.id === card.id ? 'active' : ''} onClick={() => setParams({ card: c.id }, { replace: true })}>
            <BankCard card={c} compact />
            <span>{c.label}</span>
          </button>
        ))}
      </div>

      <div className="two-col">
        <div className="col">
          <Section className="card-stage">
            <div className="card-stage-inner">
              <BankCard card={card} revealed={revealed} holder={`${user?.firstName} ${user?.lastName}`} />
              <div className="card-meta">
                <strong>{card.label}</strong>
                <span className="muted">
                  {card.kind === 'virtual' ? 'Virtual' : 'Physical'} card · {account.flag} {account.currency} account
                </span>
              </div>
            </div>
            <div className="card-actions">
              <button type="button" className={`card-action ${card.frozen ? 'on' : ''}`} onClick={() => (actions.toggleFreeze(card.id), toast(card.frozen ? 'Card unfrozen' : 'Card frozen'))} aria-pressed={card.frozen}>
                <span>
                  <Snowflake size={20} />
                </span>
                {card.frozen ? 'Unfreeze' : 'Freeze'}
              </button>
              <button
                type="button"
                className="card-action"
                onClick={() => {
                  if (revealed) return setRevealed(false)
                  setPassError(undefined)
                  setAskPass(true)
                }}
              >
                <span>{revealed ? <EyeOff size={20} /> : <Eye size={20} />}</span>
                {revealed ? 'Hide details' : 'Show details'}
              </button>
              <button
                type="button"
                className="card-action"
                disabled={!revealed}
                title={revealed ? undefined : 'Show details first'}
                onClick={() => {
                  navigator.clipboard?.writeText(card.number.replace(/\s/g, '')).catch(() => {})
                  toast('Card number copied')
                }}
              >
                <span>
                  <Copy size={20} />
                </span>
                Copy number
              </button>
              {card.kind === 'virtual' && (
                <button type="button" className="card-action danger" onClick={() => setConfirmDelete(true)}>
                  <span>
                    <Trash2 size={20} />
                  </span>
                  Terminate
                </button>
              )}
            </div>
          </Section>

          <Section title="Card transactions">{cardTx.length ? <TransactionList items={cardTx} limit={10} /> : <p className="muted">No payments with this card yet.</p>}</Section>
        </div>

        <div className="col side">
          <Section title={<><Gauge size={18} /> Monthly spending limit</>}>
            <div className="limit">
              <div className="limit-row">
                <Money amount={spent} className="limit-spent" />
                <span className="muted">of {money(card.monthlyLimit)}</span>
              </div>
              <Progress value={spent / card.monthlyLimit} label="Spending limit used" />
              <label className="field">
                <span>Limit: {money(card.monthlyLimit)}</span>
                <input type="range" min={100} max={5000} step={50} value={card.monthlyLimit} onChange={(e) => actions.setCardLimit(card.id, Number(e.target.value))} />
              </label>
            </div>
          </Section>

          <Section title="Security">
            <ul className="settings-list">
              {SETTINGS.map(({ key, label, hint, icon: Icon }) => (
                <li key={key}>
                  <span className="setting-icon">
                    <Icon size={18} />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <small>{hint}</small>
                  </span>
                  <Toggle checked={card.settings[key]} label={label} disabled={card.frozen} onChange={(v) => actions.setCardSetting(card.id, key, v)} />
                </li>
              ))}
            </ul>
            {card.frozen && <p className="muted small">Unfreeze the card to change these settings.</p>}
          </Section>
        </div>
      </div>

      <Modal open={askPass} onClose={() => setAskPass(false)} title="Confirm it’s you">
        <p className="muted center">Enter your passcode to reveal card details.</p>
        <Passcode
          error={passError}
          onComplete={(code) => {
            if (verifyPasscode(code)) {
              setRevealed(true)
              setAskPass(false)
              return true
            }
            setPassError('Incorrect passcode. Demo passcode: 1234')
            return false
          }}
        />
      </Modal>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Terminate card?">
        <p className="muted">“{card.label}” will stop working immediately. This can’t be undone (but it’s only a demo).</p>
        <div className="row-actions">
          <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>
            Keep card
          </button>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              actions.deleteCard(card.id)
              setConfirmDelete(false)
              setParams({}, { replace: true })
              toast('Card terminated')
            }}
          >
            Terminate
          </button>
        </div>
      </Modal>

      <NewCardModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => setParams({ card: id })} />
    </div>
  )
}

function NewCardModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { actions } = useBank()
  const toast = useToast()
  const [label, setLabel] = useState('')
  const [design, setDesign] = useState<CardDesign>('mint')
  return (
    <Modal open={open} onClose={onClose} title="New virtual card">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const id = actions.createCard(label, design)
          toast('Virtual card created')
          setLabel('')
          onCreated(id)
          onClose()
        }}
      >
        <div className="new-card-preview">
          <BankCard card={{ design, number: '4000 0000 0000 0000', expiry: '00/00', cvv: '000', frozen: false, label: label || 'Virtual card', kind: 'virtual' }} />
        </div>
        <div className="design-pick" role="radiogroup" aria-label="Card design">
          {(Object.keys(DESIGNS) as CardDesign[]).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={design === d} aria-label={DESIGNS[d].label} className={design === d ? 'active' : ''} style={{ background: DESIGNS[d].bg }} onClick={() => setDesign(d)} />
          ))}
        </div>
        <label className="field">
          <span>Card name</span>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Subscriptions" maxLength={24} />
        </label>
        <button className="btn primary block">Create card</button>
      </form>
    </Modal>
  )
}
