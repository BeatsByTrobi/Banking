// Trick API. Mounted at /api by the dev server (Vite plugin) and by server/index.mjs.
//
// Players sign in with email + 4-digit passcode, admins with email + password.
// Each player's bank state is written by their own client; admins never edit it
// directly but queue "grants" (balance adjustments and admin-made transactions)
// that the client books on its next sync.
// All SQL goes through prepared statements.

import { randomBytes } from 'node:crypto'
import {
  audit, checkSecret, db, DEFAULT_LANDING, DEFAULT_SETTINGS, emailHash, emailHint, ensureAdmin, getKv, hashSecret, importLegacyJson, newId, normEmail, now, setKv, tokenHash, tx,
} from './db.mjs'

importLegacyJson()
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
  res.setHeader('x-content-type-options', 'nosniff')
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
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
const settings = () => getKv('settings', DEFAULT_SETTINGS)

function publicUser(u) {
  const handle = '@' + (u.first_name + u.last_name).toLowerCase().replace(/[^a-z0-9]/g, '')
  return { id: u.id, firstName: u.first_name, lastName: u.last_name, email: u.email_hint, handle, role: u.role, status: u.status, createdAt: u.created_at, lastSeenAt: u.last_seen_at ?? null }
}

const q = {
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  userByEmail: db.prepare('SELECT * FROM users WHERE email_hash = ?'),
  touch: db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?'),
  session: db.prepare('SELECT * FROM sessions WHERE token_hash = ?'),
  addSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
  dropSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  dropUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
  expireSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
  setSecret: db.prepare('UPDATE users SET secret_salt = ?, secret_hash = ?, peppered = 1 WHERE id = ?'),
  bank: db.prepare('SELECT state, saved_at, rev FROM banks WHERE user_id = ?'),
  saveBank: db.prepare('INSERT INTO banks (user_id, state, saved_at, rev) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET state = excluded.state, saved_at = excluded.saved_at, rev = excluded.rev'),
  backupBank: db.prepare('INSERT INTO bank_backups (user_id, state, saved_at, replaced_at) VALUES (?, ?, ?, ?)'),
}

function startSession(user) {
  const token = randomBytes(24).toString('base64url')
  q.expireSessions.run(Date.now())
  q.addSession.run(tokenHash(token), user.id, Date.now() + SESSION_DAYS * 86_400_000)
  q.touch.run(now(), user.id)
  return { token, user: publicUser(q.userById.get(user.id)) }
}

function authed(req, role) {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  const s = token && q.session.get(tokenHash(token))
  if (!s || s.expires_at < Date.now()) fail(401, 'Please sign in again')
  const user = q.userById.get(s.user_id)
  if (!user) fail(401, 'Account no longer exists')
  if (user.status === 'suspended') fail(403, 'This account is suspended')
  if (role && user.role !== role) fail(403, 'Not allowed')
  if (!user.last_seen_at || Date.now() - Date.parse(user.last_seen_at) > 60_000) q.touch.run(now(), user.id)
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

/** Check a password/passcode; upgrade legacy (unpeppered) hashes on success. */
function verify(user, secret) {
  const ok = checkSecret(secret, user.secret_salt, user.secret_hash, user.peppered)
  if (ok && !user.peppered) {
    const { salt, hash } = hashSecret(secret)
    q.setSecret.run(salt, hash, user.id)
  }
  return ok
}

const parseBank = (row) => (row ? JSON.parse(row.state) : null)

function bankSummary(userId) {
  const row = q.bank.get(userId)
  const s = parseBank(row)
  if (!s) return { balance: null, accounts: [], transactions: [], casinoNet: 0, updatedAt: null }
  return {
    balance: s.accounts?.find((a) => a.id === 'acc-eur')?.balance ?? 0,
    accounts: (s.accounts ?? []).map((a) => ({ name: a.name, currency: a.currency, balance: a.balance })),
    transactions: (s.transactions ?? []).slice(0, 25),
    casinoNet: (s.transactions ?? []).filter((t) => t.category === 'casino').reduce((a, t) => a + t.amount, 0),
    updatedAt: row.saved_at,
  }
}

/* --------------------------------------------------------- notifications */

const qn = {
  insert: db.prepare('INSERT INTO notifications (id, kind, title, body, link, audience, created_at, by_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
  target: db.prepare('INSERT OR IGNORE INTO notification_targets (notification_id, user_id) VALUES (?, ?)'),
  forUser: db.prepare(`
    SELECT n.*, EXISTS (SELECT 1 FROM notification_reads r WHERE r.user_id = ? AND r.notification_id = n.id) AS is_read
    FROM notifications n
    WHERE (n.audience = 'all' AND n.created_at >= ?) OR EXISTS (SELECT 1 FROM notification_targets t WHERE t.notification_id = n.id AND t.user_id = ?)
    ORDER BY n.created_at DESC LIMIT 100`),
  read: db.prepare('INSERT OR IGNORE INTO notification_reads (user_id, notification_id) VALUES (?, ?)'),
}

function notify({ title, body = '', audience, kind = 'notification', link = null, by = null }) {
  const id = newId('n')
  tx(() => {
    qn.insert.run(id, kind, title, body, link, audience === 'all' ? 'all' : 'some', now(), by)
    if (audience !== 'all') for (const uid of audience) qn.target.run(id, uid)
  })
  return id
}

function notificationsFor(user) {
  return qn.forUser.all(user.id, user.created_at, user.id).map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, createdAt: n.created_at, read: !!n.is_read }))
}

