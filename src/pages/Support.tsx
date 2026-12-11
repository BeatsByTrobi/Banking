import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, LifeBuoy, Plus, Send } from 'lucide-react'
import { api } from '../lib/api'
import { relative } from '../lib/format'
import { useAuth } from '../auth/AuthContext'
import { Empty, Section } from '../components/ui'
import { useToast } from '../components/Toast'

export interface TicketMessage {
  id: string
  role: 'player' | 'admin'
  body: string
  createdAt: string
}

export interface Ticket {
  id: string
  subject: string
  category: string
  status: 'open' | 'answered' | 'closed'
  createdAt: string
  updatedAt: string
  unreadAdmin: boolean
  unreadPlayer: boolean
  preview: string
  player: { id: string; name: string; email: string } | null
  messages?: TicketMessage[]
}

export const CATEGORIES = [
  { value: 'account', label: 'My account' },
  { value: 'payments', label: 'Payments & Uitkering' },
  { value: 'casino', label: 'Casino' },
  { value: 'other', label: 'Something else' },
]
/** Older tickets can still carry categories of features that were removed. */
const LEGACY_CATEGORIES: Record<string, string> = { markets: 'Markets', quests: 'Quests & games' }
export const categoryLabel = (v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? LEGACY_CATEGORIES[v] ?? v
export const STATUS_LABEL = { open: 'Waiting for support', answered: 'Support replied', closed: 'Closed' } as const

/** Chat-style thread used by both players and admins. */
export function Thread({ ticket, me, onSend, sending, closedNote }: { ticket: Ticket; me: 'player' | 'admin'; onSend?: (body: string) => void; sending?: boolean; closedNote?: string }) {
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const count = ticket.messages?.length ?? 0
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" })
  }, [count])
  return (
    <div className="thread">
      <ol className="messages">
        {ticket.messages?.map((m) => (
          <li key={m.id} className={`bubble ${m.role === me ? 'mine' : 'theirs'}`}>
            <span className="bubble-author">{m.role === 'admin' ? 'Groat support' : me === 'admin' ? ticket.player?.name ?? 'Player' : 'You'}</span>
            <p>{m.body}</p>
            <time dateTime={m.createdAt}>{relative(m.createdAt)}</time>
          </li>
        ))}
      </ol>
      <div ref={end} />
      {onSend && ticket.status !== 'closed' ? (
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim()) return
            onSend(text.trim())
            setText('')
          }}
        >
          <textarea
            rows={2}
            value={text}
            maxLength={4000}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a message"
            aria-label="Message"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
          />
          <button className="btn primary" disabled={sending || !text.trim()} aria-label="Send message">
            <Send size={16} />
          </button>
        </form>
      ) : (
        closedNote && <p className="muted small center">{closedNote}</p>
      )}
    </div>
  )
}

export default function SupportPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const openId = params.get('ticket')
  const creating = params.get('new') === '1'
  const [tickets, setTickets] = useState<Ticket[] | null>(null)
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [error, setError] = useState<string>()
  const [sending, setSending] = useState(false)
  const [form, setForm] = useState({ subject: '', category: 'account', message: '' })

  const loadList = useCallback(() => {
    api<Ticket[]>('GET', '/support/tickets')
      .then((t) => (setTickets(t), setError(undefined)))
      .catch((e) => (setError(e.message), setTickets((x) => x ?? [])))
  }, [])

  useEffect(() => {
    if (user?.isDemo) return
    loadList()
  }, [user, loadList])

  // Poll the open thread so replies show up like a chat.
  useEffect(() => {
    if (!openId || user?.isDemo) return setTicket(null)
    let alive = true
    const load = () =>
      api<Ticket>('GET', `/support/tickets/${openId}`)
        .then((t) => alive && setTicket(t))
        .catch((e) => alive && setError(e.message))
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 5000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [openId, user])

  if (user?.isDemo)
    return (
      <div className="page narrow">
        <header className="page-head">
          <h1>Support</h1>
        </header>
        <div className="notice">Support chat needs a real Groat account. The demo is a sandbox and isn’t connected to the bank.</div>
      </div>
    )

  return (
    <div className="page narrow">
      <header className="page-head row">
        <div>
          <h1>Support</h1>
          <p className="muted">Ask the people running the bank. Replies arrive here and in your notifications</p>
        </div>
        {!creating && !openId && (
          <button type="button" className="btn primary" onClick={() => setParams({ new: '1' })}>
            <Plus size={16} /> New question
          </button>
        )}
      </header>
      {error && <div className="notice">{error}</div>}

      {creating ? (
        <Section title="New question">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setSending(true)
              try {
                const t = await api<Ticket>('POST', '/support/tickets', form)
                setForm({ subject: '', category: 'account', message: '' })
                toast('Sent to support')
                loadList()
                setParams({ ticket: t.id })
              } catch (err) {
                toast((err as Error).message, 'error')
              } finally {
                setSending(false)
              }
            }}
          >
            <div className="field-row">
              <label className="field">
                <span>Topic</span>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Subject</span>
                <input value={form.subject} maxLength={120} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="My Uitkering didn’t arrive" />
              </label>
            </div>
            <label className="field">
              <span>Message</span>
              <textarea rows={5} value={form.message} maxLength={4000} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Tell us what happened" />
            </label>
            <div className="row-actions start">
              <button type="button" className="btn" onClick={() => setParams({})}>
                Cancel
              </button>
              <button className="btn primary" disabled={sending || !form.subject.trim() || !form.message.trim()}>
                Send to support
              </button>
            </div>
          </form>
        </Section>
      ) : openId ? (
        <Section>
          <button type="button" className="link-btn" onClick={() => (setParams({}), loadList())}>
            <ArrowLeft size={16} /> All questions
          </button>
          {ticket ? (
            <>
              <header className="ticket-head">
                <h2>{ticket.subject}</h2>
                <span className="muted small">
                  {categoryLabel(ticket.category)} · <span className={`ticket-status ${ticket.status}`}>{STATUS_LABEL[ticket.status]}</span>
                </span>
              </header>
              <Thread
                ticket={ticket}
                me="player"
                sending={sending}
                closedNote="This conversation is closed. Start a new question if you need more help."
                onSend={async (body) => {
                  setSending(true)
                  try {
                    setTicket(await api<Ticket>('POST', `/support/tickets/${ticket.id}/messages`, { body }))
                  } catch (e) {
                    toast((e as Error).message, 'error')
                  } finally {
                    setSending(false)
                  }
                }}
              />
              {ticket.status !== 'closed' && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={async () => {
                    setTicket(await api<Ticket>('POST', `/support/tickets/${ticket.id}/close`))
                    toast('Question closed')
                  }}
                >
                  My question is answered, close it
                </button>
              )}
            </>
          ) : (
            <p className="muted">Loading…</p>
          )}
        </Section>
      ) : (
        <Section title="Your questions">
          {tickets === null ? (
            <p className="muted">Loading…</p>
          ) : tickets.length ? (
            <ul className="ticket-list">
              {tickets.map((t) => (
                <li key={t.id} className={t.unreadPlayer ? 'unread' : ''}>
                  <button type="button" onClick={() => setParams({ ticket: t.id })}>
                    <span>
                      <strong>{t.subject}</strong>
                      <small>{t.preview}</small>
                    </span>
                    <span className="ticket-meta">
                      <span className={`ticket-status ${t.status}`}>{STATUS_LABEL[t.status]}</span>
                      <small>{relative(t.updatedAt)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<LifeBuoy size={24} />} title="No questions yet" body="Missing money or something not working? Ask support." />
          )}
        </Section>
      )}
    </div>
  )
}
