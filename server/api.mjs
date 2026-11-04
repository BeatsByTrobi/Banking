// Larp Bank API. Mounted at /api by the dev server (Vite plugin) and by server/index.mjs.
//
// Players sign in with email + 4-digit passcode, admins with email + password.
// Each player's bank state is written by their own client; admins never edit it
// directly but queue "grants" (balance adjustments) that the client applies.

import { randomBytes } from 'node:crypto'
import { audit, checkSecret, db, ensureAdmin, hashSecret, id, save } from './db.mjs'

ensureAdmin()

const SESSION_DAYS = 30
const MAX_BODY = 4 * 1024 * 1024
const attempts = new Map()

/* ------------------------------------------------------------------ helpers */

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
const fail = (status, message) => {
  throw new HttpError(status, message)
}

function send(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body ?? {}))
}

async function readBody(req) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) fail(413, 'Request too large')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    fail(400, 'Invalid JSON')
  }
}

const str = (v, max = 5000) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const normEmail = (e) => str(e, 200).toLowerCase()
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)

function publicUser(u) {
  const handle = '@' + (u.firstName + u.lastName).toLowerCase().replace(/[^a-z0-9]/g, '')
  return { id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, handle, role: u.role, status: u.status, createdAt: u.createdAt }
}

function startSession(user) {
  const token = randomBytes(24).toString('base64url')
  db.sessions[token] = { userId: user.id, expiresAt: Date.now() + SESSION_DAYS * 86_400_000 }
  user.lastSeenAt = new Date().toISOString()
  save()
  return { token, user: publicUser(user) }
}

function authed(req, role) {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  const s = token && db.sessions[token]
  if (!s || s.expiresAt < Date.now()) fail(401, 'Please sign in again')
  const user = db.users.find((u) => u.id === s.userId)
  if (!user) fail(401, 'Account no longer exists')
  if (user.status === 'suspended') fail(403, 'This account is suspended')
  if (role && user.role !== role) fail(403, 'Not allowed')
  const now = Date.now()
  if (!user.lastSeenAt || now - Date.parse(user.lastSeenAt) > 60_000) {
    user.lastSeenAt = new Date(now).toISOString()
    save()
  }
  return { user, token }
}

function throttle(key) {
  const a = attempts.get(key)
  if (a && a.until > Date.now()) fail(429, `Too many attempts. Try again in ${Math.ceil((a.until - Date.now()) / 1000)}s.`)
}
function failedAttempt(key) {
  const a = attempts.get(key) ?? { count: 0, until: 0 }
  a.count++
  if (a.count >= 5) {
    a.count = 0
    a.until = Date.now() + 30_000
  }
  attempts.set(key, a)
}

/** Summary of a stored bank state for admin views. */
function bankSummary(userId) {
  const s = db.banks[userId]
  if (!s) return { balance: null, accounts: [], holdings: [], transactions: [], updatedAt: null }
  const eur = s.accounts?.find((a) => a.id === 'acc-eur')
  return {
    balance: eur?.balance ?? 0,
    accounts: (s.accounts ?? []).map((a) => ({ name: a.name, currency: a.currency, balance: a.balance })),
    holdings: (s.holdings ?? []).map((h) => ({ symbol: h.symbol, name: h.name, quantity: h.quantity, costEur: h.costEur })),
    transactions: (s.transactions ?? []).slice(0, 25),
    casinoNet: (s.transactions ?? []).filter((t) => t.category === 'casino').reduce((a, t) => a + t.amount, 0),
    updatedAt: s.savedAt ?? null,
  }
}

function notificationsFor(user) {
  const reads = new Set(db.reads[user.id] ?? [])
  return db.notifications
    .filter((n) => (n.audience === 'all' ? n.createdAt >= user.createdAt : n.audience.includes(user.id)))
    .slice(0, 100)
    .map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link ?? null, createdAt: n.createdAt, read: reads.has(n.id) }))
}

function notify({ title, body, audience, kind = 'notification', link = null, by }) {
  const n = { id: id('n'), kind, title, body, link, audience, createdAt: new Date().toISOString(), by }
  db.notifications.unshift(n)
  db.notifications.length = Math.min(db.notifications.length, 2000)
  save()
  return n
}