const publicNews = (n, full = false) => ({ id: n.id, title: n.title, summary: n.summary, ...(full ? { body: n.body } : {}), pinned: !!n.pinned, publishedAt: n.published_at })
const adminNews = (n) => ({ ...publicNews(n, true), createdAt: n.created_at, updatedAt: n.updated_at })

/* -------------------------------------------------------------- tickets */

const CATEGORIES = ['account', 'payments', 'casino', 'other']
const qt = {
  insert: db.prepare('INSERT INTO tickets (id, user_id, subject, category, status, created_at, updated_at, unread_admin, unread_player) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
  message: db.prepare('INSERT INTO ticket_messages (id, ticket_id, author_id, author_role, body, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
  byId: db.prepare('SELECT * FROM tickets WHERE id = ?'),
  forUser: db.prepare('SELECT * FROM tickets WHERE user_id = ? ORDER BY updated_at DESC'),
  messages: db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC'),
  lastMessage: db.prepare('SELECT body, author_role FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at DESC LIMIT 1'),
  update: db.prepare('UPDATE tickets SET status = ?, updated_at = ?, unread_admin = ?, unread_player = ? WHERE id = ?'),
}

function ticketView(t, withMessages = false) {
  const last = qt.lastMessage.get(t.id)
  const u = q.userById.get(t.user_id)
  return {
    id: t.id,
    subject: t.subject,
    category: t.category,
    status: t.status,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
    unreadAdmin: !!t.unread_admin,
    unreadPlayer: !!t.unread_player,
    preview: last ? `${last.author_role === 'admin' ? 'Support: ' : ''}${last.body.slice(0, 120)}` : '',
    player: u ? { id: u.id, name: `${u.first_name} ${u.last_name}`, email: u.email_hint } : null,
    ...(withMessages ? { messages: qt.messages.all(t.id).map((m) => ({ id: m.id, role: m.author_role, body: m.body, createdAt: m.created_at })) } : {}),
  }
}

/* --------------------------------------------------------------- grants */

const qg = {
  insert: db.prepare('INSERT INTO grants (id, user_id, amount, reason, created_at, meta, by_id) VALUES (?, ?, ?, ?, ?, ?, ?)'),
  pendingFor: db.prepare('SELECT * FROM grants WHERE user_id = ? AND acked_at IS NULL ORDER BY created_at ASC'),
  pendingCount: db.prepare('SELECT COUNT(*) AS c FROM grants WHERE user_id = ? AND acked_at IS NULL'),
  ack: db.prepare('UPDATE grants SET acked_at = ? WHERE id = ? AND user_id = ? AND acked_at IS NULL'),
}

function grantView(g) {
  let meta = null
  try {
    meta = g.meta ? JSON.parse(g.meta) : null
  } catch {
    /* ignore a damaged row; it still pays out as a plain adjustment */
  }
  return { id: g.id, amount: g.amount, reason: g.reason, createdAt: g.created_at, tx: meta }
}

/** Categories an admin can book a transaction under (see src/data/types.ts). */
const TX_CATEGORIES = ['groceries', 'restaurants', 'transport', 'shopping', 'entertainment', 'bills', 'travel', 'housing', 'transfers', 'income', 'topup', 'savings', 'casino']
const TX_STATUS = ['completed', 'pending', 'declined']

/* ------------------------------------------------------------------- routes */

const routes = []
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), handler })

// Public ---------------------------------------------------------------------
route('GET', '/public/site', () => ({ settings: settings(), landing: getKv('landing', DEFAULT_LANDING) }))
route('GET', '/public/news', ({ url }) => {
  const limit = Math.min(50, Number(url.searchParams.get('limit')) || 20)
  return db.prepare('SELECT * FROM news WHERE published_at IS NOT NULL ORDER BY pinned DESC, published_at DESC LIMIT ?').all(limit).map((n) => publicNews(n))
})
route('GET', '/public/news/:id', ({ params }) => {
  const n = db.prepare('SELECT * FROM news WHERE id = ? AND published_at IS NOT NULL').get(params.id)
  if (!n) fail(404, 'Article not found')
  return publicNews(n, true)
})

