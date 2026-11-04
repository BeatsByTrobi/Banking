// Client for the Larp Bank API (server/api.mjs).

const BASE: string = import.meta.env.VITE_API_BASE ?? './api'
const TOKEN_KEY = 'larp-token'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

export async function api<T>(method: string, path: string, body?: unknown, opts: { keepalive?: boolean } = {}): Promise<T> {
  const token = getToken()
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      keepalive: opts.keepalive,
      cache: 'no-store',
    })
  } catch {
    throw new ApiError(0, 'Can’t reach the Larp Bank server')
  }
  const type = res.headers.get('content-type') ?? ''
  if (!type.includes('json')) throw new ApiError(res.status, 'The Larp Bank server isn’t running here (start it with npm run dev or npm start)')
  const data = await res.json()
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Request failed')
  return data as T
}

/* ------------------------------------------------------------------ shapes */

export interface SiteSettings {
  uitkering: number
  startingBalance: number
  casinoEnabled: boolean
  marketsEnabled: boolean
  gamesEnabled: boolean
  signupsOpen: boolean
  demoUrl: string
  announcement: { active: boolean; text: string }
}

export interface LandingContent {
  heroTitle: string
  heroSubtitle: string
  ctaPrimary: string
  ctaSecondary: string
  features: { icon: string; title: string; body: string }[]
  faq: { q: string; a: string }[]
}

export interface ServerUser {
  id: string
  firstName: string
  lastName: string
  email: string
  handle: string
  role: 'player' | 'admin'
  status: 'active' | 'suspended'
  createdAt: string
  lastSeenAt?: string | null
}

export interface NewsItem {
  id: string
  title: string
  summary: string
  body?: string
  pinned: boolean
  publishedAt: string | null
}

export interface ServerNotification {
  id: string
  kind: 'notification' | 'news' | 'newsletter'
  title: string
  body: string
  link: string | null
  createdAt: string
  read: boolean
}

export interface Grant {
  id: string
  amount: number
  reason: string
  createdAt: string
}

export interface Newsletter {
  id: string
  subject: string
  body: string
  sentAt: string
  recipients?: number
}
