import { useEffect, useState } from 'react'
import { ArrowDownUp, Check, Copy, CreditCard, Info } from 'lucide-react'
import type { Contact, Currency, Holding, Vault } from '../data/types'
import { convert, money, number } from '../lib/format'
import { DemoError, useBank } from '../store/BankContext'
import { useAuth } from '../auth/AuthContext'
import { AmountField, Avatar, EmojiIcon, Modal, Segmented } from './ui'
import { useToast } from './Toast'

function useFlowError() {
  const [error, setError] = useState<string | null>(null)
  const attempt = (fn: () => void) => {
    try {
      fn()
      setError(null)
      return true
    } catch (e) {
      setError(e instanceof DemoError ? e.message : 'Something went wrong')
      return false
    }
  }
  return { error, setError, attempt }
}

function AccountSelect({ value, onChange, label }: { value: string; onChange: (id: string) => void; label: string }) {
  const { state } = useBank()
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {state.accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.flag} {a.name} · {money(a.balance, a.currency)}
          </option>
        ))}
      </select>
    </label>
  )
}

function Success({ title, body, onDone }: { title: string; body: string; onDone: () => void }) {
  return (
    <div className="success">
      <div className="success-check">
        <Check size={36} strokeWidth={3} />
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      <button type="button" className="btn primary block" onClick={onDone} autoFocus>
        Done
      </button>
    </div>
  )
}

const QUICK = [25, 50, 100, 250]

export function AddMoneyModal({ open, onClose, accountId }: { open: boolean; onClose: () => void; accountId: string }) {
  const { state, actions } = useBank()
  const [acc, setAcc] = useState(accountId)
  const [value, setValue] = useState('')
  const [done, setDone] = useState(false)
  const { error, setError, attempt } = useFlowError()
  const account = state.accounts.find((a) => a.id === acc)!

  useEffect(() => {
    if (open) {
      setAcc(accountId)
      setValue('')
      setDone(false)
      setError(null)
    }
  }, [open, accountId, setError])

  return (
    <Modal open={open} onClose={onClose} title={done ? undefined : 'Add money'}>
      {done ? (
        <Success title="Money added" body={`${money(Number(value), account.currency)} is now in your ${account.name} account.`} onDone={onClose} />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (attempt(() => actions.addMoney(acc, Number(value)))) setDone(true)
          }}
        >
          <AccountSelect value={acc} onChange={setAcc} label="To" />
          <AmountField value={value} onChange={setValue} currency={account.currency} autoFocus />
          <div className="chips">
            {QUICK.map((q) => (
              <button type="button" key={q} className="chip-btn" onClick={() => setValue(String(q))}>
                {money(q, account.currency).replace('.00', '')}
              </button>
            ))}
          </div>
          <div className="source">
            <CreditCard size={18} />
            <span>
              <strong>Demo debit card •• 0001</strong>
              <small>Instant · No fee</small>
            </span>
          </div>
          {error && <p className="form-error">{error}</p>}
          <button className="btn primary block" disabled={!Number(value)}>
            Add {Number(value) ? money(Number(value), account.currency) : 'money'}
          </button>
        </form>
      )}
    </Modal>
  )
}

export function ExchangeModal({ open, onClose, fromId }: { open: boolean; onClose: () => void; fromId: string }) {
  const { state, actions } = useBank()
  const [from, setFrom] = useState(fromId)
  const [to, setTo] = useState('acc-usd')
  const [value, setValue] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const { error, setError, attempt } = useFlowError()

  useEffect(() => {
    if (open) {
      setFrom(fromId)
      setTo(fromId === 'acc-usd' ? 'acc-eur' : 'acc-usd')
      setValue('')
      setDone(null)
      setError(null)
    }
  }, [open, fromId, setError])

  const a = state.accounts.find((x) => x.id === from)!
  const b = state.accounts.find((x) => x.id === to)!
  const amount = Number(value) || 0
  const received = convert(amount, a.currency, b.currency)
  const rate = convert(1, a.currency, b.currency)

  return (
    <Modal open={open} onClose={onClose} title={done ? undefined : 'Exchange'}>
      {done ? (
        <Success title="Exchanged" body={done} onDone={onClose} />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (attempt(() => actions.exchange(from, to, amount))) setDone(`${money(amount, a.currency)} → ${money(received, b.currency)}`)
          }}
        >
          <div className="exchange-box">
            <div className="exchange-leg">
              <AccountSelect value={from} onChange={(v) => (v === to ? (setTo(from), setFrom(v)) : setFrom(v))} label="From" />
              <AmountField value={value} onChange={setValue} currency={a.currency} autoFocus />
              <small className={amount > a.balance ? 'warn' : ''}>Balance: {money(a.balance, a.currency)}</small>
            </div>
            <button
              type="button"
              className="swap-btn"
              aria-label="Swap currencies"
              onClick={() => {
                setFrom(to)
                setTo(from)
              }}
            >
              <ArrowDownUp size={18} />
            </button>
            <div className="exchange-leg">
              <AccountSelect value={to} onChange={(v) => (v === from ? (setFrom(to), setTo(v)) : setTo(v))} label="To" />
              <div className="exchange-receive">{money(received, b.currency)}</div>
              <small>Balance: {money(b.balance, b.currency)}</small>
            </div>
          </div>
          <p className="rate-line">
            <Info size={14} /> 1 {a.currency} = {number(rate, 4)} {b.currency} · demo rate, no fees
          </p>
          {error && <p className="form-error">{error}</p>}
          <button className="btn primary block" disabled={!amount || from === to}>
            Exchange
          </button>
        </form>
      )}
    </Modal>
  )
}