// Auth -----------------------------------------------------------------------
route('POST', '/auth/signup', ({ body }) => {
  if (!settings().signupsOpen) fail(403, 'Sign-ups are closed at the moment')
  const firstName = str(body.firstName, 30)
  const lastName = str(body.lastName, 30)
  const email = normEmail(str(body.email, 200))
  if (!firstName || !lastName) fail(400, 'Enter your first and last name.')
  if (!validEmail(email)) fail(400, 'Enter a valid email address.')
  if (!/^\d{4}$/.test(String(body.passcode ?? ''))) fail(400, 'Choose a 4-digit passcode.')
  if (q.userByEmail.get(emailHash(email))) fail(409, 'An account with this email already exists.')
  const { salt, hash } = hashSecret(body.passcode)
  const id = newId('u')
  db.prepare('INSERT INTO users (id, first_name, last_name, email_hash, email_hint, role, status, secret_salt, secret_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id, firstName, lastName, emailHash(email), emailHint(email), 'player', 'active', salt, hash, now(),
  )
  return startSession(q.userById.get(id))
})

route('POST', '/auth/login', ({ body }) => {
  const key = emailHash(str(body.email, 200))
  throttle(key)
  const user = q.userByEmail.get(key)
  if (!user || !verify(user, String(body.secret ?? ''))) {
    failedAttempt(key)
    fail(401, 'Email or passcode is incorrect.')
  }
  if (body.admin && user.role !== 'admin') fail(403, 'This is not an admin account')
  if (!body.admin && user.role === 'admin') fail(403, 'Admins sign in at the admin dashboard')
  if (user.status === 'suspended') fail(403, 'This account is suspended. Contact support.')
  attempts.delete(key)
  return startSession(user)
})

route('POST', '/auth/verify', ({ req, body }) => {
  const { user } = authed(req)
  throttle(user.email_hash)
  if (!verify(user, String(body.secret ?? ''))) {
    failedAttempt(user.email_hash)
    fail(401, 'Incorrect passcode.')
  }
  attempts.delete(user.email_hash)
  return { ok: true }
})

