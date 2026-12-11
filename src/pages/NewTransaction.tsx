import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { money, relative } from '../lib/format'
import { Section } from '../components/ui'
import { TxIcon } from '../components/icons'
import { TransactionComposer } from '../components/TransactionComposer'
import { useToast } from '../components/Toast'

/** Players book their own transactions and set their own balance. */
export default function NewTransactionPage() {
  const { state, actions } = useBank()
  const toast = useToast()
  const [accountId, setAccountId] = useState(state.accounts[0]?.id ?? 'acc-eur')
  const [target, setTarget] = useState('')
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string>()
  const account = state.accounts.find((a) => a.id === accountId) ?? state.accounts[0]
  const own = state.transactions.filter((t) => t.own).slice(0, 30)

  return (
    <div className="page">
      <header className="page-head">
        <Link to="/transactions" className="link-btn">
          <ArrowLeft size={16} /> Transactions
        </Link>
        <h1>New transaction</h1>
        <p className="muted">Add a purchase, subscription or payment to your own account. Your balance changes with it</p>
      </header>

      <div className="tx-builder">
        <TransactionComposer
          accounts={state.accounts}
          effect={(c, currency) => `Your balance goes ${c.direction === 'in' ? 'up' : 'down'} by ${money(c.value, currency)}.`}
          submitLabel={() => 'Add transaction'}
          onSubmit={(c) => {
            try {
              actions.addTransaction(c.accountId, c.amount, c.tx)
              const currency = state.accounts.find((a) => a.id === c.accountId)?.currency ?? 'EUR'
              toast(`${c.tx.title} ${money(c.amount, currency, { sign: true })} added`)
              return true
            } catch (e) {
              toast((e as Error).message, 'error')
              return false
            }
          }}
        />

        <div className="col tx-history">
          <Section title="Set your balance">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                try {
                  const diff = actions.setBalance(account.id, Number(target.replace(',', '.')), label)
                  toast(`Balance set to ${money(Number(target.replace(',', '.')), account.currency)} (${money(diff, account.currency, { sign: true })})`)
                  setTarget('')
                  setLabel('')
                  setError(undefined)
                } catch (err) {
                  setError((err as Error).message)
                }
              }}
            >
              {state.accounts.length > 1 && (
                <label className="field">
                  <span>Account</span>
                  <select value={account.id} onChange={(e) => setAccountId(e.target.value)}>
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p className="muted small tx-note">Now {money(account.balance, account.currency)}. The difference is booked as one transaction.</p>
              <div className="field-row">
                <label className="field">
                  <span>New balance</span>
                  <input inputMode="decimal" value={target} onChange={(e) => /^-?\d{0,10}([.,]\d{0,2})?$/.test(e.target.value) && setTarget(e.target.value)} placeholder="2500.00" />
                </label>
                <label className="field">
                  <span>Shown as</span>
                  <input value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder="Balance adjustment" />
                </label>
              </div>
              {error && <p className="form-error">{error}</p>}
              <button className="btn block" disabled={target === '' || target === '-' || !Number.isFinite(Number(target.replace(',', '.')))}>
                Set balance
              </button>
            </form>
          </Section>

          <Section title="Made by you">
            {own.length ? (
              <ul className="admin-tx booked">
                {own.map((t) => (
                  <li key={t.id}>
                    <TxIcon t={t} size={36} />
                    <span>
                      <strong>{t.title}</strong>
                      <small>
                        {t.subtitle ? `${t.subtitle} · ` : ''}
                        {relative(t.date)}
                        {t.status !== 'completed' ? ` · ${t.status}` : ''}
                      </small>
                    </span>
                    <span className="booked-side">
                      <span className={`mono ${t.amount > 0 ? 'pos' : ''} ${t.status === 'declined' ? 'struck' : ''}`}>{money(t.amount, t.currency, { sign: true })}</span>
                      <button
                        type="button"
                        className="icon-btn sm"
                        aria-label={`Delete ${t.title}`}
                        title="Delete and undo"
                        onClick={() => {
                          try {
                            actions.deleteTransaction(t.id)
                            toast(`${t.title} deleted`)
                          } catch (e) {
                            toast((e as Error).message, 'error')
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Transactions you add show up here. Deleting one also undoes it on your balance.</p>
            )}
          </Section>
        </div>
      </div>
    </div>
  )
}
