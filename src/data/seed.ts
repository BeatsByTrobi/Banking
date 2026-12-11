// Deterministic generator for the demo data set. All merchants, people,
// companies and assets below are fictional.

import { localDate } from '../lib/format'
import type {
  Account,
  AppNotification,
  BankState,
  Card,
  IconKey,
  Category,
  Contact,
  ScheduledPayment,
  Transaction,
  Vault,
} from './types'

export const STATE_VERSION = 5

/** Small seeded PRNG so every fresh demo looks the same. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100

interface Merchant {
  title: string
  icon: IconKey
  category: Category
  min: number
  max: number
  weight: number
  subtitle?: string
}

const MERCHANTS: Merchant[] = [
  { title: 'Green Basket Market', icon: 'basket', category: 'groceries', min: 8, max: 74, weight: 9 },
  { title: 'Corner Fresh', icon: 'cart', category: 'groceries', min: 4, max: 28, weight: 6 },
  { title: 'Bean & Brew', icon: 'coffee', category: 'restaurants', min: 3, max: 9, weight: 9 },
  { title: 'Saffron Table', icon: 'utensils', category: 'restaurants', min: 18, max: 64, weight: 3 },
  { title: 'Slice Republic', icon: 'pizza', category: 'restaurants', min: 11, max: 32, weight: 3 },
  { title: 'Metro Transit', icon: 'train', category: 'transport', min: 2, max: 4, weight: 8 },
  { title: 'Zippy Rides', icon: 'taxi', category: 'transport', min: 7, max: 26, weight: 3 },
  { title: 'Urban Threads', icon: 'shirt', category: 'shopping', min: 19, max: 140, weight: 2 },
  { title: 'Gadget Grove', icon: 'headphones', category: 'shopping', min: 15, max: 220, weight: 1 },
  { title: 'Paper & Pine', icon: 'book', category: 'shopping', min: 9, max: 42, weight: 2 },
  { title: 'Pixel Cinema', icon: 'film', category: 'entertainment', min: 9, max: 24, weight: 2 },
  { title: 'Arcade Nine', icon: 'gamepad', category: 'entertainment', min: 5, max: 60, weight: 1 },
]

const CONTACTS: Contact[] = [
  { id: 'c-maya', name: 'Maya Chen', handle: '@mayachen', favourite: true },
  { id: 'c-leo', name: 'Leo Hartmann', handle: '@leoh', favourite: true },
  { id: 'c-sofia', name: 'Sofia Rossi', handle: '@sofiar', favourite: true },
  { id: 'c-noah', name: 'Noah Okafor', handle: '@noah.o', favourite: true },
  { id: 'c-ines', name: 'Inês Duarte', handle: '@inesd', favourite: false },
  { id: 'c-kai', name: 'Kai Lindqvist', handle: '@kail', favourite: false },
  { id: 'c-amara', name: 'Amara Singh', handle: '@amara', favourite: false },
  { id: 'c-tom', name: 'Tom Becker', handle: '@tbecker', favourite: false },
]

export function createSeedState(now = new Date()): BankState {
  const rand = mulberry32(20261104)
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)]
  const weighted = (arr: Merchant[]) => {
    const total = arr.reduce((s, m) => s + m.weight, 0)
    let r = rand() * total
    for (const m of arr) {
      r -= m.weight
      if (r <= 0) return m
    }
    return arr[0]
  }

  const accounts: Account[] = [
    { id: 'acc-eur', name: 'Euro', currency: 'EUR', balance: 8452.37, iban: 'LU00 0000 TRCK 0000 4821', bic: 'TRCKXXLLXXX' },
    { id: 'acc-usd', name: 'US Dollar', currency: 'USD', balance: 1240.5, iban: 'LU00 0000 TRCK 0000 7730', bic: 'TRCKXXLLXXX' },
    { id: 'acc-gbp', name: 'British Pound', currency: 'GBP', balance: 615.2, iban: 'LU00 0000 TRCK 0000 1964', bic: 'TRCKXXLLXXX' },
  ]

  const cards: Card[] = [
    {
      id: 'card-1', label: 'Original', kind: 'physical', number: '4000 0012 3456 4821', expiry: '09/29', cvv: '382',
      frozen: false, design: 'graphite', accountId: 'acc-eur', monthlyLimit: 2500,
      settings: { online: true, contactless: true, atm: true, abroad: true },
    },
    {
      id: 'card-2', label: 'Online shopping', kind: 'virtual', number: '4000 0098 7654 3310', expiry: '03/28', cvv: '904',
      frozen: false, design: 'ink', accountId: 'acc-eur', monthlyLimit: 600,
      settings: { online: true, contactless: false, atm: false, abroad: true },
    },
    {
      id: 'card-3', label: 'Travel', kind: 'virtual', number: '4000 0055 1200 7712', expiry: '12/27', cvv: '117',
      frozen: true, design: 'sage', accountId: 'acc-usd', monthlyLimit: 1500,
      settings: { online: true, contactless: true, atm: true, abroad: true },
    },
  ]

  const tx: Transaction[] = []
  let n = 0
  const add = (t: Omit<Transaction, 'id' | 'status'> & { status?: Transaction['status'] }) => {
    tx.push({ status: 'completed', ...t, id: `t-${++n}` })
  }

  const DAYS = 185
  for (let d = 0; d < DAYS; d++) {
    const day = new Date(now)
    day.setDate(day.getDate() - d)
    const at = (h: number, m: number) => {
      const x = new Date(day)
      x.setHours(h, m, 0, 0)
      return x
    }
    // Skip times that are still in the future today.
    const push = (date: Date, t: Omit<Transaction, 'id' | 'status' | 'date'> & { status?: Transaction['status'] }) => {
      if (date.getTime() > now.getTime()) return
      add({ ...t, date: date.toISOString() })
    }

    // Day-to-day card spending.
    const count = Math.floor(rand() * 3.2)
    for (let i = 0; i < count; i++) {
      const m = weighted(MERCHANTS)
      const amount = round2(m.min + rand() * (m.max - m.min))
      const card = rand() < 0.8 ? 'card-1' : 'card-2'
      push(at(8 + Math.floor(rand() * 13), Math.floor(rand() * 60)), {
        accountId: 'acc-eur', title: m.title, amount: -amount, currency: 'EUR',
        category: m.category, icon: m.icon, cardId: card,
        status: d === 0 && i === 0 ? 'pending' : 'completed',
      })
    }

    const dom = day.getDate()
    if (dom === 25) {
      push(at(6, 2), { accountId: 'acc-eur', title: 'Brightline Design Co.', subtitle: 'Salary', amount: 3240, currency: 'EUR', category: 'income', icon: 'briefcase' })
    }
    if (dom === 1) {
      push(at(7, 30), { accountId: 'acc-eur', title: 'Oak Lane Properties', subtitle: 'Rent', amount: -1150, currency: 'EUR', category: 'housing', icon: 'home' })
    }
    if (dom === 3) {
      push(at(9, 12), { accountId: 'acc-eur', title: 'City Power Co.', subtitle: 'Electricity', amount: -round2(54 + rand() * 30), currency: 'EUR', category: 'bills', icon: 'zap' })
    }
    if (dom === 5) {
      push(at(10, 0), { accountId: 'acc-eur', title: 'FiberNet', subtitle: 'Home internet', amount: -34.9, currency: 'EUR', category: 'bills', icon: 'wifi', cardId: 'card-1' })
    }
    if (dom === 8) {
      push(at(0, 15), { accountId: 'acc-eur', title: 'StreamBox', subtitle: 'Subscription', amount: -12.99, currency: 'EUR', category: 'entertainment', icon: 'tv', cardId: 'card-2' })
    }
    if (dom === 12) {
      push(at(0, 20), { accountId: 'acc-eur', title: 'Melody+', subtitle: 'Subscription', amount: -9.99, currency: 'EUR', category: 'entertainment', icon: 'music', cardId: 'card-2' })
    }
    if (dom === 15) {
      push(at(7, 45), { accountId: 'acc-eur', title: 'IronWorks Gym', subtitle: 'Membership', amount: -39, currency: 'EUR', category: 'bills', icon: 'dumbbell', cardId: 'card-1' })
    }

    // Occasional peer-to-peer payments.
    if (rand() < 0.07) {
      const c = pick(CONTACTS)
      const incoming = rand() < 0.45
      push(at(12 + Math.floor(rand() * 9), Math.floor(rand() * 60)), {
        accountId: 'acc-eur', title: c.name, subtitle: incoming ? 'Received' : 'Sent',
        amount: (incoming ? 1 : -1) * round2(10 + rand() * 70), currency: 'EUR',
        category: 'transfers', icon: 'user', note: pick(['Dinner', 'Concert tickets', 'Thanks', 'Groceries split', 'Birthday gift', 'Taxi']),
      })
    }
  }

  // A trip abroad on the USD and GBP accounts.
  const trip = (daysAgo: number, h: number, t: Omit<Transaction, 'id' | 'status' | 'date'>) => {
    const x = new Date(now)
    x.setDate(x.getDate() - daysAgo)
    x.setHours(h, 10, 0, 0)
    add({ ...t, date: x.toISOString() })
  }
  trip(46, 9, { accountId: 'acc-usd', title: 'Exchanged from EUR', amount: 1500, currency: 'USD', category: 'exchange', icon: 'exchange' })
  trip(44, 14, { accountId: 'acc-usd', title: 'Nimbus Air', subtitle: 'Flight', amount: -412.4, currency: 'USD', category: 'travel', icon: 'plane', cardId: 'card-3' })
  trip(41, 20, { accountId: 'acc-usd', title: 'Harbor View Hotel', amount: -298.1, currency: 'USD', category: 'travel', icon: 'bed', cardId: 'card-3' })
  trip(40, 13, { accountId: 'acc-usd', title: 'Taco Loco', amount: -24.5, currency: 'USD', category: 'restaurants', icon: 'utensils', cardId: 'card-3' })
  trip(39, 11, { accountId: 'acc-usd', title: 'Bay Bikes', amount: -36, currency: 'USD', category: 'transport', icon: 'bike', cardId: 'card-3' })
  trip(20, 9, { accountId: 'acc-gbp', title: 'Exchanged from EUR', amount: 700, currency: 'GBP', category: 'exchange', icon: 'exchange' })
  trip(18, 16, { accountId: 'acc-gbp', title: 'Thames Tea Room', amount: -18.4, currency: 'GBP', category: 'restaurants', icon: 'cup', cardId: 'card-1' })
  trip(17, 10, { accountId: 'acc-gbp', title: 'Underground', amount: -8.8, currency: 'GBP', category: 'transport', icon: 'train', cardId: 'card-1' })
  trip(17, 15, { accountId: 'acc-gbp', title: 'Camden Records', amount: -57.6, currency: 'GBP', category: 'shopping', icon: 'disc', cardId: 'card-1' })
  trip(3, 9, { accountId: 'acc-eur', title: 'Top-up', subtitle: 'From demo card •• 0001', amount: 200, currency: 'EUR', category: 'topup', icon: 'plus' })
  trip(2, 18, { accountId: 'acc-eur', title: 'Arcade Nine', amount: -29.99, currency: 'EUR', category: 'entertainment', icon: 'gamepad', status: 'declined', cardId: 'card-2' } as Omit<Transaction, 'id' | 'date'>)

  tx.sort((a, b) => b.date.localeCompare(a.date))

  const vaults: Vault[] = [
    { id: 'v-1', name: 'Lisbon getaway', icon: 'palm', saved: 1850, goal: 3000 },
    { id: 'v-2', name: 'Rainy-day fund', icon: 'umbrella', saved: 4200, goal: 6000 },
    { id: 'v-3', name: 'New laptop', icon: 'laptop', saved: 640, goal: 1800 },
  ]

  const scheduled: ScheduledPayment[] = [
    { id: 's-1', title: 'Oak Lane Properties · Rent', amount: 1150, day: 1, icon: 'home', active: true },
    { id: 's-2', title: 'Rainy-day fund · Auto-save', amount: 150, day: 26, icon: 'umbrella', active: true },
    { id: 's-3', title: 'Maya Chen · Flat utilities', amount: 45, day: 10, icon: 'user', active: false },
  ]

  const ago = (mins: number) => new Date(now.getTime() - mins * 60_000).toISOString()
  const notifications: AppNotification[] = [
    { id: 'n-1', title: 'Card frozen', body: 'Your Travel card is frozen. Unfreeze it any time from Cards.', date: ago(55), read: false },
    { id: 'n-2', title: 'Payment declined', body: 'Arcade Nine · €29.99 was declined (demo).', date: ago(60 * 26), read: false },
    { id: 'n-3', title: 'Salary received', body: 'Brightline Design Co. sent you €3,240.00', date: ago(60 * 24 * 9), read: true },
  ]

  return {
    version: STATE_VERSION,
    accounts,
    transactions: tx,
    contacts: CONTACTS,
    cards,
    vaults,
    scheduled,
    requests: [
      { id: 'r-1', contactId: 'c-leo', amount: 18.5, note: 'Pizza night', date: ago(60 * 5), direction: 'incoming' },
    ],
    notifications,
    lastUitkering: localDate(now),
  }
}

export const STARTING_BALANCE = 1000

function cardNumber() {
  const d = () => Math.floor(Math.random() * 10)
  return `4000 ${Array.from({ length: 3 }, () => Array.from({ length: 4 }, d).join('')).join(' ')}`
}

/** A brand-new player: one euro account with the starting balance, one card, nothing else. */
export function createFreshState(now = new Date(), startingBalance = STARTING_BALANCE): BankState {
  const exp = new Date(now)
  exp.setFullYear(exp.getFullYear() + 4)
  const created = now.toISOString()
  return {
    version: STATE_VERSION,
    accounts: [{ id: 'acc-eur', name: 'Euro', currency: 'EUR', balance: startingBalance, iban: `LU00 0000 TRCK ${String(Math.floor(Math.random() * 1e4)).padStart(4, '0')} ${String(Math.floor(Math.random() * 1e4)).padStart(4, '0')}`, bic: 'TRCKXXLLXXX' }],
    transactions: [
      { id: 't-start', accountId: 'acc-eur', title: 'Starting balance', subtitle: 'Welcome to Trick', amount: startingBalance, currency: 'EUR', date: created, category: 'income', icon: 'wallet', status: 'completed' },
    ],
    contacts: [],
    cards: [
      {
        id: 'card-1', label: 'Debit', kind: 'physical', number: cardNumber(), expiry: `${String(exp.getMonth() + 1).padStart(2, '0')}/${String(exp.getFullYear()).slice(2)}`,
        cvv: String(Math.floor(100 + Math.random() * 900)), frozen: false, design: 'graphite', accountId: 'acc-eur', monthlyLimit: 1000,
        settings: { online: true, contactless: true, atm: true, abroad: true },
      },
    ],
    vaults: [],
    scheduled: [],
    requests: [],
    notifications: [{ id: 'n-welcome', title: 'Welcome to Trick', body: `Your Trick account is open with €${startingBalance.toLocaleString('en-IE')}. A daily Uitkering lands in your account every day.`, date: created, read: false }],
    lastUitkering: localDate(now),
  }
}

/** Bring a saved state from the Groat era up to date: account numbers and bank texts. */
export function migrateState(s: BankState): BankState {
  const rename = (v?: string) => v?.replace(/\bGroat\b/g, 'Trick').replace(/Larp Bank/g, 'Trick')
  return {
    ...s,
    accounts: s.accounts.map((a) => ({ ...a, iban: a.iban.replace(' LARP ', ' TRCK '), bic: a.bic === 'GROATLRPXXX' ? 'TRCKXXLLXXX' : a.bic })),
    transactions: s.transactions.map((t) => (/Groat|Larp Bank/.test(`${t.title} ${t.subtitle ?? ''}`) ? { ...t, title: rename(t.title)!, subtitle: rename(t.subtitle) } : t)),
    notifications: s.notifications.map((n) => (/Groat|Larp Bank/.test(`${n.title} ${n.body}`) ? { ...n, title: rename(n.title)!, body: rename(n.body)! } : n)),
  }
}