route('POST', '/auth/logout', ({ req }) => {
  q.dropSession.run(tokenHash((req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')))
  return { ok: true }
})

// Player ---------------------------------------------------------------------
route('GET', '/me', ({ req }) => ({ user: publicUser(authed(req).user), settings: settings() }))

route('DELETE', '/me', ({ req }) => {
  const { user } = authed(req, 'player')
  db.prepare('DELETE FROM users WHERE id = ?').run(user.id)
  return { ok: true }
})

route('GET', '/bank', ({ req }) => {
  const row = q.bank.get(authed(req, 'player').user.id)
  return { state: parseBank(row), rev: row?.rev ?? 0, settings: settings() }
})

// Each save names the revision it was based on. If another window saved in between,
// the save is refused (409) and the app reloads the latest state, so one window can't
// silently wipe what another booked. A save without a revision comes from an app
// loaded before revisions existed and is accepted as before.
route('PUT', '/bank', ({ req, body }) => {
  const { user } = authed(req, 'player')
  if (!body.state || typeof body.state !== 'object' || !Array.isArray(body.state.accounts)) fail(400, 'Invalid bank state')
  const at = now()
  return tx(() => {
    const row = q.bank.get(user.id)
    const rev = row?.rev ?? 0
    if (body.rev !== undefined && Number(body.rev) !== rev) fail(409, 'Your account changed in another window.')
    const old = row ? JSON.parse(row.state) : null
    if (old && old.version !== body.state.version) q.backupBank.run(user.id, row.state, row.saved_at, at)
    q.saveBank.run(user.id, JSON.stringify(body.state), at, rev + 1)
    ackApplied(user.id, body.state, at)
    return { ok: true, rev: rev + 1 }
  })
})

/**
 * A grant counts as delivered once a saved bank state lists it in appliedGrants, so a
 * save that never arrives can't lose an admin's transaction. Returns what is still due.
 */
function ackApplied(userId, state, at = now()) {
  const applied = new Set(Array.isArray(state?.appliedGrants) ? state.appliedGrants : [])
  return qg.pendingFor.all(userId).filter((g) => (applied.has(g.id) ? (qg.ack.run(at, g.id, userId), false) : true))
}

route('GET', '/sync', ({ req }) => {
  const { user } = authed(req, 'player')
  const bank = q.bank.get(user.id)
  return {
    notifications: notificationsFor(user),
    grants: ackApplied(user.id, parseBank(bank)).map(grantView),
    bankRev: bank?.rev ?? 0,
    unreadTickets: db.prepare('SELECT COUNT(*) AS c FROM tickets WHERE user_id = ? AND unread_player = 1').get(user.id).c,
    settings: settings(),
  }
})

route('POST', '/grants/ack', ({ req, body }) => {
  const { user } = authed(req, 'player')
  const at = now()
  tx(() => {
    for (const id of Array.isArray(body.ids) ? body.ids : []) qg.ack.run(at, String(id), user.id)
  })
  return { ok: true }
})

route('POST', '/notifications/read', ({ req, body }) => {
  const { user } = authed(req, 'player')
  const ids = body.all ? notificationsFor(user).map((n) => n.id) : Array.isArray(body.ids) ? body.ids.map(String) : []
  tx(() => {
    for (const id of ids) qn.read.run(user.id, id)
  })
  return { ok: true }
})

route('GET', '/newsletters', ({ req }) => {
  authed(req, 'player')
  return db.prepare('SELECT id, subject, body, sent_at AS sentAt FROM newsletters ORDER BY sent_at DESC').all()
})

// Support (player) -------------------------------------------------------------
route('GET', '/support/tickets', ({ req }) => {
  const { user } = authed(req, 'player')
  return qt.forUser.all(user.id).map((t) => ticketView(t))
})

route('POST', '/support/tickets', ({ req, body }) => {
  const { user } = authed(req, 'player')
  const subject = str(body.subject, 120) || fail(400, 'Add a subject')
  const message = str(body.message, 4000) || fail(400, 'Describe what you need help with')
  const category = CATEGORIES.includes(body.category) ? body.category : 'other'
  const open = db.prepare("SELECT COUNT(*) AS c FROM tickets WHERE user_id = ? AND status != 'closed'").get(user.id).c
  if (open >= 5) fail(429, 'You already have 5 open tickets. Close one or wait for an answer.')
  const id = newId('t')
  tx(() => {
    qt.insert.run(id, user.id, subject, category, 'open', now(), now(), 1, 0)
    qt.message.run(newId('m'), id, user.id, 'player', message, now())
  })
  return ticketView(qt.byId.get(id), true)
})

const ownTicket = (user, id) => {
  const t = qt.byId.get(id)
  if (!t || t.user_id !== user.id) fail(404, 'Ticket not found')
  return t
}

route('GET', '/support/tickets/:id', ({ req, params }) => {
  const { user } = authed(req, 'player')
  const t = ownTicket(user, params.id)
  if (t.unread_player) qt.update.run(t.status, t.updated_at, t.unread_admin, 0, t.id)
  return ticketView(qt.byId.get(t.id), true)
})

route('POST', '/support/tickets/:id/messages', ({ req, params, body }) => {
  const { user } = authed(req, 'player')
  const t = ownTicket(user, params.id)
  const text = str(body.body, 4000) || fail(400, 'Write a message')
  tx(() => {
    qt.message.run(newId('m'), t.id, user.id, 'player', text, now())
    qt.update.run('open', now(), 1, 0, t.id)
  })
  return ticketView(qt.byId.get(t.id), true)
})

route('POST', '/support/tickets/:id/close', ({ req, params }) => {
  const { user } = authed(req, 'player')
  const t = ownTicket(user, params.id)
  qt.update.run('closed', now(), t.unread_admin, 0, t.id)
  return ticketView(qt.byId.get(t.id), true)
})

// Admin ----------------------------------------------------------------------
const admin = (req) => authed(req, 'admin').user
const findPlayer = (id) => db.prepare("SELECT * FROM users WHERE id = ? AND role = 'player'").get(id) ?? fail(404, 'Player not found')
const balanceOf = (userId) => parseBank(q.bank.get(userId))?.accounts?.find((a) => a.id === 'acc-eur')?.balance ?? null

route('GET', '/admin/overview', ({ req }) => {
  admin(req)
  const players = db.prepare("SELECT * FROM users WHERE role = 'player'").all()
  const nowMs = Date.now()
  let moneySupply = 0
  let casinoNet = 0
  for (const p of players) {
    const s = parseBank(q.bank.get(p.id))
    moneySupply += s?.accounts?.find((a) => a.id === 'acc-eur')?.balance ?? 0
    casinoNet += (s?.transactions ?? []).filter((t) => t.category === 'casino').reduce((a, t) => a + t.amount, 0)
  }
  return {
    players: players.length,
    active24h: players.filter((u) => u.last_seen_at && nowMs - Date.parse(u.last_seen_at) < 86_400_000).length,
    newThisWeek: players.filter((u) => nowMs - Date.parse(u.created_at) < 7 * 86_400_000).length,
    suspended: players.filter((u) => u.status === 'suspended').length,
    moneySupply,
    casinoNet,
    openTickets: db.prepare("SELECT COUNT(*) AS c FROM tickets WHERE status != 'closed'").get().c,
    newsPublished: db.prepare('SELECT COUNT(*) AS c FROM news WHERE published_at IS NOT NULL').get().c,
    notificationsSent: db.prepare('SELECT COUNT(*) AS c FROM notifications').get().c,
    recentPlayers: players.slice(-6).reverse().map((u) => ({ ...publicUser(u), balance: balanceOf(u.id) })),
    audit: db
      .prepare('SELECT a.*, u.email_hint FROM audit a LEFT JOIN users u ON u.id = a.admin_id ORDER BY a.id DESC LIMIT 12')
      .all()
      .map((a) => ({ at: a.at, action: a.action, detail: a.detail, admin: a.email_hint ?? 'removed' })),
  }
})

route('GET', '/admin/badges', ({ req }) => {
  admin(req)
  return { tickets: db.prepare('SELECT COUNT(*) AS c FROM tickets WHERE unread_admin = 1').get().c }
})

route('GET', '/admin/users', ({ req, url }) => {
  admin(req)
  const term = str(url.searchParams.get('q') ?? '', 200).toLowerCase()
  // A full email address is matched through its hash; anything else by name.
  const rows = validEmail(term)
    ? db.prepare("SELECT * FROM users WHERE role = 'player' AND email_hash = ?").all(emailHash(term))
    : db.prepare("SELECT * FROM users WHERE role = 'player' AND (? = '' OR lower(first_name || ' ' || last_name) LIKE ? OR email_hint LIKE ?) ORDER BY created_at DESC").all(term, `%${term}%`, `%${term}%`)
  return rows.map((u) => ({ ...publicUser(u), balance: balanceOf(u.id), pendingGrants: qg.pendingCount.get(u.id).c }))
})

route('GET', '/admin/users/:id', ({ req, params }) => {
  admin(req)
  const u = findPlayer(params.id)
  return {
    user: publicUser(u),
    bank: bankSummary(u.id),
    grants: qg.pendingFor.all(u.id).map(grantView),
    tickets: qt.forUser.all(u.id).map((t) => ticketView(t)),
  }
})

route('POST', '/admin/users/:id/grant', ({ req, params, body }) => {
  const a = admin(req)
  const u = findPlayer(params.id)
  const amount = Math.round(Number(body.amount) * 100) / 100
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) fail(400, 'Enter an amount between -1,000,000 and 1,000,000')
  const reason = str(body.reason, 120) || (amount > 0 ? 'Payment from Trick' : 'Charge by Trick')
  const g = { id: newId('g'), userId: u.id, amount, reason, createdAt: now() }
  qg.insert.run(g.id, u.id, amount, reason, g.createdAt, null, a.id)
  if (body.notify !== false) notify({ title: amount > 0 ? 'Money received' : 'Balance adjusted', body: `${reason}: ${amount > 0 ? '+' : '−'}€${Math.abs(amount).toFixed(2)}`, audience: [u.id], by: a.id })
  audit(a.id, 'grant', `${u.first_name} ${u.last_name} ${amount > 0 ? '+' : ''}${amount} (${reason})`)
  return g
})

/*
 * Admin-made transactions: a purchase at Apple, a salary from Netflix, a refund…
 * Each one is queued as a grant per player and booked by the player's app on its
 * next sync, so the balance and the statement change together.
 */
route('POST', '/admin/transactions', ({ req, body }) => {
  const a = admin(req)
  const direction = body.direction === 'in' ? 'in' : body.direction === 'out' ? 'out' : fail(400, 'Choose incoming or outgoing')
  const value = Math.round(Math.abs(Number(body.amount)) * 100) / 100
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) fail(400, 'Enter an amount between 0.01 and 1,000,000')
  const amount = direction === 'in' ? value : -value
  const title = str(body.title, 80) || fail(400, 'Enter who the transaction is with')
  const brand = /^[a-z0-9]{1,30}$/.test(String(body.brand ?? '')) ? String(body.brand) : undefined
  const category = TX_CATEGORIES.includes(body.category) ? body.category : undefined
  const status = TX_STATUS.includes(body.status) ? body.status : 'completed'
  let date
  if (body.date) {
    const ms = Date.parse(String(body.date))
    if (!Number.isFinite(ms) || ms < Date.parse('2000-01-01')) fail(400, 'Enter a valid date')
    if (ms > Date.now() + 5 * 60_000) fail(400, 'The date can’t be in the future')
    date = new Date(ms).toISOString()
  }
  const meta = { title, subtitle: str(body.subtitle, 80) || undefined, brand, category, status, date, card: direction === 'out' && !!body.card, note: str(body.note, 200) || undefined }

  const ids = body.userIds === 'all'
    ? db.prepare("SELECT id FROM users WHERE role = 'player' AND status = 'active'").all().map((r) => r.id)
    : [...new Set((Array.isArray(body.userIds) ? body.userIds : []).map(String))]
  if (!ids.length) fail(400, 'Choose at least one player')
  if (ids.length > 5000) fail(400, 'Too many players at once')
  const players = ids.map(findPlayer)

  const createdAt = now()
  const reason = meta.subtitle ? `${title} · ${meta.subtitle}` : title
  const sign = amount > 0 ? '+' : '−'
  const created = []
  tx(() => {
    for (const u of players) {
      const id = newId('g')
      qg.insert.run(id, u.id, amount, reason, createdAt, JSON.stringify(meta), a.id)
      created.push(id)
    }
  })
  if (body.notify !== false && status !== 'declined') {
    notify({
      title: amount > 0 ? `${title} sent you money` : `Payment to ${title}`,
      body: `${sign}€${value.toFixed(2)}${meta.subtitle ? ` · ${meta.subtitle}` : ''}${status === 'pending' ? ' (pending)' : ''}`,
      audience: players.map((u) => u.id),
      by: a.id,
    })
  }
  audit(a.id, 'transaction', `${players.length === 1 ? `${players[0].first_name} ${players[0].last_name}` : `${players.length} players`}: ${title} ${sign}${value}${status !== 'completed' ? ` (${status})` : ''}`)
  return { ok: true, count: created.length, ids: created }
})

route('GET', '/admin/transactions', ({ req, url }) => {
  admin(req)
  const user = url.searchParams.get('user')
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 100))
  const rows = db
    .prepare(`
      SELECT g.*, u.first_name, u.last_name, b.email_hint AS by_hint
      FROM grants g JOIN users u ON u.id = g.user_id LEFT JOIN users b ON b.id = g.by_id
      WHERE (? IS NULL OR g.user_id = ?)
      ORDER BY g.created_at DESC, g.rowid DESC LIMIT ?`)
    .all(user, user, limit)
  return rows.map((g) => ({
    ...grantView(g),
    deliveredAt: g.acked_at,
    player: { id: g.user_id, name: `${g.first_name} ${g.last_name}` },
    by: g.by_hint ?? null,
  }))
})

