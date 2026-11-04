// Deterministic generator for the demo data set. All merchants, people,
// companies and assets below are fictional.

import type {
  Account,
  AppNotification,
  BankState,
  Card,
  Category,
  Contact,
  Holding,
  ScheduledPayment,
  Transaction,
  Vault,
} from './types'

export const STATE_VERSION = 3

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
  emoji: string
  category: Category
  min: number
  max: number
  weight: number
  subtitle?: string
}

const MERCHANTS: Merchant[] = [
  { title: 'Green Basket Market', emoji: '🥬', category: 'groceries', min: 8, max: 74, weight: 9 },
  { title: 'Corner Fresh', emoji: '🛒', category: 'groceries', min: 4, max: 28, weight: 6 },
  { title: 'Bean & Brew', emoji: '☕', category: 'restaurants', min: 3, max: 9, weight: 9 },
  { title: 'Saffron Table', emoji: '🍛', category: 'restaurants', min: 18, max: 64, weight: 3 },
  { title: 'Slice Republic', emoji: '🍕', category: 'restaurants', min: 11, max: 32, weight: 3 },
  { title: 'Metro Transit', emoji: '🚇', category: 'transport', min: 2, max: 4, weight: 8 },
  { title: 'Zippy Rides', emoji: '🚕', category: 'transport', min: 7, max: 26, weight: 3 },
  { title: 'Urban Threads', emoji: '👕', category: 'shopping', min: 19, max: 140, weight: 2 },
  { title: 'Gadget Grove', emoji: '🎧', category: 'shopping', min: 15, max: 220, weight: 1 },
  { title: 'Paper & Pine', emoji: '📚', category: 'shopping', min: 9, max: 42, weight: 2 },
  { title: 'Pixel Cinema', emoji: '🎬', category: 'entertainment', min: 9, max: 24, weight: 2 },
  { title: 'Arcade Nine', emoji: '🎮', category: 'entertainment', min: 5, max: 60, weight: 1 },
]

const CONTACTS: Contact[] = [
  { id: 'c-maya', name: 'Maya Chen', handle: '@mayachen', color: '#e87ba4', favourite: true },
  { id: 'c-leo', name: 'Leo Hartmann', handle: '@leoh', color: '#2a78d6', favourite: true },
  { id: 'c-sofia', name: 'Sofia Rossi', handle: '@sofiar', color: '#1baf7a', favourite: true },
  { id: 'c-noah', name: 'Noah Okafor', handle: '@noah.o', color: '#eb6834', favourite: true },
  { id: 'c-ines', name: 'Inês Duarte', handle: '@inesd', color: '#6250d6', favourite: false },
  { id: 'c-kai', name: 'Kai Lindqvist', handle: '@kail', color: '#eda100', favourite: false },
  { id: 'c-amara', name: 'Amara Singh', handle: '@amara', color: '#e34948', favourite: false },
  { id: 'c-tom', name: 'Tom Becker', handle: '@tbecker', color: '#008300', favourite: false },
]

