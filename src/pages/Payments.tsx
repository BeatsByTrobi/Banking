import { useMemo, useState } from 'react'
import { Search, Send, HandCoins, UserPlus, Star, CalendarClock, Split, ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { money, relative } from '../lib/format'
import { Avatar, EmojiIcon, Modal, Money, Section, Toggle } from '../components/ui'
import { SendFlow } from '../components/Flows'
import { useToast } from '../components/Toast'
import type { Contact } from '../data/types'

export default function PaymentsPage() {
  const { state, actions } = useBank()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [flow, setFlow] = useState<{ contact: Contact; mode: 'send' | 'request' } | null>(null)
  const [pick, setPick] = useState<'send' | 'request' | null>(null)
  const [adding, setAdding] = useState(false)

  const favourites = state.contacts.filter((c) => c.favourite)
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase()
    return [...state.contacts].sort((a, b) => a.name.localeCompare(b.name)).filter((c) => !n || `${c.name} ${c.handle}`.toLowerCase().includes(n))
  }, [state.contacts, q])

  const recent = state.transactions.filter((t) => t.category === 'transfers').slice(0, 6)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Payments</h1>
        <p className="muted">Send and request demo money from friends — instantly and free.</p>
      </header>

      <div className="action-tiles">
        <button type="button" className="action-tile" onClick={() => setPick('send')}>
          <span className="tile-icon blue">
            <Send size={20} />
          </span>
          <strong>Send</strong>
          <small>To a Lumo contact</small>
        </button>
        <button type="button" className="action-tile" onClick={() => setPick('request')}>
          <span className="tile-icon green">
            <HandCoins size={20} />
          </span>
          <strong>Request</strong>
          <small>Get paid back</small>
        </button>
        <button type="button" className="action-tile" onClick={() => toast('Bill splitting is coming soon to this demo')}>
          <span className="tile-icon violet">
            <Split size={20} />
          </span>
          <strong>Split bill</strong>
          <small>Share costs</small>
        </button>
        <button type="button" className="action-tile" onClick={() => setAdding(true)}>
          <span className="tile-icon orange">
            <UserPlus size={20} />
          </span>
          <strong>New contact</strong>
          <small>Add a friend</small>
        </button>
      </div>

      <div className="two-col">
        <div className="col">
          <Section title="Favourites">
            <div className="fav-row">
              {favourites.map((c) => (
                <button key={c.id} type="button" className="fav" onClick={() => setFlow({ contact: c, mode: 'send' })}>
                  <Avatar name={c.name} color={c.color} size={52} />
                  <span>{c.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </Section>

          <Section title="Contacts">
            <label className="search inline">
              <Search size={18} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or @handle" aria-label="Search contacts" />
            </label>
            <ul className="contact-list">
              {filtered.map((c) => (
                <li key={c.id}>
                  <Avatar name={c.name} color={c.color} />
                  <span className="contact-main">
                    <strong>{c.name}</strong>
                    <small>{c.handle}</small>
                  </span>
                  <button type="button" className={`icon-btn sm ${c.favourite ? 'starred' : ''}`} aria-label={c.favourite ? `Remove ${c.name} from favourites` : `Add ${c.name} to favourites`} aria-pressed={c.favourite} onClick={() => actions.toggleFavourite(c.id)}>
                    <Star size={17} fill={c.favourite ? 'currentColor' : 'none'} />
                  </button>
                  <button type="button" className="btn small ghost" onClick={() => setFlow({ contact: c, mode: 'request' })}>
                    Request
                  </button>
                  <button type="button" className="btn small primary" onClick={() => setFlow({ contact: c, mode: 'send' })}>
                    Send
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="muted">No contacts match “{q}”.</li>}
            </ul>
          </Section>
        </div>

        <div className="col side">
          {state.requests.length > 0 && (
            <Section title="Open requests">
              <ul className="request-list">
                {state.requests.map((r) => {
                  const c = state.contacts.find((x) => x.id === r.contactId)!
                  return (
                    <li key={r.id}>
                      <Avatar name={c.name} color={c.color} size={36} />
                      <span>
                        {r.direction === 'incoming' ? (
                          <>
                            <strong>{c.name}</strong> requested {money(r.amount)}
                          </>
                        ) : (
                          <>
                            You requested {money(r.amount)} from <strong>{c.name}</strong>
                          </>
                        )}
                        <small>
                          {r.note ? `${r.note} · ` : ''}
                          {relative(r.date)}
                        </small>
                      </span>
                      <div className="row-actions tight">
                        <button type="button" className="btn small ghost" onClick={() => (actions.settleRequest(r.id, false), toast(r.direction === 'incoming' ? 'Request declined' : 'Request cancelled'))}>
                          {r.direction === 'incoming' ? 'Decline' : 'Cancel'}
                        </button>
                        {r.direction === 'incoming' && (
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
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </Section>
          )}

          <Section title={<><CalendarClock size={18} /> Scheduled</>}>
            <ul className="scheduled-list">
              {state.scheduled.map((p) => (
                <li key={p.id} className={p.active ? '' : 'inactive'}>
                  <EmojiIcon emoji={p.emoji} size={36} />
                  <span>
                    <strong>{p.title}</strong>
                    <small>
                      {money(p.amount)} · monthly on the {ordinal(p.day)}
                    </small>
                  </span>
                  <Toggle checked={p.active} label={`${p.title} active`} onChange={() => actions.toggleScheduled(p.id)} />
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Recent transfers">
            <ul className="mini-tx">
              {recent.map((t) => (
                <li key={t.id}>
                  <span className={`dir ${t.amount > 0 ? 'in' : 'out'}`}>{t.amount > 0 ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</span>
                  <span>
                    <strong>{t.title}</strong>
                    <small>
                      {t.note ?? t.subtitle} · {relative(t.date)}
                    </small>
                  </span>
                  <Money amount={t.amount} currency={t.currency} sign className={t.amount > 0 ? 'pos' : ''} />
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      <SendFlow contact={flow?.contact ?? null} mode={flow?.mode ?? 'send'} onClose={() => setFlow(null)} />
      <Modal open={!!pick} onClose={() => setPick(null)} title={pick === 'send' ? 'Send to…' : 'Request from…'}>
        <ul className="contact-list pick">
          {[...state.contacts]
            .sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.name.localeCompare(b.name))
            .map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="contact-pick"
                  onClick={() => {
                    setFlow({ contact: c, mode: pick! })
                    setPick(null)
                  }}
                >
                  <Avatar name={c.name} color={c.color} />
                  <span className="contact-main">
                    <strong>{c.name}</strong>
                    <small>{c.handle}</small>
                  </span>
                </button>
              </li>
            ))}
        </ul>
      </Modal>
      <AddContactModal open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

function AddContactModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { actions } = useBank()
  const toast = useToast()
  const [name, setName] = useState('')
  const [handle, setHandle] = useState('')
  const [error, setError] = useState<string>()
  return (
    <Modal open={open} onClose={onClose} title="New contact">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          try {
            actions.addContact(name, handle)
            toast(`${name} added to contacts`)
            setName('')
            setHandle('')
            setError(undefined)
            onClose()
          } catch (err) {
            setError((err as Error).message)
          }
        }}
      >
        <p className="muted small">Contacts are fictional — add anyone you like to try the flows.</p>
        <label className="field">
          <span>Full name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Jordan Lee" maxLength={40} />
        </label>
        <label className="field">
          <span>Lumo handle (optional)</span>
          <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@jordan" maxLength={24} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn primary block">Add contact</button>
      </form>
    </Modal>
  )
}