const publicNews = (n, full = false) => ({ id: n.id, title: n.title, summary: n.summary, ...(full ? { body: n.body } : {}), pinned: !!n.pinned, publishedAt: n.publishedAt })
const sortNews = (a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')

/* ------------------------------------------------------------------- routes */

const routes = []
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), handler })

// Public ---------------------------------------------------------------------
route('GET', '/public/site', () => ({ settings: db.settings, landing: db.landing }))
route('GET', '/public/news', ({ url }) => {
  const limit = Math.min(50, Number(url.searchParams.get('limit')) || 20)
  return db.news.filter((n) => n.publishedAt).sort(sortNews).slice(0, limit).map((n) => publicNews(n))
})
route('GET', '/public/news/:id', ({ params }) => {
  const n = db.news.find((x) => x.id === params.id && x.publishedAt)
  if (!n) fail(404, 'Article not found')
  return publicNews(n, true)
})

// Auth -----------------------------------------------------------------------
route('POST', '/auth/signup', async ({ body }) => {
  if (!db.settings.signupsOpen) fail(403, 'Sign-ups are closed at the moment')
  const firstName = str(body.firstName, 30)
  const lastName = str(body.lastName, 30)
  const email = normEmail(body.email)
  if (!firstName || !lastName) fail(400, 'Enter your first and last name.')
  if (!validEmail(email)) fail(400, 'Enter a valid email address.')
  if (!/^\d{4}$/.test(String(body.passcode ?? ''))) fail(400, 'Choose a 4-digit passcode.')
  if (db.users.some((u) => u.email === email)) fail(409, 'An account with this email already exists.')
  const user = { id: id('u'), firstName, lastName, email, role: 'player', status: 'active', createdAt: new Date().toISOString(), ...hashSecret(body.passcode) }
  db.users.push(user)
  return startSession(user)
})

route('POST', '/auth/login', async ({ body }) => {
  const email = normEmail(body.email)
  throttle(email)
  const user = db.users.find((u) => u.email === email)
  if (!user || !checkSecret(body.secret ?? '', user.salt, user.hash)) {
    failedAttempt(email)
    fail(401, 'Email or passcode is incorrect.')
  }
  if (body.admin && user.role !== 'admin') fail(403, 'This is not an admin account')
  if (!body.admin && user.role === 'admin') fail(403, 'Admins sign in at the admin dashboard')
  if (user.status === 'suspended') fail(403, 'This account is suspended. Contact your game organisers.')
  attempts.delete(email)
  return startSession(user)
})

route('POST', '/auth/verify', async ({ req, body }) => {
  const { user } = authed(req)
  throttle(user.email)
  if (!checkSecret(body.secret ?? '', user.salt, user.hash)) {
    failedAttempt(user.email)
    fail(401, 'Incorrect passcode.')
  }
  attempts.delete(user.email)
  return { ok: true }
})

route('POST', '/auth/logout', ({ req }) => {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  delete db.sessions[token]
  save()
  return { ok: true }
})

// Player ---------------------------------------------------------------------
route('GET', '/me', ({ req }) => ({ user: publicUser(authed(req).user), settings: db.settings }))

route('DELETE', '/me', ({ req }) => {
  const { user } = authed(req, 'player')
  db.users = db.users.filter((u) => u.id !== user.id)
  delete db.banks[user.id]
  delete db.reads[user.id]
  for (const [t, s] of Object.entries(db.sessions)) if (s.userId === user.id) delete db.sessions[t]
  save()
  return { ok: true }
})

route('GET', '/bank', ({ req }) => ({ state: db.banks[authed(req, 'player').user.id] ?? null, settings: db.settings }))

route('PUT', '/bank', ({ req, body }) => {
  const { user } = authed(req, 'player')
  if (!body.state || typeof body.state !== 'object' || !Array.isArray(body.state.accounts)) fail(400, 'Invalid bank state')
  db.banks[user.id] = { ...body.state, savedAt: new Date().toISOString() }
  save()
  return { ok: true }
})

route('GET', '/sync', ({ req }) => {
  const { user } = authed(req, 'player')
  return {
    notifications: notificationsFor(user),
    grants: db.grants.filter((g) => g.userId === user.id),
    settings: db.settings,
  }
})