function priceHistory(rand: () => number, start: number, drift: number, vol: number, points = 365) {
  const out: number[] = []
  let p = start
  for (let i = 0; i < points; i++) {
    p = Math.max(p * (1 + drift + (rand() - 0.5) * vol), start * 0.2)
    out.push(round2(p))
  }
  return out
}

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
    { id: 'acc-eur', name: 'Euro', currency: 'EUR', balance: 8452.37, flag: '🇪🇺', iban: 'LU00 0000 DEMO 0000 4821', bic: 'LUMODEMOXXX' },
    { id: 'acc-usd', name: 'US Dollar', currency: 'USD', balance: 1240.5, flag: '🇺🇸', iban: 'LU00 0000 DEMO 0000 7730', bic: 'LUMODEMOXXX' },
    { id: 'acc-gbp', name: 'British Pound', currency: 'GBP', balance: 615.2, flag: '🇬🇧', iban: 'LU00 0000 DEMO 0000 1964', bic: 'LUMODEMOXXX' },
  ]

  const cards: Card[] = [
    {
      id: 'card-1', label: 'Original', kind: 'physical', number: '4000 0012 3456 4821', expiry: '09/29', cvv: '382',
      frozen: false, design: 'aurora', accountId: 'acc-eur', monthlyLimit: 2500,
      settings: { online: true, contactless: true, atm: true, abroad: true },
    },
    {
      id: 'card-2', label: 'Online shopping', kind: 'virtual', number: '4000 0098 7654 3310', expiry: '03/28', cvv: '904',
      frozen: false, design: 'midnight', accountId: 'acc-eur', monthlyLimit: 600,
      settings: { online: true, contactless: false, atm: false, abroad: true },
    },
    {
      id: 'card-3', label: 'Travel', kind: 'virtual', number: '4000 0055 1200 7712', expiry: '12/27', cvv: '117',
      frozen: true, design: 'sunset', accountId: 'acc-usd', monthlyLimit: 1500,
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
        category: m.category, emoji: m.emoji, cardId: card,
        status: d === 0 && i === 0 ? 'pending' : 'completed',
      })
    }

    const dom = day.getDate()
    if (dom === 25) {
      push(at(6, 2), { accountId: 'acc-eur', title: 'Brightline Design Co.', subtitle: 'Salary', amount: 3240, currency: 'EUR', category: 'income', emoji: '💼' })
    }
    if (dom === 1) {
      push(at(7, 30), { accountId: 'acc-eur', title: 'Oak Lane Properties', subtitle: 'Rent', amount: -1150, currency: 'EUR', category: 'housing', emoji: '🏠' })
    }
    if (dom === 3) {
      push(at(9, 12), { accountId: 'acc-eur', title: 'City Power Co.', subtitle: 'Electricity', amount: -round2(54 + rand() * 30), currency: 'EUR', category: 'bills', emoji: '⚡' })
    }
    if (dom === 5) {
      push(at(10, 0), { accountId: 'acc-eur', title: 'FiberNet', subtitle: 'Home internet', amount: -34.9, currency: 'EUR', category: 'bills', emoji: '📶', cardId: 'card-1' })
    }
    if (dom === 8) {
      push(at(0, 15), { accountId: 'acc-eur', title: 'StreamBox', subtitle: 'Subscription', amount: -12.99, currency: 'EUR', category: 'entertainment', emoji: '📺', cardId: 'card-2' })
    }
    if (dom === 12) {
      push(at(0, 20), { accountId: 'acc-eur', title: 'Melody+', subtitle: 'Subscription', amount: -9.99, currency: 'EUR', category: 'entertainment', emoji: '🎵', cardId: 'card-2' })
    }
    if (dom === 15) {
      push(at(7, 45), { accountId: 'acc-eur', title: 'IronWorks Gym', subtitle: 'Membership', amount: -39, currency: 'EUR', category: 'bills', emoji: '🏋️', cardId: 'card-1' })
    }

    // Occasional peer-to-peer payments.
    if (rand() < 0.07) {
      const c = pick(CONTACTS)
      const incoming = rand() < 0.45
      push(at(12 + Math.floor(rand() * 9), Math.floor(rand() * 60)), {
        accountId: 'acc-eur', title: c.name, subtitle: incoming ? 'Received' : 'Sent',
        amount: (incoming ? 1 : -1) * round2(10 + rand() * 70), currency: 'EUR',
        category: 'transfers', emoji: '👤', note: pick(['Dinner 🍝', 'Concert tickets', 'Thanks!', 'Groceries split', 'Birthday gift 🎁', 'Taxi']),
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
  trip(46, 9, { accountId: 'acc-usd', title: 'Exchanged from EUR', amount: 1500, currency: 'USD', category: 'exchange', emoji: '💱' })
  trip(44, 14, { accountId: 'acc-usd', title: 'Nimbus Air', subtitle: 'Flight', amount: -412.4, currency: 'USD', category: 'travel', emoji: '✈️', cardId: 'card-3' })
  trip(41, 20, { accountId: 'acc-usd', title: 'Harbor View Hotel', amount: -298.1, currency: 'USD', category: 'travel', emoji: '🏨', cardId: 'card-3' })
  trip(40, 13, { accountId: 'acc-usd', title: 'Taco Loco', amount: -24.5, currency: 'USD', category: 'restaurants', emoji: '🌮', cardId: 'card-3' })
  trip(39, 11, { accountId: 'acc-usd', title: 'Bay Bikes', amount: -36, currency: 'USD', category: 'transport', emoji: '🚲', cardId: 'card-3' })
  trip(20, 9, { accountId: 'acc-gbp', title: 'Exchanged from EUR', amount: 700, currency: 'GBP', category: 'exchange', emoji: '💱' })
  trip(18, 16, { accountId: 'acc-gbp', title: 'Thames Tea Room', amount: -18.4, currency: 'GBP', category: 'restaurants', emoji: '🫖', cardId: 'card-1' })
  trip(17, 10, { accountId: 'acc-gbp', title: 'Underground', amount: -8.8, currency: 'GBP', category: 'transport', emoji: '🚇', cardId: 'card-1' })
  trip(17, 15, { accountId: 'acc-gbp', title: 'Camden Records', amount: -57.6, currency: 'GBP', category: 'shopping', emoji: '💿', cardId: 'card-1' })
  trip(3, 9, { accountId: 'acc-eur', title: 'Top-up', subtitle: 'From demo card •• 0001', amount: 200, currency: 'EUR', category: 'topup', emoji: '➕' })
  trip(2, 18, { accountId: 'acc-eur', title: 'Arcade Nine', amount: -29.99, currency: 'EUR', category: 'entertainment', emoji: '🎮', status: 'declined', cardId: 'card-2' } as Omit<Transaction, 'id' | 'date'>)

  tx.sort((a, b) => b.date.localeCompare(a.date))

  const holdings: Holding[] = [
    { id: 'h-slr', symbol: 'SLR', name: 'Solaris Energy', kind: 'stock', quantity: 14, price: 0, history: priceHistory(rand, 62, 0.0011, 0.04), color: '#eda100' },
    { id: 'h-qnt', symbol: 'QNTM', name: 'Quantum Labs', kind: 'stock', quantity: 6, price: 0, history: priceHistory(rand, 180, 0.0009, 0.05), color: '#6250d6' },
    { id: 'h-blu', symbol: 'BLUW', name: 'Bluewave Foods', kind: 'stock', quantity: 30, price: 0, history: priceHistory(rand, 21, 0.0002, 0.03), color: '#1baf7a' },
    { id: 'h-aer', symbol: 'AERO', name: 'Aeroline Motors', kind: 'stock', quantity: 8, price: 0, history: priceHistory(rand, 94, -0.0004, 0.045), color: '#2a78d6' },
    { id: 'h-nbc', symbol: 'NBC', name: 'NebulaCoin', kind: 'crypto', quantity: 0.042, price: 0, history: priceHistory(rand, 38000, 0.0013, 0.06), color: '#eb6834' },
    { id: 'h-flx', symbol: 'FLUX', name: 'Flux Token', kind: 'crypto', quantity: 1.6, price: 0, history: priceHistory(rand, 1900, 0.0006, 0.07), color: '#e87ba4' },
  ]
  for (const h of holdings) h.price = h.history[h.history.length - 1]

  const vaults: Vault[] = [
    { id: 'v-1', name: 'Lisbon getaway', emoji: '🏖️', saved: 1850, goal: 3000 },
    { id: 'v-2', name: 'Rainy-day fund', emoji: '☂️', saved: 4200, goal: 6000 },
    { id: 'v-3', name: 'New laptop', emoji: '💻', saved: 640, goal: 1800 },
  ]

  const scheduled: ScheduledPayment[] = [
    { id: 's-1', title: 'Oak Lane Properties · Rent', amount: 1150, day: 1, emoji: '🏠', active: true },
    { id: 's-2', title: 'Rainy-day fund · Auto-save', amount: 150, day: 26, emoji: '☂️', active: true },
    { id: 's-3', title: 'Maya Chen · Flat utilities', amount: 45, day: 10, emoji: '👤', active: false },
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
    holdings,
    vaults,
    scheduled,
    requests: [
      { id: 'r-1', contactId: 'c-leo', amount: 18.5, note: 'Pizza night 🍕', date: ago(60 * 5), direction: 'incoming' },
    ],
    notifications,
  }
}
