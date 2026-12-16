// Trick database: SQLite (built into Node ≥ 22.13), one file, WAL mode.
//
// Security model
// - Email addresses are never stored. We keep an HMAC-SHA256 "blind index"
//   (keyed with the server secret) to find an account at login, plus a masked
//   hint (s•••@example.com) so admins can tell players apart.
// - Passwords and passcodes are hashed with scrypt over secret + password, with
//   a per-user salt. Without the server secret a stolen database can't be used
//   to brute-force 4-digit passcodes offline.
// - Session tokens are stored as SHA-256 hashes.
// - Everything else (names, balances, news, tickets) is stored as-is.
//
// Files: $TRICK_DB (default data/trick.db) and $TRICK_SECRET or data/secret.key.
// The older GROAT_* / LARP_* variable names still work, and an existing
// data/groat.db keeps being used, so nothing is lost when you upgrade.

import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const env = (name, fallback) => process.env[`TRICK_${name}`] ?? process.env[`GROAT_${name}`] ?? process.env[`LARP_${name}`] ?? fallback
const LEGACY_DB = resolve('data/groat.db')
const DB_PATH = resolve(env('DB', !existsSync(resolve('data/trick.db')) && existsSync(LEGACY_DB) ? LEGACY_DB : 'data/trick.db'))
const KEY_PATH = resolve(dirname(DB_PATH), 'secret.key')
mkdirSync(dirname(DB_PATH), { recursive: true })

/* ------------------------------------------------------------------ secret */

function loadSecret() {
  if (env('SECRET')) return Buffer.from(env('SECRET'), 'utf8')
  if (!existsSync(KEY_PATH)) {
    writeFileSync(KEY_PATH, randomBytes(32).toString('hex'), { mode: 0o600 })
    console.log(`[trick] generated a new server secret at ${KEY_PATH} (back it up: without it nobody can log in)`)
  }
  return Buffer.from(readFileSync(KEY_PATH, 'utf8').trim(), 'utf8')
}
const SECRET = loadSecret()

export const normEmail = (e) => String(e ?? '').trim().toLowerCase()
export const emailHash = (email) => createHmac('sha256', SECRET).update(`email:${normEmail(email)}`).digest('hex')
export function emailHint(email) {
  const [local, domain] = normEmail(email).split('@')
  return `${local.slice(0, 1)}•••@${domain ?? ''}`
}
export const tokenHash = (token) => createHash('sha256').update(String(token)).digest('hex')

export function hashSecret(secret, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(Buffer.concat([SECRET, Buffer.from(`:${secret}`)]), salt, 32).toString('hex') }
}

export function checkSecret(secret, salt, hash, peppered = 1) {
  const input = peppered ? Buffer.concat([SECRET, Buffer.from(`:${secret}`)]) : String(secret)
  const a = scryptSync(input, salt, 32)
  const b = Buffer.from(hash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

export const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`
export const now = () => new Date().toISOString()

/* ------------------------------------------------------------------ schema */

export const db = new DatabaseSync(DB_PATH)
try {
  chmodSync(DB_PATH, 0o600)
} catch {
  /* not supported on every filesystem */
}
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 3000;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email_hash TEXT NOT NULL UNIQUE,
    email_hint TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('player', 'admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    secret_salt TEXT NOT NULL,
    secret_hash TEXT NOT NULL,
    peppered INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_seen_at TEXT
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS banks (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    state TEXT NOT NULL,
    saved_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS news (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    pinned INTEGER NOT NULL DEFAULT 0,
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    author_id TEXT
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    link TEXT,
    audience TEXT NOT NULL,
    created_at TEXT NOT NULL,
    by_id TEXT
  );
  CREATE TABLE IF NOT EXISTS notification_targets (
    notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (notification_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS notification_reads (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, notification_id)
  );
  CREATE TABLE IF NOT EXISTS newsletters (
    id TEXT PRIMARY KEY,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    sent_at TEXT NOT NULL,
    recipients INTEGER NOT NULL,
    by_id TEXT
  );
  CREATE TABLE IF NOT EXISTS grants (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount REAL NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    admin_id TEXT,
    action TEXT NOT NULL,
    detail TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('open', 'answered', 'closed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    unread_admin INTEGER NOT NULL DEFAULT 0,
    unread_player INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS ticket_messages (
    id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    author_id TEXT,
    author_role TEXT NOT NULL CHECK (author_role IN ('player', 'admin')),
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_grants_user ON grants(user_id);
  CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at);
  CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id);
  CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket ON ticket_messages(ticket_id, created_at);
`)

// Columns added after the first release. Grants used to be deleted once the
// player's app booked them; now they're kept (acked_at) so admins can see what
// was delivered, and can carry a full transaction (meta, JSON).
for (const [table, column, type] of [
  ['grants', 'meta', 'TEXT'],
  ['grants', 'acked_at', 'TEXT'],
  ['grants', 'by_id', 'TEXT'],
  ['banks', 'rev', 'INTEGER NOT NULL DEFAULT 0'],
]) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
}
db.exec('CREATE INDEX IF NOT EXISTS idx_grants_created ON grants(created_at)')
// A player's previous bank, kept whenever a save replaces it with another state version.
db.exec(`CREATE TABLE IF NOT EXISTS bank_backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  replaced_at TEXT NOT NULL
)`)

