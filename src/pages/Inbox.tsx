import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Inbox as InboxIcon, Mail } from 'lucide-react'
import { api, type Newsletter } from '../lib/api'
import { useSync } from '../store/Sync'
import { useAuth } from '../auth/AuthContext'
import { relative } from '../lib/format'
import { Empty, Modal, Section, Segmented } from '../components/ui'
import { Paragraphs } from './News'

export default function InboxPage() {
  const { user } = useAuth()
  const { notifications, markRead } = useSync()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<'notifications' | 'newsletters'>(params.get('letter') ? 'newsletters' : 'notifications')
  const [letters, setLetters] = useState<Newsletter[] | null>(null)
  const [error, setError] = useState<string>()
  const openId = params.get('letter')
  const open = letters?.find((l) => l.id === openId) ?? null

  useEffect(() => {
    if (user?.isDemo) return setLetters([])
    api<Newsletter[]>('GET', '/newsletters')
      .then(setLetters)
      .catch((e) => (setError(e.message), setLetters([])))
  }, [user])

  // Opening a newsletter marks its notification as read.
  useEffect(() => {
    if (!openId) return
    const n = notifications.find((x) => x.link?.includes(openId) && !x.read)
    if (n) markRead([n.id])
  }, [openId, notifications, markRead])

  return (
    <div className="page narrow">
      <header className="page-head row">
        <div>
          <h1>Inbox</h1>
          <p className="muted">Messages and newsletters from the Larp Bank</p>
        </div>
        <Segmented
          label="Inbox section"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'notifications', label: 'Notifications' },
            { value: 'newsletters', label: 'Newsletters' },
          ]}
        />
      </header>

      {user?.isDemo && <div className="notice">The demo account is a local sandbox, so it doesn’t receive messages from the bank. Create an account to get them.</div>}

      {tab === 'notifications' ? (
        <Section
          title="Notifications"
          action={
            notifications.some((n) => !n.read) && (
              <button type="button" className="link-btn" onClick={() => markRead('all')}>
                Mark all read
              </button>
            )
          }
        >
          {notifications.length ? (
            <ul className="inbox-list">
              {notifications.map((n) => (
                <li key={n.id} className={n.read ? '' : 'unread'}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.read) markRead([n.id])
                      if (n.link) navigate(n.link)
                    }}
                  >
                    <span className="inbox-kind">{n.kind === 'news' ? 'News' : n.kind === 'newsletter' ? 'Newsletter' : 'Message'}</span>
                    <strong>{n.title}</strong>
                    {n.body && <span className="inbox-body">{n.body}</span>}
                    <small>{relative(n.createdAt)}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<InboxIcon size={24} />} title="Nothing here yet" body="Messages from the bank show up here." />
          )}
        </Section>
      ) : (
        <Section title="Newsletters">
          {letters === null ? (
            <p className="muted">Loading…</p>
          ) : letters.length ? (
            <ul className="inbox-list">
              {letters.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => setParams({ letter: l.id })}>
                    <span className="inbox-kind">Newsletter</span>
                    <strong>{l.subject}</strong>
                    <span className="inbox-body">{l.body.split('\n').find((x) => x.trim())}</span>
                    <small>{relative(l.sentAt)}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<Mail size={24} />} title="No newsletters yet" body={error ?? 'Newsletters from the bank will appear here.'} />
          )}
        </Section>
      )}

      <Modal open={!!open} onClose={() => setParams({})} title={open?.subject} wide>
        {open && (
          <>
            <p className="muted small">Sent {new Date(open.sentAt).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} by the Larp Bank</p>
            <Paragraphs text={open.body} />
          </>
        )}
      </Modal>
      <p className="muted small">
        Looking for announcements? <Link to="/news">Read the news</Link>
      </p>
    </div>
  )
}
