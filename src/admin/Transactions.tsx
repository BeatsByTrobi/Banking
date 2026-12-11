import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, Search, X } from 'lucide-react'
import { api, type Grant, type ServerUser } from '../lib/api'
import { money, relative } from '../lib/format'
import { CATEGORY_ICON } from '../lib/brands'
import type { Category } from '../data/types'
import { Avatar, Section, Segmented } from '../components/ui'
import { TxIcon } from '../components/icons'
import { TransactionComposer } from '../components/TransactionComposer'
import { useToast } from '../components/Toast'
import { useAdminData } from './Admin'

type AdminTx = Grant & { deliveredAt: string | null; player: { id: string; name: string }; by: string | null }

export default function AdminTransactions() {
  const [params] = useSearchParams()
  const players = useAdminData<(ServerUser & { balance: number | null })[]>('/admin/users')
  const history = useAdminData<AdminTx[]>('/admin/transactions?limit=60')
  const toast = useToast()

  const [audience, setAudience] = useState<'some' | 'all'>('some')
  const [picked, setPicked] = useState<string[]>(() => (params.get('player') ? [params.get('player')!] : []))
  const [q, setQ] = useState('')

  const playerList = useMemo(
    () => (players.data ?? []).filter((u) => `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(q.toLowerCase())),
    [players.data, q],
  )
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const recipients = audience === 'all' ? (players.data ?? []).filter((u) => u.status === 'active').length : picked.length

  async function cancel(t: AdminTx) {
    try {
      await api('DELETE', `/admin/transactions/${t.id}`)
      toast('Transaction cancelled')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    history.reload()
  }

  const playerSection = (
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
  )

  return (
    <div className="page">
      <header className="page-head">
        <h1>Transactions</h1>
        <p className="muted">Book purchases, subscriptions and income from well-known brands onto players’ accounts. The balance changes with it</p>
      </header>

      <div className="tx-builder">
        <TransactionComposer
          before={playerSection}
          firstStep={2}
          showNotify
          canSubmit={recipients > 0}
          effect={(c) =>
            `${recipients === 1 ? 'The player’s' : `Each of the ${recipients || 0} players’`} balance goes ${c.direction === 'in' ? 'up' : 'down'} by ${money(c.value)} on their next sync (within about 20 seconds when they’re online).`
          }
          submitLabel={() => (recipients > 1 ? `Book for ${recipients} players` : 'Book transaction')}
          onSubmit={async (c) => {
            try {
              const r = await api<{ count: number }>('POST', '/admin/transactions', {
                userIds: audience === 'all' ? 'all' : picked,
                direction: c.direction,
                amount: c.value,
                ...c.tx,
                notify: c.notify,
              })
              toast(`${c.tx.title} ${money(c.amount, 'EUR', { sign: true })} booked for ${r.count} ${r.count === 1 ? 'player' : 'players'}`)
              history.reload()
              players.reload()
              return true
            } catch (e) {
              toast((e as Error).message, 'error')
              return false
            }
          }}
        />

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