/** Run several statements atomically. */
export function tx(fn) {
  db.exec('BEGIN')
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

/* ---------------------------------------------------------- settings & cms */

export const DEFAULT_SETTINGS = {
  uitkering: 100,
  startingBalance: 1000,
  casinoEnabled: true,
  signupsOpen: true,
  demoUrl: '',
  announcement: { active: false, text: '' },
}

export const DEFAULT_LANDING = {
  heroTitle: 'Banking, the way it should feel',
  heroSubtitle:
    'Trick is a complete banking app: accounts, cards, payments, savings vaults and a full transaction history, with a daily Uitkering on top.',
  ctaPrimary: 'Open an account',
  ctaSecondary: 'Try the demo',
  features: [
    { icon: 'wallet', title: 'Your own account', body: 'Sign up and start with the same balance as everyone else. Cards, payments, savings vaults and a full transaction history.' },
    { icon: 'spade', title: 'A casino that keeps score', body: 'Blackjack, slots and roulette with fair odds. Every win and loss is booked on the account.' },
    { icon: 'briefcase', title: 'Book your own transactions', body: 'Add purchases, salaries and subscriptions from well-known brands to your own statement, incoming or outgoing.' },
  ],
  faq: [
    { q: 'Is any real money involved?', a: 'No. Trick money cannot be bought, deposited or cashed out.' },
    { q: 'How is my account stored?', a: 'In the bank’s database. Your passcode and email address are stored only as one-way hashes, so not even the admins can read them.' },
    { q: 'Who runs the bank?', a: 'The Trick admins. They post news, answer support tickets, send newsletters and can adjust balances.' },
  ],
}

const kvGet = db.prepare('SELECT value FROM kv WHERE key = ?')
const kvSet = db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')

export function getKv(key, fallback) {
  const row = kvGet.get(key)
  return row ? { ...fallback, ...JSON.parse(row.value) } : fallback
}
export const setKv = (key, value) => kvSet.run(key, JSON.stringify(value))

/** One-time: landing texts saved before the rename to Trick fall back to the new defaults. */
{
  const row = kvGet.get('landing')
  const old = /groat|larp|role-?play|in character/i
  if (row && old.test(row.value)) {
    const saved = JSON.parse(row.value)
    for (const [k, v] of Object.entries(saved)) if (old.test(JSON.stringify(v))) saved[k] = DEFAULT_LANDING[k]
    setKv('landing', saved)
    console.log('[trick] updated landing page texts from before the rename')
  }
}

const auditStmt = db.prepare('INSERT INTO audit (at, admin_id, action, detail) VALUES (?, ?, ?, ?)')
export const audit = (adminId, action, detail) => auditStmt.run(now(), adminId, action, String(detail).slice(0, 500))

/* ------------------------------------------------------- first-run admin */

export function ensureAdmin() {
  if (db.prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get()) return
  const email = normEmail(env('ADMIN_EMAIL', 'admin@trick.wtf'))
  const password = env('ADMIN_PASSWORD') ?? randomBytes(9).toString('base64url')
  const { salt, hash } = hashSecret(password)
  db.prepare('INSERT INTO users (id, first_name, last_name, email_hash, email_hint, role, status, secret_salt, secret_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    newId('u'), 'Bank', 'Admin', emailHash(email), emailHint(email), 'admin', 'active', salt, hash, now(),
  )
  const rows = [
    'Trick admin account created',
    `Email:    ${email}`,
    `Password: ${env('ADMIN_PASSWORD') ? '(from TRICK_ADMIN_PASSWORD)' : password}`,
    'Sign in at /#/admin/login and change it under Settings.',
  ]
  const width = Math.max(...rows.map((r) => r.length)) + 2
  console.log(`\n┌${'─'.repeat(width)}┐`)
  for (const r of rows) console.log(`│ ${r.padEnd(width - 1)}│`)
  console.log(`└${'─'.repeat(width)}┘\n`)
}

/* -------------------------------------------- one-time import of old JSON */

/** Import the previous data/db.json (v1) if it exists and the database is empty. */
export function importLegacyJson() {
  const legacy = resolve(dirname(DB_PATH), 'db.json')
  if (!existsSync(legacy) || db.prepare('SELECT 1 FROM users LIMIT 1').get()) return
  const old = JSON.parse(readFileSync(legacy, 'utf8'))
  tx(() => {
    const insUser = db.prepare('INSERT INTO users (id, first_name, last_name, email_hash, email_hint, role, status, secret_salt, secret_hash, peppered, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)')
    for (const u of old.users ?? []) insUser.run(u.id, u.firstName, u.lastName, emailHash(u.email), emailHint(u.email), u.role, u.status ?? 'active', u.salt, u.hash, u.createdAt, u.lastSeenAt ?? null)
    for (const [userId, state] of Object.entries(old.banks ?? {})) db.prepare('INSERT INTO banks (user_id, state, saved_at) VALUES (?, ?, ?)').run(userId, JSON.stringify(state), state.savedAt ?? now())
    for (const n of old.news ?? []) db.prepare('INSERT INTO news (id, title, summary, body, pinned, published_at, created_at, updated_at, author_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(n.id, n.title, n.summary ?? '', n.body ?? '', n.pinned ? 1 : 0, n.publishedAt ?? null, n.createdAt, n.updatedAt, n.authorId ?? null)
    for (const n of old.newsletters ?? []) db.prepare('INSERT INTO newsletters (id, subject, body, sent_at, recipients, by_id) VALUES (?, ?, ?, ?, ?, ?)').run(n.id, n.subject, n.body, n.sentAt, n.recipients ?? 0, n.by ?? null)
    if (old.settings) setKv('settings', old.settings)
    if (old.landing) setKv('landing', old.landing)
  })
  renameSync(legacy, `${legacy}.imported`)
  console.log(`[trick] imported ${old.users?.length ?? 0} accounts from ${legacy} (emails are now hashed; old file renamed to db.json.imported)`)
}
