import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { LifeBuoy } from 'lucide-react'
import { api } from '../lib/api'
import { relative } from '../lib/format'
import { Empty, Section, Segmented } from '../components/ui'
import { useToast } from '../components/Toast'
import { categoryLabel, STATUS_LABEL, Thread, type Ticket } from '../pages/Support'

type Filter = 'active' | 'open' | 'answered' | 'closed'

/** Support inbox for admins: tickets on the left, the conversation on the right. */
export default function AdminSupport() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const openId = params.get('ticket')
  const [filter, setFilter] = useState<Filter>('active')
  const [tickets, setTickets] = useState<Ticket[] | null>(null)
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    let alive = true
    const load = () =>
      api<Ticket[]>('GET', `/admin/tickets${filter === 'active' ? '' : `?status=${filter}`}`)
        .then((t) => alive && setTickets(filter === 'active' ? t.filter((x) => x.status !== 'closed') : t))
        .catch((e) => alive && setError(e.message))
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 10_000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [filter, ticket?.updatedAt])

  useEffect(() => {
    if (!openId) return setTicket(null)
    let alive = true
    const load = () =>
      api<Ticket>('GET', `/admin/tickets/${openId}`)
        .then((t) => alive && setTicket(t))
        .catch((e) => alive && setError(e.message))
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 5000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [openId])

  const reply = async (body: string, close = false) => {
    if (!ticket) return
    setSending(true)
    try {
      setTicket(await api<Ticket>('POST', `/admin/tickets/${ticket.id}/messages`, { body, close }))
      toast(close ? 'Replied and closed' : 'Reply sent')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Support</h1>
          <p className="muted">Questions from players. They get a notification when you reply</p>
        </div>
        <Segmented
          label="Filter"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'open', label: 'Waiting' },
            { value: 'answered', label: 'Replied' },
            { value: 'closed', label: 'Closed' },
          ]}
        />
      </header>
      {error && <div className="notice">{error}</div>}
      <div className="cms-grid">
        <Section title="Tickets">
          {tickets === null ? (
            <p className="muted">Loading…</p>
          ) : tickets.length ? (
            <ul className="ticket-list">
              {tickets.map((t) => (
                <li key={t.id} className={`${t.unreadAdmin ? 'unread' : ''} ${openId === t.id ? 'active' : ''}`}>
                  <button type="button" onClick={() => setParams({ ticket: t.id })}>
                    <span>
                      <strong>{t.subject}</strong>
                      <small>
                        {t.player?.name ?? 'Removed player'} · {categoryLabel(t.category)}
                      </small>
                      <small>{t.preview}</small>
                    </span>
                    <span className="ticket-meta">
                      <span className={`ticket-status ${t.status}`}>{t.status === 'open' ? 'Waiting' : t.status === 'answered' ? 'Replied' : 'Closed'}</span>
                      <small>{relative(t.updatedAt)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<LifeBuoy size={24} />} title="Inbox zero" body="No tickets here." />
          )}
        </Section>

        <Section>
          {ticket ? (
            <>
              <header className="ticket-head">
                <h2>{ticket.subject}</h2>
                <span className="muted small">
                  {ticket.player ? (
                    <Link to={`/admin/users?open=${ticket.player.id}`}>
                      {ticket.player.name} ({ticket.player.email})
                    </Link>
                  ) : (
                    'Removed player'
                  )}{' '}
                  · {categoryLabel(ticket.category)} · opened {relative(ticket.createdAt)} · <span className={`ticket-status ${ticket.status}`}>{STATUS_LABEL[ticket.status]}</span>
                </span>
              </header>
              <Thread ticket={{ ...ticket, status: ticket.status === 'closed' ? 'open' : ticket.status }} me="admin" sending={sending} onSend={(b) => reply(b)} />
              <div className="row-actions start wrap">
                {ticket.status !== 'closed' ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      setTicket(await api<Ticket>('POST', `/admin/tickets/${ticket.id}/status`, { status: 'closed' }))
                      toast('Ticket closed')
                    }}
                  >
                    Close ticket
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      setTicket(await api<Ticket>('POST', `/admin/tickets/${ticket.id}/status`, { status: 'open' }))
                      toast('Ticket reopened')
                    }}
                  >
                    Reopen
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="muted">Pick a ticket to read the conversation and reply.</p>
          )}
        </Section>
      </div>
    </div>
  )
}