route('DELETE', '/admin/transactions/:id', ({ req, params }) => {
  const a = admin(req)
  const g = db.prepare('SELECT g.*, u.first_name, u.last_name FROM grants g JOIN users u ON u.id = g.user_id WHERE g.id = ?').get(params.id) ?? fail(404, 'Transaction not found')
  if (g.acked_at) fail(409, 'The player’s app already booked this one. Create an opposite transaction to undo it.')
  db.prepare('DELETE FROM grants WHERE id = ? AND acked_at IS NULL').run(g.id)
  audit(a.id, 'transaction-cancel', `${g.first_name} ${g.last_name}: ${g.reason} ${g.amount}`)
  return { ok: true }
})

route('POST', '/admin/users/:id/status', ({ req, params, body }) => {
  const a = admin(req)
  const u = findPlayer(params.id)
  if (!['active', 'suspended'].includes(body.status)) fail(400, 'Unknown status')
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(body.status, u.id)
  if (body.status === 'suspended') q.dropUserSessions.run(u.id)
  audit(a.id, body.status === 'suspended' ? 'suspend' : 'reactivate', `${u.first_name} ${u.last_name}`)
  return publicUser(q.userById.get(u.id))
})

route('POST', '/admin/users/:id/passcode', ({ req, params, body }) => {
  const a = admin(req)
  const u = findPlayer(params.id)
  if (!/^\d{4}$/.test(String(body.passcode ?? ''))) fail(400, 'Passcodes are 4 digits')
  const { salt, hash } = hashSecret(body.passcode)
  q.setSecret.run(salt, hash, u.id)
  q.dropUserSessions.run(u.id)
  audit(a.id, 'reset-passcode', `${u.first_name} ${u.last_name}`)
  return { ok: true }
})