export function DetailsModal({ open, onClose, accountId }: { open: boolean; onClose: () => void; accountId: string }) {
  const { state } = useBank()
  const { user } = useAuth()
  const toast = useToast()
  const a = state.accounts.find((x) => x.id === accountId)!
  const rows = [
    ['Beneficiary', `${user?.firstName} ${user?.lastName}`],
    ['IBAN', a.iban],
    ['BIC / SWIFT', a.bic],
    ['Bank', 'Lumo Demo Bank (fictional)'],
    ['Currency', a.currency],
  ]
  return (
    <Modal open={open} onClose={onClose} title={`${a.flag} ${a.name} account details`}>
      <p className="muted small">These details are fictional and cannot receive real payments.</p>
      <dl className="detail-list copyable">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              {v}
              <button
                type="button"
                className="icon-btn sm"
                aria-label={`Copy ${k}`}
                onClick={() => {
                  navigator.clipboard?.writeText(v).catch(() => {})
                  toast(`${k} copied`)
                }}
              >
                <Copy size={15} />
              </button>
            </dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}

/** Send or request money from a contact: amount → review → success. */
export function SendFlow({ contact, mode, onClose }: { contact: Contact | null; mode: 'send' | 'request'; onClose: () => void }) {
  const { state, actions } = useBank()
  const [acc, setAcc] = useState('acc-eur')
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [step, setStep] = useState<'amount' | 'review' | 'done'>('amount')
  const { error, setError, attempt } = useFlowError()

  useEffect(() => {
    setAcc('acc-eur')
    setValue('')
    setNote('')
    setStep('amount')
    setError(null)
  }, [contact, mode, setError])

  if (!contact) return null
  const account = state.accounts.find((a) => a.id === acc)!
  const currency: Currency = mode === 'request' ? 'EUR' : account.currency
  const amount = Number(value) || 0
  const over = mode === 'send' && amount > account.balance

  return (
    <Modal open onClose={onClose} title={step === 'done' ? undefined : mode === 'send' ? `Send to ${contact.name.split(' ')[0]}` : `Request from ${contact.name.split(' ')[0]}`}>
      {step === 'done' ? (
        <Success
          title={mode === 'send' ? 'Sent!' : 'Request sent'}
          body={mode === 'send' ? `${money(amount, currency)} is on its way to ${contact.name}.` : `We’ve asked ${contact.name} for ${money(amount, currency)}.`}
          onDone={onClose}
        />
      ) : step === 'amount' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (over) return setError(`Insufficient demo funds in your ${account.currency} account`)
            setError(null)
            setStep('review')
          }}
        >
          <div className="recipient">
            <Avatar name={contact.name} color={contact.color} size={56} />
            <strong>{contact.name}</strong>
            <span className="muted">{contact.handle}</span>
          </div>
          <AmountField value={value} onChange={setValue} currency={currency} autoFocus />
          {mode === 'send' ? (
            <AccountSelect value={acc} onChange={setAcc} label="From" />
          ) : (
            <p className="muted small center">Requests are paid into your Euro account.</p>
          )}
          <label className="field">
            <span>Note (optional)</span>
            <input value={note} maxLength={60} onChange={(e) => setNote(e.target.value)} placeholder="What’s it for?" />
          </label>
          {(error || over) && <p className="form-error">{error ?? `Insufficient demo funds in your ${account.currency} account`}</p>}
          <button className="btn primary block" disabled={!amount || over}>
            Continue
          </button>
        </form>
      ) : (
        <div className="review">
          <div className="recipient">
            <Avatar name={contact.name} color={contact.color} size={56} />
            <span className="muted">{mode === 'send' ? 'You’re sending' : 'You’re requesting'}</span>
            <strong className="review-amount">{money(amount, currency)}</strong>
          </div>
          <dl className="detail-list">
            <div>
              <dt>{mode === 'send' ? 'To' : 'From'}</dt>
              <dd>
                {contact.name} · {contact.handle}
              </dd>
            </div>
            {mode === 'send' && (
              <div>
                <dt>From</dt>
                <dd>
                  {account.flag} {account.name}
                </dd>
              </div>
            )}
            <div>
              <dt>Fee</dt>
              <dd>Free</dd>
            </div>
            <div>
              <dt>Arrives</dt>
              <dd>Instantly</dd>
            </div>
            {note && (
              <div>
                <dt>Note</dt>
                <dd>{note}</dd>
              </div>
            )}
          </dl>
          {error && <p className="form-error">{error}</p>}
          <div className="row-actions">
            <button type="button" className="btn ghost" onClick={() => setStep('amount')}>
              Back
            </button>
            <button
              type="button"
              className="btn primary"
              autoFocus
              onClick={() => {
                if (attempt(() => (mode === 'send' ? actions.send(contact.id, acc, amount, note || undefined) : actions.request(contact.id, amount, note || undefined)))) setStep('done')
              }}
            >
              {mode === 'send' ? `Send ${money(amount, currency)}` : 'Send request'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

export function TradeModal({ holding, onClose }: { holding: Holding | null; onClose: () => void }) {
  const { state, actions } = useBank()
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const [value, setValue] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const { error, setError, attempt } = useFlowError()

  useEffect(() => {
    setSide('buy')
    setValue('')
    setDone(null)
    setError(null)
  }, [holding, setError])

  if (!holding) return null
  const h = state.holdings.find((x) => x.id === holding.id) ?? holding
  const amount = Number(value) || 0
  const qty = amount / h.price
  const eur = state.accounts.find((a) => a.id === 'acc-eur')!
  const owned = h.quantity * h.price
  const dp = h.kind === 'crypto' ? 6 : 4

  return (
    <Modal open onClose={onClose} title={done ? undefined : `${h.name} (${h.symbol})`}>
      {done ? (
        <Success title="Order filled" body={done} onDone={onClose} />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (attempt(() => actions.trade(h.id, side === 'buy' ? amount : -amount)))
              setDone(`${side === 'buy' ? 'Bought' : 'Sold'} ${number(qty, dp)} ${h.symbol} for ${money(amount)} (demo).`)
          }}
        >
          <Segmented
            label="Order side"
            value={side}
            onChange={(v) => {
              setSide(v)
              setError(null)
            }}
            options={[
              { value: 'buy', label: 'Buy' },
              { value: 'sell', label: 'Sell' },
            ]}
          />
          <p className="muted small center">
            Price {money(h.price)} · You hold {number(h.quantity, dp)} {h.symbol} ({money(owned)})
          </p>
          <AmountField value={value} onChange={setValue} currency="EUR" autoFocus />
          <p className="muted small center">≈ {number(qty, dp)} {h.symbol}</p>
          {side === 'sell' && (
            <div className="chips">
              {[0.25, 0.5, 1].map((f) => (
                <button key={f} type="button" className="chip-btn" onClick={() => setValue((Math.floor(owned * f * 100) / 100).toString())}>
                  {f === 1 ? 'Max' : `${f * 100}%`}
                </button>
              ))}
            </div>
          )}
          <p className="muted small center">{side === 'buy' ? `Paid from Euro account · ${money(eur.balance)} available` : 'Proceeds go to your Euro account'}</p>
          {error && <p className="form-error">{error}</p>}
          <button className={`btn block ${side === 'buy' ? 'primary' : 'danger'}`} disabled={!amount}>
            {side === 'buy' ? 'Buy' : 'Sell'} {amount ? money(amount) : ''}
          </button>
          <p className="disclaimer">Simulated prices for fictional assets. Not investment advice.</p>
        </form>
      )}
    </Modal>
  )
}

export function VaultModal({ vault, onClose }: { vault: Vault | null; onClose: () => void }) {
  const { state, actions } = useBank()
  const [dir, setDir] = useState<'in' | 'out'>('in')
  const [value, setValue] = useState('')
  const { error, setError, attempt } = useFlowError()
  const toast = useToast()

  useEffect(() => {
    setDir('in')
    setValue('')
    setError(null)
  }, [vault, setError])

  if (!vault) return null
  const v = state.vaults.find((x) => x.id === vault.id) ?? vault
  const amount = Number(value) || 0
  return (
    <Modal open onClose={onClose} title={`${v.emoji} ${v.name}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (attempt(() => actions.moveToVault(v.id, dir === 'in' ? amount : -amount))) {
            toast(dir === 'in' ? `${money(amount)} added to ${v.name}` : `${money(amount)} withdrawn`)
            onClose()
          }
        }}
      >
        <div className="vault-summary">
          <EmojiIcon emoji={v.emoji} size={56} />
          <strong>{money(v.saved)}</strong>
          <span className="muted">of {money(v.goal)} goal · {Math.round((v.saved / v.goal) * 100)}%</span>
        </div>
        <Segmented
          label="Direction"
          value={dir}
          onChange={setDir}
          options={[
            { value: 'in', label: 'Add' },
            { value: 'out', label: 'Withdraw' },
          ]}
        />
        <AmountField value={value} onChange={setValue} currency="EUR" autoFocus />
        <p className="muted small center">{dir === 'in' ? 'From' : 'To'} your Euro account · {money(state.accounts.find((a) => a.id === 'acc-eur')!.balance)} available</p>
        {error && <p className="form-error">{error}</p>}
        <button className="btn primary block" disabled={!amount}>
          {dir === 'in' ? 'Add to vault' : 'Withdraw'}
        </button>
      </form>
    </Modal>
  )
}