route('POST', '/grants/ack', ({ req, body }) => {
  const { user } = authed(req, 'player')
  const ids = new Set(Array.isArray(body.ids) ? body.ids : [])
  db.grants = db.grants.filter((g) => !(g.userId === user.id && ids.has(g.id)))
  save()
  return { ok: true }
})

route('POST', '/notifications/read', ({ req, body }) => {
  const { user } = authed(req, 'player')
  const ids = body.all ? notificationsFor(user).map((n) => n.id) : Array.isArray(body.ids) ? body.ids : []
  db.reads[user.id] = [...new Set([...(db.reads[user.id] ?? []), ...ids])].slice(-3000)
  save()
  return { ok: true }
})

route('GET', '/newsletters', ({ req }) => {
  authed(req, 'player')
  return db.newsletters.map((n) => ({ id: n.id, subject: n.subject, body: n.body, sentAt: n.sentAt }))
})

// Admin ----------------------------------------------------------------------
const admin = (req) => authed(req, 'admin').user
const players = () => db.users.filter((u) => u.role === 'player')

route('GET', '/admin/overview', ({ req }) => {
  admin(req)
  const now = Date.now()
  const ps = players()
  const balances = ps.map((u) => db.banks[u.id]?.accounts?.find((a) => a.id === 'acc-eur')?.balance ?? 0)
  const casino = ps.reduce((sum, u) => sum + (db.banks[u.id]?.transactions ?? []).filter((t) => t.category === 'casino').reduce((a, t) => a + t.amount, 0), 0)
  return {
    players: ps.length,
    active24h: ps.filter((u) => u.lastSeenAt && now - Date.parse(u.lastSeenAt) < 86_400_000).length,
    newThisWeek: ps.filter((u) => now - Date.parse(u.createdAt) < 7 * 86_400_000).length,
    suspended: ps.filter((u) => u.status === 'suspended').length,
    moneySupply: balances.reduce((a, b) => a + b, 0),
    casinoNet: casino,
    newsPublished: db.news.filter((n) => n.publishedAt).length,
    notificationsSent: db.notifications.length,
    recentPlayers: ps.slice(-6).reverse().map((u) => ({ ...publicUser(u), balance: db.banks[u.id]?.accounts?.find((a) => a.id === 'acc-eur')?.balance ?? null })),
    audit: db.audit.slice(0, 12).map((a) => ({ ...a, admin: db.users.find((u) => u.id === a.adminId)?.email ?? 'removed' })),
  }
})