route('DELETE', '/admin/users/:id', ({ req, params }) => {
  const a = admin(req)
  const u = findPlayer(params.id)
  db.prepare('DELETE FROM users WHERE id = ?').run(u.id)
  audit(a.id, 'delete-player', `${u.first_name} ${u.last_name}`)
  return { ok: true }
})

// News CMS
route('GET', '/admin/news', ({ req }) => {
  admin(req)
  return db.prepare('SELECT * FROM news ORDER BY updated_at DESC').all().map(adminNews)
})

function newsFields(body, current) {
  const title = str(body.title, 140) || fail(400, 'Give the article a title')
  const publishedAt = body.published ? current?.published_at ?? now() : null
  return { title, summary: str(body.summary, 300), body: str(body.body, 20000), pinned: body.pinned ? 1 : 0, publishedAt }
}

route('POST', '/admin/news', ({ req, body }) => {
  const a = admin(req)
  const f = newsFields(body)
  const id = newId('a')
  db.prepare('INSERT INTO news (id, title, summary, body, pinned, published_at, created_at, updated_at, author_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, f.title, f.summary, f.body, f.pinned, f.publishedAt, now(), now(), a.id)
  if (f.publishedAt && body.notify) notify({ kind: 'news', title: f.title, body: f.summary || 'New article from the bank', link: `/news/${id}`, audience: 'all', by: a.id })
  audit(a.id, 'news-create', f.title)
  return adminNews(db.prepare('SELECT * FROM news WHERE id = ?').get(id))
})

route('PUT', '/admin/news/:id', ({ req, params, body }) => {
  const a = admin(req)
  const cur = db.prepare('SELECT * FROM news WHERE id = ?').get(params.id) ?? fail(404, 'Article not found')
  const f = newsFields(body, cur)
  db.prepare('UPDATE news SET title = ?, summary = ?, body = ?, pinned = ?, published_at = ?, updated_at = ? WHERE id = ?').run(f.title, f.summary, f.body, f.pinned, f.publishedAt, now(), cur.id)
  if (f.publishedAt && !cur.published_at && body.notify) notify({ kind: 'news', title: f.title, body: f.summary || 'New article from the bank', link: `/news/${cur.id}`, audience: 'all', by: a.id })
  audit(a.id, 'news-update', f.title)
  return adminNews(db.prepare('SELECT * FROM news WHERE id = ?').get(cur.id))
})

route('DELETE', '/admin/news/:id', ({ req, params }) => {
  const a = admin(req)
  const cur = db.prepare('SELECT * FROM news WHERE id = ?').get(params.id) ?? fail(404, 'Article not found')
  db.prepare('DELETE FROM news WHERE id = ?').run(cur.id)
  audit(a.id, 'news-delete', cur.title)
  return { ok: true }
})

// Notifications
route('GET', '/admin/notifications', ({ req }) => {
  admin(req)
  const players = db.prepare("SELECT id, first_name, last_name, created_at FROM users WHERE role = 'player'").all()
  const targets = db.prepare('SELECT u.id, u.first_name, u.last_name FROM notification_targets t JOIN users u ON u.id = t.user_id WHERE t.notification_id = ?')
  const reads = db.prepare('SELECT user_id FROM notification_reads WHERE notification_id = ?')
  return db
    .prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100')
    .all()
    .map((n) => {
      const audience = n.audience === 'all' ? players.filter((u) => u.created_at <= n.created_at) : targets.all(n.id)
      const readers = new Set(reads.all(n.id).map((r) => r.user_id))
      return {
        id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, createdAt: n.created_at,
        audienceLabel: n.audience === 'all' ? 'All players' : audience.map((u) => `${u.first_name} ${u.last_name}`).join(', ') || 'Removed players',
        recipients: audience.length,
        read: audience.filter((u) => readers.has(u.id)).length,
      }
    })
})

route('POST', '/admin/notifications', ({ req, body }) => {
  const a = admin(req)
  const title = str(body.title, 120) || fail(400, 'Add a title')
  let audience = 'all'
  if (body.audience !== 'all') {
    const ids = (Array.isArray(body.audience) ? body.audience : []).map(String).filter((id) => db.prepare("SELECT 1 FROM users WHERE id = ? AND role = 'player'").get(id))
    if (!ids.length) fail(400, 'Pick at least one player')
    audience = ids
  }
  const id = notify({ title, body: str(body.body, 2000), audience, link: str(body.link, 200) || null, by: a.id })
  audit(a.id, 'notify', `${title} → ${audience === 'all' ? 'all players' : `${audience.length} player(s)`}`)
  return { id }
})

// Newsletters
route('GET', '/admin/newsletters', ({ req }) => {
  admin(req)
  return db.prepare('SELECT id, subject, body, sent_at AS sentAt, recipients FROM newsletters ORDER BY sent_at DESC').all()
})

route('POST', '/admin/newsletters', ({ req, body }) => {
  const a = admin(req)
  const subject = str(body.subject, 160) || fail(400, 'Add a subject')
  const text = str(body.body, 50000) || fail(400, 'Write the newsletter')
  const id = newId('l')
  const recipients = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'player'").get().c
  db.prepare('INSERT INTO newsletters (id, subject, body, sent_at, recipients, by_id) VALUES (?, ?, ?, ?, ?, ?)').run(id, subject, text, now(), recipients, a.id)
  notify({ kind: 'newsletter', title: subject, body: text.split('\n').find((l) => l.trim())?.slice(0, 160) ?? '', link: `/inbox?letter=${id}`, audience: 'all', by: a.id })
  audit(a.id, 'newsletter', subject)
  return { id, subject, body: text, sentAt: now(), recipients }
})

// Support (admin)
route('GET', '/admin/tickets', ({ req, url }) => {
  admin(req)
  const status = url.searchParams.get('status')
  const rows = ['open', 'answered', 'closed'].includes(status)
    ? db.prepare('SELECT * FROM tickets WHERE status = ? ORDER BY unread_admin DESC, updated_at DESC').all(status)
    : db.prepare("SELECT * FROM tickets ORDER BY (status = 'closed'), unread_admin DESC, updated_at DESC").all()
  return rows.map((t) => ticketView(t))
})

route('GET', '/admin/tickets/:id', ({ req, params }) => {
  admin(req)
  const t = qt.byId.get(params.id) ?? fail(404, 'Ticket not found')
  if (t.unread_admin) qt.update.run(t.status, t.updated_at, 0, t.unread_player, t.id)
  return ticketView(qt.byId.get(t.id), true)
})

route('POST', '/admin/tickets/:id/messages', ({ req, params, body }) => {
  const a = admin(req)
  const t = qt.byId.get(params.id) ?? fail(404, 'Ticket not found')
  const text = str(body.body, 4000) || fail(400, 'Write a reply')
  tx(() => {
    qt.message.run(newId('m'), t.id, a.id, 'admin', text, now())
    qt.update.run(body.close ? 'closed' : 'answered', now(), 0, 1, t.id)
  })
  notify({ title: `Support replied: ${t.subject}`, body: text.slice(0, 160), link: `/support?ticket=${t.id}`, audience: [t.user_id], by: a.id })
  audit(a.id, 'ticket-reply', t.subject)
  return ticketView(qt.byId.get(t.id), true)
})

route('POST', '/admin/tickets/:id/status', ({ req, params, body }) => {
  const a = admin(req)
  const t = qt.byId.get(params.id) ?? fail(404, 'Ticket not found')
  if (!['open', 'answered', 'closed'].includes(body.status)) fail(400, 'Unknown status')
  qt.update.run(body.status, now(), 0, t.unread_player, t.id)
  audit(a.id, `ticket-${body.status}`, t.subject)
  return ticketView(qt.byId.get(t.id), true)
})

// Landing page + settings
route('GET', '/admin/landing', ({ req }) => (admin(req), getKv('landing', DEFAULT_LANDING)))
route('PUT', '/admin/landing', ({ req, body }) => {
  const a = admin(req)
  const cur = getKv('landing', DEFAULT_LANDING)
  const next = {
    heroTitle: str(body.heroTitle, 120) || cur.heroTitle,
    heroSubtitle: str(body.heroSubtitle, 500),
    ctaPrimary: str(body.ctaPrimary, 40) || 'Open an account',
    ctaSecondary: str(body.ctaSecondary, 40),
    features: (Array.isArray(body.features) ? body.features : []).slice(0, 8).map((f) => ({ icon: str(f.icon, 20) || 'wallet', title: str(f.title, 80), body: str(f.body, 400) })).filter((f) => f.title),
    faq: (Array.isArray(body.faq) ? body.faq : []).slice(0, 12).map((f) => ({ q: str(f.q, 200), a: str(f.a, 1000) })).filter((f) => f.q),
  }
  setKv('landing', next)
  audit(a.id, 'landing-update', next.heroTitle)
  return next
})

route('GET', '/admin/settings', ({ req }) => (admin(req), settings()))
route('PUT', '/admin/settings', ({ req, body }) => {
  const a = admin(req)
  const cur = settings()
  const num = (v, min, max, fallback) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v) * 100) / 100)) : fallback)
  const demoUrl = str(body.demoUrl, 200)
  const next = {
    uitkering: num(body.uitkering, 0, 100000, cur.uitkering),
    startingBalance: num(body.startingBalance, 0, 1_000_000, cur.startingBalance),
    casinoEnabled: !!body.casinoEnabled,
    signupsOpen: !!body.signupsOpen,
    demoUrl: /^https?:\/\//.test(demoUrl) ? demoUrl : '',
    announcement: { active: !!body.announcement?.active, text: str(body.announcement?.text, 240) },
  }
  setKv('settings', next)
  audit(a.id, 'settings-update', `uitkering ${next.uitkering}, start ${next.startingBalance}`)
  return next
})

route('PUT', '/admin/password', ({ req, body }) => {
  const a = admin(req)
  if (!verify(a, String(body.current ?? ''))) fail(401, 'Current password is incorrect')
  if (String(body.next ?? '').length < 10) fail(400, 'Use at least 10 characters')
  const { salt, hash } = hashSecret(String(body.next))
  q.setSecret.run(salt, hash, a.id)
  audit(a.id, 'password-change', a.email_hint)
  return { ok: true }
})

/* ------------------------------------------------------------------ handler */

export async function handleApi(req, res) {
  let url
  try {
    url = new URL(req.url, 'http://local')
  } catch {
    return send(res, 400, { error: 'Bad request' })
  }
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
      if (e instanceof URIError) return send(res, 400, { error: 'Bad request' })
      console.error('[trick] api error', e)
      return send(res, 500, { error: 'Something went wrong' })
    }
  }
  send(res, 404, { error: 'Not found' })
}
