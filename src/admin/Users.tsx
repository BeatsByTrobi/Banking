import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, UserX, UserCheck, KeyRound, Trash2, Send, ArrowLeftRight } from 'lucide-react'
import { api, type Grant, type ServerUser } from '../lib/api'
import { CATEGORY_LABEL, money, relative } from '../lib/format'
import type { Transaction } from '../data/types'
import { Avatar, Empty, Modal, Section } from '../components/ui'
import { useToast } from '../components/Toast'
import { useAdminData } from './Admin'

type Row = ServerUser & { balance: number | null; pendingGrants: number }
interface Detail {
  user: ServerUser
  bank: {
    balance: number | null
    accounts: { name: string; currency: string; balance: number }[]
    transactions: Transaction[]
    casinoNet: number
    updatedAt: string | null
  }
  grants: Grant[]
}

export default function AdminUsers() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const { data, error, reload } = useAdminData<Row[]>(`/admin/users?q=${encodeURIComponent(query)}`)
  const openId = params.get('open')

  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q), 250)
    return () => window.clearTimeout(t)
  }, [q])

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Players</h1>
          <p className="muted">{data ? `${data.length} ${data.length === 1 ? 'player' : 'players'}` : 'Everyone with a Larp Bank account'}</p>
        </div>
      </header>
      <Section>
        <label className="search inline">
          <Search size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email" aria-label="Search players" />
        </label>
        {error && <div className="notice">{error}</div>}
        {data && data.length === 0 ? (
          <Empty icon={<Search size={24} />} title={query ? 'No players match' : 'No players yet'} body={query ? undefined : 'Players appear here as soon as they sign up.'} />
        ) : (
          <div className="table-wrap">
            <table className="data-table admin-table">
              <thead>
                <tr>
                  <th scope="col">Player</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last seen</th>
                  <th scope="col" className="num">
                    Balance
                  </th>
                </tr>
              </thead>
              <tbody>
                {data?.map((u) => (
                  <tr key={u.id} onClick={() => setParams({ open: u.id })} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setParams({ open: u.id })}>
                    <td>
                      <span className="player-cell">
                        <Avatar name={`${u.firstName} ${u.lastName}`} size={32} />
                        <span>
                          <strong>
                            {u.firstName} {u.lastName}
                          </strong>
                          <small>{u.email}</small>
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className={`status ${u.status === 'suspended' ? 'declined' : 'ok'}`}>{u.status === 'suspended' ? 'Suspended' : 'Active'}</span>
                    </td>
                    <td className="muted">{u.lastSeenAt ? relative(u.lastSeenAt) : 'Never'}</td>
                    <td className="num">
                      {u.balance === null ? '—' : money(u.balance)}
                      {u.pendingGrants > 0 && <small className="pending-tag">{u.pendingGrants} pending</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      {openId && <PlayerDrawer id={openId} onClose={() => setParams({})} onChange={reload} />}
    </div>
  )
}

function PlayerDrawer({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => void }) {
  const { data, error, reload } = useAdminData<Detail>(`/admin/users/${id}`)
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState({ title: '', body: '' })
  const [passcode, setPasscode] = useState('')
  const [confirm, setConfirm] = useState<'delete' | null>(null)
  const refresh = () => {
    reload()
    onChange()
  }
  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn()
      toast(done)
      refresh()
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const u = data?.user
  return (
    <Modal open onClose={onClose} title={u ? `${u.firstName} ${u.lastName}` : 'Player'} wide>
      {error && <div className="notice">{error}</div>}
      {!data || !u ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="drawer">
          <p className="muted small">
            {u.email} · joined {relative(u.createdAt)} · {u.status === 'suspended' ? 'suspended' : 'active'}
            {data.bank.updatedAt && ` · bank synced ${relative(data.bank.updatedAt)}`}
          </p>

          <div className="stat-tiles three">
            <div className="stat-tile">
              <small>Euro balance</small>
              <span className="stat-value">{data.bank.balance === null ? '—' : money(data.bank.balance)}</span>
            </div>
            <div className="stat-tile">
              <small>Casino result</small>
              <span className={`stat-value ${data.bank.casinoNet < 0 ? 'neg' : data.bank.casinoNet > 0 ? 'pos' : ''}`}>{money(data.bank.casinoNet, 'EUR', { sign: true })}</span>
            </div>
            <div className="stat-tile">
              <small>Waiting for sync</small>
              <span className="stat-value">{data.grants.length}</span>
              <span className="muted small">{data.grants.length ? money(data.grants.reduce((s, g) => s + g.amount, 0), 'EUR', { sign: true }) : 'Nothing queued'}</span>
            </div>
          </div>

          <form
            className="admin-form"
            onSubmit={(e) => {
              e.preventDefault()
              act(() => api('POST', `/admin/users/${u.id}/grant`, { amount: Number(amount.replace(',', '.')), reason }), 'Adjustment queued')
              setAmount('')
              setReason('')
            }}
          >
            <div className="admin-form-head">
              <h3>Pay or charge</h3>
              <Link to={`/admin/transactions?player=${u.id}`} className="btn small">
                <ArrowLeftRight size={16} /> Book a brand transaction
              </Link>
            </div>
            <div className="field-row three">
              <label className="field">
                <span>Amount (€)</span>
                <input inputMode="decimal" value={amount} onChange={(e) => /^-?\d{0,7}([.,]\d{0,2})?$/.test(e.target.value) && setAmount(e.target.value)} placeholder="250" />
              </label>
              <label className="field">
                <span>Reason shown to the player</span>
                <input value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="Reward for finding the stolen ledger" />
              </label>
              <button className="btn primary" disabled={!Number(amount.replace(',', '.'))}>
                {Number(amount.replace(',', '.')) < 0 ? 'Charge' : 'Pay'}
              </button>
            </div>
            <p className="muted small">Use a negative amount to charge. It lands in the player’s account the next time their app syncs (within about 20 seconds when they’re online).</p>
            {data.grants.length > 0 && (
              <ul className="pending-list">
                {data.grants.map((g) => (
                  <li key={g.id}>
                    <span>{g.tx?.title ?? g.reason}{g.tx?.subtitle ? ` · ${g.tx.subtitle}` : ''}</span>
                    <span className="mono">{money(g.amount, 'EUR', { sign: true })}</span>
                    <small>waiting for sync</small>
                  </li>
                ))}
              </ul>
            )}
          </form>

          <form
            className="admin-form"
            onSubmit={(e) => {
              e.preventDefault()
              act(() => api('POST', '/admin/notifications', { title: msg.title, body: msg.body, audience: [u.id] }), 'Message sent')
              setMsg({ title: '', body: '' })
            }}
          >
            <h3>Send a message</h3>
            <label className="field">
              <span>Title</span>
              <input value={msg.title} maxLength={120} onChange={(e) => setMsg({ ...msg, title: e.target.value })} />
            </label>
            <label className="field">
              <span>Message</span>
              <textarea rows={3} value={msg.body} maxLength={2000} onChange={(e) => setMsg({ ...msg, body: e.target.value })} />
            </label>
            <button className="btn" disabled={!msg.title.trim()}>
              <Send size={16} /> Send to {u.firstName}
            </button>
          </form>

          <section className="admin-form">
            <h3>Recent transactions</h3>
            {data.bank.transactions.length ? (
              <ul className="admin-tx">
                {data.bank.transactions.map((t) => (
                  <li key={t.id}>
                    <span>
                      <strong>{t.title}</strong>
                      <small>
                        {CATEGORY_LABEL[t.category] ?? t.category} · {relative(t.date)}
                      </small>
                    </span>
                    <span className={`mono ${t.amount > 0 ? 'pos' : ''}`}>{money(t.amount, t.currency, { sign: true })}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No activity yet</p>
            )}
          </section>

          <section className="admin-form">
            <h3>Account</h3>
            <div className="row-actions start wrap">
              {u.status === 'suspended' ? (
                <button type="button" className="btn" onClick={() => act(() => api('POST', `/admin/users/${u.id}/status`, { status: 'active' }), 'Player reactivated')}>
                  <UserCheck size={16} /> Reactivate
                </button>
              ) : (
                <button type="button" className="btn" onClick={() => act(() => api('POST', `/admin/users/${u.id}/status`, { status: 'suspended' }), 'Player suspended')}>
                  <UserX size={16} /> Suspend
                </button>
              )}
              <span className="inline-form">
                <input aria-label="New passcode" inputMode="numeric" maxLength={4} value={passcode} onChange={(e) => /^\d{0,4}$/.test(e.target.value) && setPasscode(e.target.value)} placeholder="New passcode" />
                <button
                  type="button"
                  className="btn"
                  disabled={passcode.length !== 4}
                  onClick={() => {
                    act(() => api('POST', `/admin/users/${u.id}/passcode`, { passcode }), 'Passcode reset')
                    setPasscode('')
                  }}
                >
                  <KeyRound size={16} /> Reset passcode
                </button>
              </span>
              <button type="button" className="btn danger" onClick={() => setConfirm('delete')}>
                <Trash2 size={16} /> Delete
              </button>
            </div>
            {confirm === 'delete' && (
              <div className="confirm">
                <p>
                  Delete {u.firstName}’s account and everything in it? This can’t be undone.
                </p>
                <div className="row-actions start">
                  <button type="button" className="btn" onClick={() => setConfirm(null)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={async () => {
                      try {
                        await api('DELETE', `/admin/users/${u.id}`)
                        toast('Player deleted')
                        onChange()
                        onClose()
                      } catch (e) {
                        toast((e as Error).message, 'error')
                      }
                    }}
                  >
                    Delete for good
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </Modal>
  )
}