route('GET', '/admin/users', ({ req, url }) => {
  admin(req)
  const q = (url.searchParams.get('q') ?? '').toLowerCase()
  return players()
    .filter((u) => !q || `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(q))
    .map((u) => ({ ...publicUser(u), lastSeenAt: u.lastSeenAt ?? null, balance: bankSummary(u.id).balance, pendingGrants: db.grants.filter((g) => g.userId === u.id).length }))
})

const findPlayer = (uid) => players().find((u) => u.id === uid) ?? fail(404, 'Player not found')

route('GET', '/admin/users/:id', ({ req, params }) => {
  admin(req)
  const u = findPlayer(params.id)
  return { user: { ...publicUser(u), lastSeenAt: u.lastSeenAt ?? null }, bank: bankSummary(u.id), grants: db.grants.filter((g) => g.userId === u.id) }
})

route('POST', '/admin/users/:id/grant', ({ req, params, body }) => {
  const a = admin(req)
  const u = findPlayer(params.id)
  const amount = Math.round(Number(body.amount) * 100) / 100
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) fail(400, 'Enter an amount between -1,000,000 and 1,000,000')
  const reason = str(body.reason, 120) || (amount > 0 ? 'Payment from Larp Bank' : 'Charge by Larp Bank')
  const g = { id: id('g'), userId: u.id, amount, reason, createdAt: new Date().toISOString() }
  db.grants.push(g)
  if (body.notify !== false) notify({ title: amount > 0 ? 'Money received' : 'Balance adjusted', body: `${reason}: ${amount > 0 ? '+' : '−'}€${Math.abs(amount).toFixed(2)}`, audience: [u.id], by: a.id })
  audit(a.id, 'grant', `${u.email} ${amount > 0 ? '+' : ''}${amount} (${reason})`)
  return g
})

route('POST', '/admin/users/:id/status', ({ req, params, body }) => {
  const a = admin(req)
  const u = findPlayer(params.id)
  if (!['active', 'suspended'].includes(body.status)) fail(400, 'Unknown status')
  u.status = body.status
  if (u.status === 'suspended') for (const [t, s] of Object.entries(db.sessions)) if (s.userId === u.id) delete db.sessions[t]
  audit(a.id, body.status === 'suspended' ? 'suspend' : 'reactivate', u.email)
  return publicUser(u)
})

route('POST', '/admin/users/:id/passcode', ({ req, params, body }) => {
  const a = admin(req)
  const u = findPlayer(params.id)
  if (!/^\d{4}$/.test(String(body.passcode ?? ''))) fail(400, 'Passcodes are 4 digits')
  Object.assign(u, hashSecret(body.passcode))
  audit(a.id, 'reset-passcode', u.email)
  return { ok: true }
})

route('DELETE', '/admin/users/:id', ({ req, params }) => {
  const a = admin(req)
  const u = findPlayer(params.id)
  db.users = db.users.filter((x) => x.id !== u.id)
  delete db.banks[u.id]
  delete db.reads[u.id]
  db.grants = db.grants.filter((g) => g.userId !== u.id)
  for (const [t, s] of Object.entries(db.sessions)) if (s.userId === u.id) delete db.sessions[t]
  audit(a.id, 'delete-player', u.email)
  return { ok: true }
})

// News CMS
route('GET', '/admin/news', ({ req }) => {
  admin(req)
  return [...db.news].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
})

function writeNews(n, body) {
  n.title = str(body.title, 140) || fail(400, 'Give the article a title')
  n.summary = str(body.summary, 300)
  n.body = str(body.body, 20000)
  n.pinned = !!body.pinned
  if (body.published && !n.publishedAt) n.publishedAt = new Date().toISOString()
  if (!body.published) n.publishedAt = null
  n.updatedAt = new Date().toISOString()
}

route('POST', '/admin/news', ({ req, body }) => {
  const a = admin(req)
  const n = { id: id('a'), createdAt: new Date().toISOString(), authorId: a.id }
  writeNews(n, body)
  db.news.push(n)
  if (n.publishedAt && body.notify) notify({ kind: 'news', title: n.title, body: n.summary || 'New article from the bank', link: `/news/${n.id}`, audience: 'all', by: a.id })
  audit(a.id, 'news-create', n.title)
  return n
})

route('PUT', '/admin/news/:id', ({ req, params, body }) => {
  const a = admin(req)
  const n = db.news.find((x) => x.id === params.id) ?? fail(404, 'Article not found')
  const wasPublished = !!n.publishedAt
  writeNews(n, body)
  if (n.publishedAt && !wasPublished && body.notify) notify({ kind: 'news', title: n.title, body: n.summary || 'New article from the bank', link: `/news/${n.id}`, audience: 'all', by: a.id })
  audit(a.id, 'news-update', n.title)
  save()
  return n
})

route('DELETE', '/admin/news/:id', ({ req, params }) => {
  const a = admin(req)
  const n = db.news.find((x) => x.id === params.id) ?? fail(404, 'Article not found')
  db.news = db.news.filter((x) => x.id !== n.id)
  audit(a.id, 'news-delete', n.title)
  return { ok: true }
})

// Notifications
route('GET', '/admin/notifications', ({ req }) => {
  admin(req)
  const ps = players()
  return db.notifications.slice(0, 100).map((n) => {
    const audience = n.audience === 'all' ? ps.filter((u) => u.createdAt <= n.createdAt) : ps.filter((u) => n.audience.includes(u.id))
    const read = audience.filter((u) => (db.reads[u.id] ?? []).includes(n.id)).length
    return { ...n, audienceLabel: n.audience === 'all' ? 'All players' : audience.map((u) => `${u.firstName} ${u.lastName}`).join(', ') || 'Removed players', recipients: audience.length, read }
  })
})

route('POST', '/admin/notifications', ({ req, body }) => {
  const a = admin(req)
  const title = str(body.title, 120) || fail(400, 'Add a title')
  const text = str(body.body, 2000)
  let audience = 'all'
  if (body.audience !== 'all') {
    const ids = (Array.isArray(body.audience) ? body.audience : []).filter((x) => players().some((u) => u.id === x))
    if (!ids.length) fail(400, 'Pick at least one player')
    audience = ids
  }
  const link = str(body.link, 200) || null
  const n = notify({ title, body: text, audience, link, by: a.id })
  audit(a.id, 'notify', `${title} → ${audience === 'all' ? 'all players' : `${audience.length} player(s)`}`)
  return n
})

// Newsletters
route('GET', '/admin/newsletters', ({ req }) => {
  admin(req)
  return db.newsletters
})

route('POST', '/admin/newsletters', ({ req, body }) => {
  const a = admin(req)
  const subject = str(body.subject, 160) || fail(400, 'Add a subject')
  const text = str(body.body, 50000) || fail(400, 'Write the newsletter')
  const n = { id: id('l'), subject, body: text, sentAt: new Date().toISOString(), recipients: players().length, by: a.id }
  db.newsletters.unshift(n)
  notify({ kind: 'newsletter', title: subject, body: text.split('\n').find((l) => l.trim())?.slice(0, 160) ?? '', link: `/inbox?letter=${n.id}`, audience: 'all', by: a.id })
  audit(a.id, 'newsletter', subject)
  return n
})

// Landing page + settings
route('GET', '/admin/landing', ({ req }) => (admin(req), db.landing))
route('PUT', '/admin/landing', ({ req, body }) => {
  const a = admin(req)
  db.landing = {
    heroTitle: str(body.heroTitle, 120) || db.landing.heroTitle,
    heroSubtitle: str(body.heroSubtitle, 500),
    ctaPrimary: str(body.ctaPrimary, 40) || 'Open an account',
    ctaSecondary: str(body.ctaSecondary, 40),
    features: (Array.isArray(body.features) ? body.features : []).slice(0, 8).map((f) => ({ icon: str(f.icon, 20) || 'wallet', title: str(f.title, 80), body: str(f.body, 400) })).filter((f) => f.title),
    faq: (Array.isArray(body.faq) ? body.faq : []).slice(0, 12).map((f) => ({ q: str(f.q, 200), a: str(f.a, 1000) })).filter((f) => f.q),
  }
  audit(a.id, 'landing-update', db.landing.heroTitle)
  return db.landing
})

route('GET', '/admin/settings', ({ req }) => (admin(req), db.settings))
route('PUT', '/admin/settings', ({ req, body }) => {
  const a = admin(req)
  const num = (v, min, max, fallback) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v) * 100) / 100)) : fallback)
  db.settings = {
    uitkering: num(body.uitkering, 0, 100000, db.settings.uitkering),
    startingBalance: num(body.startingBalance, 0, 1_000_000, db.settings.startingBalance),
    casinoEnabled: !!body.casinoEnabled,
    marketsEnabled: !!body.marketsEnabled,
    signupsOpen: !!body.signupsOpen,
    announcement: { active: !!body.announcement?.active, text: str(body.announcement?.text, 240) },
  }
  audit(a.id, 'settings-update', JSON.stringify({ uitkering: db.settings.uitkering, startingBalance: db.settings.startingBalance }))
  return db.settings
})

route('PUT', '/admin/password', ({ req, body }) => {
  const a = admin(req)
  if (!checkSecret(body.current ?? '', a.salt, a.hash)) fail(401, 'Current password is incorrect')
  if (String(body.next ?? '').length < 10) fail(400, 'Use at least 10 characters')
  Object.assign(a, hashSecret(body.next))
  audit(a.id, 'password-change', a.email)
  return { ok: true }
})

/* ------------------------------------------------------------------ handler */

export async function handleApi(req, res) {
  const url = new URL(req.url, 'http://local')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  for (const r of routes) {
    if (r.method !== req.method) continue
    const m = r.re.exec(path)
    if (!m) continue
    try {
      const body = req.method === 'GET' || req.method === 'DELETE' ? {} : await readBody(req)
      const result = await r.handler({ req, res, url, body, params: Object.fromEntries(Object.entries(m.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)])) })
      return send(res, 200, result)
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message })
      console.error('[larp-bank] api error', e)
      return send(res, 500, { error: 'Something went wrong' })
    }
  }
  send(res, 404, { error: 'Not found' })
}
