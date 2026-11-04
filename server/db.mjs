// Tiny JSON-file database for Larp Bank. One process, one file, atomic writes.
// Location: $LARP_DB or ./data/db.json (git-ignored).

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const DB_PATH = resolve(process.env.LARP_DB ?? 'data/db.json')

export const DEFAULT_SETTINGS = {
  uitkering: 100,
  startingBalance: 1000,
  casinoEnabled: true,
  marketsEnabled: true,
  signupsOpen: true,
  announcement: { active: false, text: '' },
}

export const DEFAULT_LANDING = {
  heroTitle: 'The bank for your larp',
  heroSubtitle:
    'Lumo is a Larp Bank: a working banking app for live-action roleplay. Give every character an account, pay a daily Uitkering, run a casino and trade real stocks, all with in-game money.',
  ctaPrimary: 'Open an account',
  ctaSecondary: 'Try the demo',
  features: [
    { icon: 'wallet', title: 'An account per character', body: 'Every player signs up and starts with the same balance. Cards, payments, savings vaults and a full transaction history.' },
    { icon: 'benefit', title: 'Daily Uitkering', body: 'An allowance lands in every account each day, so nobody stays broke for long and the game keeps moving.' },
    { icon: 'spade', title: 'A casino that keeps score', body: 'Blackjack, slots and roulette with fair odds. Every win and loss is booked on the account.' },
    { icon: 'trend', title: 'Real markets, larp money', body: 'Invest in real companies at live prices. The market is real, the money never is.' },
  ],
  faq: [
    { q: 'Is any real money involved?', a: 'No. Larp Bank money cannot be bought, deposited or cashed out. It only exists inside the game.' },
    { q: 'Who runs the bank?', a: 'Your game organisers. They post news, send notifications and newsletters, and can adjust balances when the story calls for it.' },
    { q: 'Are the stock prices real?', a: 'Yes. Prices come from the live market and refresh every few seconds. What you trade them with is in-game money.' },
  ],
}

function empty() {
  return { users: [], sessions: {}, banks: {}, news: [], notifications: [], reads: {}, newsletters: [], grants: [], settings: DEFAULT_SETTINGS, landing: DEFAULT_LANDING, audit: [] }
}

function load() {
  try {
    if (existsSync(DB_PATH)) {
      const data = JSON.parse(readFileSync(DB_PATH, 'utf8'))
      return { ...empty(), ...data, settings: { ...DEFAULT_SETTINGS, ...data.settings }, landing: { ...DEFAULT_LANDING, ...data.landing } }
    }
  } catch (e) {
    console.error(`[larp-bank] could not read ${DB_PATH}:`, e.message)
  }
  return empty()
}

export const db = load()

let timer
/** Persist soon; many changes in a burst become one write. */
export function save() {
  clearTimeout(timer)
  timer = setTimeout(flush, 150)
}

export function flush() {
  clearTimeout(timer)
  mkdirSync(dirname(DB_PATH), { recursive: true })
  const tmp = `${DB_PATH}.tmp`
  writeFileSync(tmp, JSON.stringify(db))
  renameSync(tmp, DB_PATH)
}

export const id = (prefix) => `${prefix}_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`

export function hashSecret(secret, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(String(secret), salt, 32).toString('hex') }
}

export function checkSecret(secret, salt, hash) {
  const a = scryptSync(String(secret), salt, 32)
  const b = Buffer.from(hash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

export function audit(adminId, action, detail) {
  db.audit.unshift({ at: new Date().toISOString(), adminId, action, detail })
  db.audit.length = Math.min(db.audit.length, 500)
  save()
}

/** Make sure an admin exists. Credentials come from env, or a one-time password is printed. */
export function ensureAdmin() {
  if (db.users.some((u) => u.role === 'admin')) return
  const email = (process.env.LARP_ADMIN_EMAIL ?? 'admin@larp.bank').toLowerCase()
  const password = process.env.LARP_ADMIN_PASSWORD ?? randomBytes(9).toString('base64url')
  db.users.push({ id: id('u'), firstName: 'Bank', lastName: 'Admin', email, role: 'admin', status: 'active', createdAt: new Date().toISOString(), ...hashSecret(password) })
  flush()
  const rows = [
    'Larp Bank admin account created',
    `Email:    ${email}`,
    `Password: ${process.env.LARP_ADMIN_PASSWORD ? '(from LARP_ADMIN_PASSWORD)' : password}`,
    'Sign in at /#/admin/login and change it under Settings.',
  ]
  const width = Math.max(...rows.map((r) => r.length)) + 2
  console.log(`\n┌${'─'.repeat(width)}┐`)
  for (const r of rows) console.log(`│ ${r.padEnd(width - 1)}│`)
  console.log(`└${'─'.repeat(width)}┘\n`)
}
