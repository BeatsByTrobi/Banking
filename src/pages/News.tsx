import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Newspaper, Pin } from 'lucide-react'
import { api, type NewsItem } from '../lib/api'
import { IS_DEMO } from '../edition'
import { Empty, Section } from '../components/ui'

const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '')

/** Plain text with blank-line paragraphs. Rendered as text, so admin input can never inject HTML. */
export function Paragraphs({ text }: { text: string }) {
  return (
    <div className="prose">
      {text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i}>
            {p.split('\n').map((line, j, arr) => (
              <span key={j}>
                {line}
                {j < arr.length - 1 && <br />}
              </span>
            ))}
          </p>
        ))}
    </div>
  )
}

export function useNews(limit = 20) {
  const [items, setItems] = useState<NewsItem[] | null>(IS_DEMO ? [] : null)
  const [error, setError] = useState<string | undefined>(IS_DEMO ? 'News is published on the real Groat site. The demo isn’t connected to it.' : undefined)
  useEffect(() => {
    if (IS_DEMO || !limit) return
    let alive = true
    const load = () =>
      api<NewsItem[]>('GET', `/public/news?limit=${limit}`)
        .then((n) => alive && (setItems(n), setError(undefined)))
        .catch((e) => alive && (setError(e.message), setItems((x) => x ?? [])))
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 60_000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [limit])
  return { items, error }
}

export function NewsCards({ items, base = '/news' }: { items: NewsItem[]; base?: string }) {
  return (
    <ul className="news-list">
      {items.map((n) => (
        <li key={n.id}>
          <Link to={`${base}/${n.id}`} className="news-card">
            <small>
              {n.pinned && (
                <>
                  <Pin size={16} /> Pinned ·{' '}
                </>
              )}
              {dateOf(n.publishedAt)}
            </small>
            <strong>{n.title}</strong>
            {n.summary && <span>{n.summary}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Compact news block for the dashboard. */
export function NewsSection({ limit = 3 }: { limit?: number }) {
  const { items } = useNews(IS_DEMO ? 0 : limit)
  if (IS_DEMO) return null
  return (
    <Section
      title="News from the bank"
      action={
        <Link to="/news" className="link-btn">
          All news
        </Link>
      }
    >
      {items === null ? <p className="muted">Loading news…</p> : items.length ? <NewsCards items={items} /> : <p className="muted">No news yet</p>}
    </Section>
  )
}

export default function NewsPage() {
  const { items, error } = useNews(50)
  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>News</h1>
        <p className="muted">Announcements from the Larp Bank</p>
      </header>
      <Section>
        {items === null ? (
          <p className="muted">Loading news…</p>
        ) : items.length ? (
          <NewsCards items={items} />
        ) : (
          <Empty icon={<Newspaper size={24} />} title="No news yet" body={error ?? 'Articles from the bank will appear here.'} />
        )}
      </Section>
    </div>
  )
}

export function NewsArticle({ back = '/news', onRead }: { back?: string; onRead?: () => void }) {
  const { id } = useParams()
  const [item, setItem] = useState<NewsItem | null>(null)
  const [error, setError] = useState<string>()
  useEffect(() => {
    api<NewsItem>('GET', `/public/news/${encodeURIComponent(id ?? '')}`)
      .then((n) => {
        setItem(n)
        onRead?.()
      })
      .catch((e) => setError(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  return (
    <div className="page narrow">
      <Link to={back} className="link-btn">
        <ArrowLeft size={16} /> All news
      </Link>
      {error ? (
        <div className="notice">{error}</div>
      ) : !item ? (
        <p className="muted">Loading…</p>
      ) : (
        <article className="article">
          <small className="muted">{dateOf(item.publishedAt)}</small>
          <h1>{item.title}</h1>
          {item.summary && <p className="article-lead">{item.summary}</p>}
          {item.body && <Paragraphs text={item.body} />}
        </article>
      )}
    </div>
  )
}
