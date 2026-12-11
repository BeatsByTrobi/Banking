import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ExternalLink, Plus, Search, Send, Trash2 } from 'lucide-react'
import { api, type LandingContent, type Newsletter, type ServerUser } from '../lib/api'
import { relative } from '../lib/format'
import { ICONS } from '../components/icons'
import { Avatar, Empty, Modal, Section, Segmented, Toggle } from '../components/ui'
import { useToast } from '../components/Toast'
import { useSite } from '../store/Site'
import { Paragraphs } from '../pages/News'
import { useAdminData } from './Admin'
import type { IconKey } from '../data/types'

/* ---------------------------------------------------------------------- News */

interface Article {
  id: string
  title: string
  summary: string
  body: string
  pinned: boolean
  publishedAt: string | null
  updatedAt: string
}

const blank = { title: '', summary: '', body: '', pinned: false, published: false, notify: true }

export function AdminNews() {
  const { data, error, reload } = useAdminData<Article[]>('/admin/news')
  const toast = useToast()
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [form, setForm] = useState(blank)
  const [saving, setSaving] = useState(false)

  const open = (a: Article | null) => {
    setEditing(a ? a.id : 'new')
    setForm(a ? { title: a.title, summary: a.summary, body: a.body, pinned: a.pinned, published: !!a.publishedAt, notify: !a.publishedAt } : blank)
  }
  const current = data?.find((a) => a.id === editing)

  async function save() {
    setSaving(true)
    try {
      if (editing === 'new') {
        const a = await api<Article>('POST', '/admin/news', form)
        setEditing(a.id)
      } else await api('PUT', `/admin/news/${editing}`, form)
      toast(form.published ? 'Article published' : 'Draft saved')
      reload()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>News</h1>
          <p className="muted">Articles on the dashboard, the news page and the landing page</p>
        </div>
        <button type="button" className="btn primary" onClick={() => open(null)}>
          <Plus size={16} /> New article
        </button>
      </header>
      {error && <div className="notice">{error}</div>}
      <div className="cms-grid">
        <Section title="Articles">
          {data?.length ? (
            <ul className="admin-list">
              {data.map((a) => (
                <li key={a.id} className={editing === a.id ? 'active' : ''}>
                  <button type="button" onClick={() => open(a)}>
                    <span>
                      <strong>{a.title}</strong>
                      <small>
                        {a.publishedAt ? `Published ${relative(a.publishedAt)}` : 'Draft'}
                        {a.pinned ? ' · Pinned' : ''}
                      </small>
                    </span>
                    <span className={`status ${a.publishedAt ? 'ok' : 'pending'}`}>{a.publishedAt ? 'Live' : 'Draft'}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<Plus size={24} />} title="No articles yet" body="Write the first piece of news for your players." />
          )}
        </Section>

        {editing ? (
          <Section title={editing === 'new' ? 'New article' : 'Edit article'}>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                save()
              }}
            >
              <label className="field">
                <span>Title</span>
                <input value={form.title} maxLength={140} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="The Guild Exchange opens on Friday" />
              </label>
              <label className="field">
                <span>Summary</span>
                <input value={form.summary} maxLength={300} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="One line shown in lists and notifications" />
              </label>
              <label className="field">
                <span>Article</span>
                <textarea rows={12} value={form.body} maxLength={20000} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Leave an empty line between paragraphs." />
              </label>
              <div className="setting-row">
                <span>
                  <strong>Published</strong>
                  <small>Visible to everyone, including the landing page</small>
                </span>
                <Toggle checked={form.published} label="Published" onChange={(v) => setForm({ ...form, published: v })} />
              </div>
              <div className="setting-row">
                <span>
                  <strong>Pinned</strong>
                  <small>Stays at the top of the news</small>
                </span>
                <Toggle checked={form.pinned} label="Pinned" onChange={(v) => setForm({ ...form, pinned: v })} />
              </div>
              {form.published && !current?.publishedAt && (
                <div className="setting-row">
                  <span>
                    <strong>Notify every player</strong>
                    <small>Sends a notification that links to the article</small>
                  </span>
                  <Toggle checked={form.notify} label="Notify players" onChange={(v) => setForm({ ...form, notify: v })} />
                </div>
              )}
              <div className="row-actions start wrap">
                <button className="btn primary" disabled={saving || !form.title.trim()}>
                  {saving ? 'Saving…' : form.published ? (current?.publishedAt ? 'Update' : 'Publish') : 'Save draft'}
                </button>
                {current?.publishedAt && (
                  <Link to={`/welcome/news/${current.id}`} target="_blank" className="btn">
                    <ExternalLink size={16} /> View
                  </Link>
                )}
                {current && (
                  <button
                    type="button"
                    className="btn danger"
                    onClick={async () => {
                      await api('DELETE', `/admin/news/${current.id}`)
                      toast('Article deleted')
                      setEditing(null)
                      reload()
                    }}
                  >
                    <Trash2 size={16} /> Delete
                  </button>
                )}
              </div>
            </form>
          </Section>
        ) : (
          <Section>
            <p className="muted">Pick an article to edit, or write a new one.</p>
          </Section>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------- Notifications */

interface SentNotification {
  id: string
  kind: string
  title: string
  body: string
  link: string | null
  createdAt: string
  audienceLabel: string
  recipients: number
  read: number
}

const LINKS = [
  { value: '', label: 'No link' },
  { value: '/', label: 'Home' },
  { value: '/news', label: 'News' },
  { value: '/casino', label: 'Casino' },
  { value: '/transactions', label: 'Transactions' },
  { value: '/inbox', label: 'Inbox' },
]

export function AdminNotifications() {
  const history = useAdminData<SentNotification[]>('/admin/notifications')
  const players = useAdminData<ServerUser[]>('/admin/users')
  const toast = useToast()
  const [form, setForm] = useState({ title: '', body: '', link: '' })
  const [audience, setAudience] = useState<'all' | 'some'>('all')
  const [picked, setPicked] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [sending, setSending] = useState(false)

  const list = useMemo(() => (players.data ?? []).filter((u) => `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(q.toLowerCase())), [players.data, q])
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  return (
    <div className="page">
      <header className="page-head">
        <h1>Notifications</h1>
        <p className="muted">Reach every player, or just a few, in their notification bell and inbox</p>
      </header>
      <div className="cms-grid">
        <Section title="Compose">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setSending(true)
              try {
                await api('POST', '/admin/notifications', { ...form, audience: audience === 'all' ? 'all' : picked })
                toast(audience === 'all' ? 'Sent to all players' : `Sent to ${picked.length} player${picked.length === 1 ? '' : 's'}`)
                setForm({ title: '', body: '', link: '' })
                setPicked([])
                history.reload()
              } catch (err) {
                toast((err as Error).message, 'error')
              } finally {
                setSending(false)
              }
            }}
          >
            <Segmented
              label="Audience"
              value={audience}
              onChange={setAudience}
              options={[
                { value: 'all', label: 'All players' },
                { value: 'some', label: 'Specific players' },
              ]}
            />
            {audience === 'some' && (
              <div className="picker">
                <label className="search inline">
                  <Search size={18} />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find players" aria-label="Find players" />
                </label>
                <ul>
                  {list.map((u) => (
                    <li key={u.id}>
                      <label>
                        <input type="checkbox" checked={picked.includes(u.id)} onChange={() => toggle(u.id)} />
                        <Avatar name={`${u.firstName} ${u.lastName}`} size={32} />
                        <span>
                          <strong>
                            {u.firstName} {u.lastName}
                          </strong>
                          <small>{u.email}</small>
                        </span>
                      </label>
                    </li>
                  ))}
                  {!list.length && <li className="muted small">No players found</li>}
                </ul>
                <p className="muted small">{picked.length} selected</p>
              </div>
            )}
            <label className="field">
              <span>Title</span>
              <input value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Taxes are due at sundown" />
            </label>
            <label className="field">
              <span>Message</span>
              <textarea rows={4} value={form.body} maxLength={2000} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </label>
            <label className="field">
              <span>Opens when tapped</span>
              <select value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })}>
                {LINKS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn primary block" disabled={sending || !form.title.trim() || (audience === 'some' && !picked.length)}>
              <Send size={16} /> {audience === 'all' ? 'Send to all players' : `Send to ${picked.length || ''} selected`}
            </button>
          </form>
        </Section>

        <Section title="Sent">
          {history.data?.length ? (
            <ul className="sent-list">
              {history.data.map((n) => (
                <li key={n.id}>
                  <span className="inbox-kind">{n.kind === 'notification' ? 'Notification' : n.kind === 'news' ? 'News' : 'Newsletter'}</span>
                  <strong>{n.title}</strong>
                  {n.body && <span className="inbox-body">{n.body}</span>}
                  <small>
                    {n.audienceLabel} · read by {n.read} of {n.recipients} · {relative(n.createdAt)}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing sent yet</p>
          )}
        </Section>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------- Newsletters */

export function AdminNewsletters() {
  const history = useAdminData<Newsletter[]>('/admin/newsletters')
  const toast = useToast()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [view, setView] = useState<Newsletter | null>(null)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Newsletters</h1>
        <p className="muted">Longer letters to every player. They land in each inbox and ring the notification bell</p>
      </header>
      <div className="cms-grid wide">
        <Section title="Write">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setConfirm(true)
            }}
          >
            <label className="field">
              <span>Subject</span>
              <input value={subject} maxLength={160} onChange={(e) => setSubject(e.target.value)} placeholder="This week in the Larp Bank" />
            </label>
            <label className="field">
              <span>Letter</span>
              <textarea rows={14} value={body} maxLength={50000} onChange={(e) => setBody(e.target.value)} placeholder={'Dear account holders,\n\nLeave an empty line between paragraphs.'} />
            </label>
            <button className="btn primary" disabled={!subject.trim() || !body.trim()}>
              <Send size={16} /> Send to all players
            </button>
          </form>
        </Section>
        <Section title="Preview">
          <div className="letter-preview">
            <small className="muted">From the Larp Bank</small>
            <h2>{subject || 'Subject'}</h2>
            {body.trim() ? <Paragraphs text={body} /> : <p className="muted">Your letter appears here as players will read it.</p>}
          </div>
        </Section>
      </div>

      <Section title="Sent newsletters">
        {history.data?.length ? (
          <ul className="admin-list">
            {history.data.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => setView(n)}>
                  <span>
                    <strong>{n.subject}</strong>
                    <small>
                      Sent {relative(n.sentAt)} to {n.recipients} player{n.recipients === 1 ? '' : 's'}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No newsletters sent yet</p>
        )}
      </Section>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Send this newsletter?">
        <p className="muted">“{subject}” goes to every player’s inbox now. It can’t be unsent.</p>
        <div className="row-actions">
          <button type="button" className="btn" onClick={() => setConfirm(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={async () => {
              try {
                await api('POST', '/admin/newsletters', { subject, body })
                toast('Newsletter sent')
                setSubject('')
                setBody('')
                history.reload()
              } catch (e) {
                toast((e as Error).message, 'error')
              } finally {
                setConfirm(false)
              }
            }}
          >
            Send now
          </button>
        </div>
      </Modal>
      <Modal open={!!view} onClose={() => setView(null)} title={view?.subject} wide>
        {view && <Paragraphs text={view.body} />}
      </Modal>
    </div>
  )
}

/* -------------------------------------------------------------- Landing page */

const ICON_CHOICES: IconKey[] = ['wallet', 'benefit', 'spade', 'trend', 'cherry', 'roulette', 'piggy', 'coin', 'gift', 'target', 'home', 'briefcase']

function move<T>(list: T[], i: number, d: number) {
  const next = [...list]
  const j = i + d
  if (j < 0 || j >= next.length) return list
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

export function AdminLanding() {
  const { data, setData, error } = useAdminData<LandingContent>('/admin/landing')
  const site = useSite()
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  if (!data) return <div className="page">{error ? <div className="notice">{error}</div> : <p className="muted">Loading…</p>}</div>
  const set = <K extends keyof LandingContent>(k: K, v: LandingContent[K]) => setData({ ...data, [k]: v })

  return (
    <div className="page narrow">
      <header className="page-head row">
        <div>
          <h1>Landing page</h1>
          <p className="muted">The public front door of your Larp Bank</p>
        </div>
        <Link to="/welcome" target="_blank" className="btn">
          <ExternalLink size={16} /> View page
        </Link>
      </header>
      <form
        className="col"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          try {
            setData(await api<LandingContent>('PUT', '/admin/landing', data))
            site.refresh()
            toast('Landing page published')
          } catch (err) {
            toast((err as Error).message, 'error')
          } finally {
            setSaving(false)
          }
        }}
      >
        <Section title="Hero">
          <label className="field">
            <span>Headline</span>
            <input value={data.heroTitle} maxLength={120} onChange={(e) => set('heroTitle', e.target.value)} />
          </label>
          <label className="field">
            <span>Introduction</span>
            <textarea rows={3} value={data.heroSubtitle} maxLength={500} onChange={(e) => set('heroSubtitle', e.target.value)} />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Main button</span>
              <input value={data.ctaPrimary} maxLength={40} onChange={(e) => set('ctaPrimary', e.target.value)} />
            </label>
            <label className="field">
              <span>Second button (demo), empty to hide</span>
              <input value={data.ctaSecondary} maxLength={40} onChange={(e) => set('ctaSecondary', e.target.value)} />
            </label>
          </div>
        </Section>

        <Section
          title="Features"
          action={
            <button type="button" className="link-btn" onClick={() => set('features', [...data.features, { icon: 'wallet', title: '', body: '' }])} disabled={data.features.length >= 8}>
              <Plus size={16} /> Add
            </button>
          }
        >
          <div className="repeat">
            {data.features.map((f, i) => {
              const Icon = ICONS[(f.icon as IconKey) in ICONS ? (f.icon as IconKey) : 'wallet']
              return (
                <div key={i} className="repeat-item">
                  <div className="repeat-head">
                    <span className="icon-well">
                      <Icon size={18} />
                    </span>
                    <select aria-label="Icon" value={f.icon} onChange={(e) => set('features', data.features.map((x, j) => (j === i ? { ...x, icon: e.target.value } : x)))}>
                      {ICON_CHOICES.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                    <span className="repeat-tools">
                      <button type="button" className="icon-btn sm" aria-label="Move up" onClick={() => set('features', move(data.features, i, -1))}>
                        <ArrowUp size={16} />
                      </button>
                      <button type="button" className="icon-btn sm" aria-label="Move down" onClick={() => set('features', move(data.features, i, 1))}>
                        <ArrowDown size={16} />
                      </button>
                      <button type="button" className="icon-btn sm" aria-label="Remove feature" onClick={() => set('features', data.features.filter((_, j) => j !== i))}>
                        <Trash2 size={16} />
                      </button>
                    </span>
                  </div>
                  <input aria-label="Feature title" value={f.title} maxLength={80} placeholder="Title" onChange={(e) => set('features', data.features.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                  <textarea aria-label="Feature text" rows={2} value={f.body} maxLength={400} placeholder="One or two sentences" onChange={(e) => set('features', data.features.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))} />
                </div>
              )
            })}
          </div>
        </Section>

        <Section
          title="Questions"
          action={
            <button type="button" className="link-btn" onClick={() => set('faq', [...data.faq, { q: '', a: '' }])} disabled={data.faq.length >= 12}>
              <Plus size={16} /> Add
            </button>
          }
        >
          <div className="repeat">
            {data.faq.map((f, i) => (
              <div key={i} className="repeat-item">
                <div className="repeat-head">
                  <input aria-label="Question" value={f.q} maxLength={200} placeholder="Question" onChange={(e) => set('faq', data.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} />
                  <span className="repeat-tools">
                    <button type="button" className="icon-btn sm" aria-label="Move up" onClick={() => set('faq', move(data.faq, i, -1))}>
                      <ArrowUp size={16} />
                    </button>
                    <button type="button" className="icon-btn sm" aria-label="Move down" onClick={() => set('faq', move(data.faq, i, 1))}>
                      <ArrowDown size={16} />
                    </button>
                    <button type="button" className="icon-btn sm" aria-label="Remove question" onClick={() => set('faq', data.faq.filter((_, j) => j !== i))}>
                      <Trash2 size={16} />
                    </button>
                  </span>
                </div>
                <textarea aria-label="Answer" rows={2} value={f.a} maxLength={1000} placeholder="Answer" onChange={(e) => set('faq', data.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} />
              </div>
            ))}
          </div>
        </Section>

        <button className="btn primary" disabled={saving}>
          {saving ? 'Publishing…' : 'Publish changes'}
        </button>
      </form>
    </div>
  )
}
