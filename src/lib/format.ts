import type { Category, Currency } from '../data/types'

/** Fixed demo exchange rates, expressed as units per 1 EUR. */
export const RATES: Record<Currency, number> = { EUR: 1, USD: 1.084, GBP: 0.853 }

export const SYMBOL: Record<Currency, string> = { EUR: '€', USD: '$', GBP: '£' }

export function convert(amount: number, from: Currency, to: Currency) {
  return (amount / RATES[from]) * RATES[to]
}

const formatters = new Map<string, Intl.NumberFormat>()
export function money(amount: number, currency: Currency = 'EUR', opts: { sign?: boolean; compact?: boolean } = {}) {
  const key = `${currency}-${opts.compact ? 'c' : 'f'}`
  let f = formatters.get(key)
  if (!f) {
    f = new Intl.NumberFormat('en-IE', {
      style: 'currency',
      currency,
      ...(opts.compact ? { notation: 'compact', maximumFractionDigits: 1 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    })
    formatters.set(key, f)
  }
  const s = f.format(Math.abs(amount))
  if (amount < 0) return `−${s}`
  return opts.sign && amount > 0 ? `+${s}` : s
}

/** Split a value into whole and fractional parts for the big balance display. */
export function moneyParts(amount: number, currency: Currency) {
  const s = money(amount, currency)
  const idx = s.lastIndexOf('.')
  return idx === -1 ? { whole: s, frac: '' } : { whole: s.slice(0, idx), frac: s.slice(idx) }
}

export function number(n: number, digits = 2) {
  return n.toLocaleString('en-IE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function dayLabel(iso: string, now = new Date()) {
  const d = new Date(iso)
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(now) - start(d)) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return d.toLocaleDateString('en-GB', {
    weekday: diff < 7 ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}

export function time(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function relative(iso: string, now = Date.now()) {
  const mins = Math.round((now - new Date(iso).getTime()) / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const h = Math.round(mins / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return `${d}d ago`
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

/** Spending categories, in fixed categorical-palette order (colour follows the category, never its rank). */
export const SPEND_CATEGORIES: { id: Category; label: string; slot: number }[] = [
  { id: 'groceries', label: 'Groceries', slot: 1 },
  { id: 'restaurants', label: 'Restaurants', slot: 2 },
  { id: 'transport', label: 'Transport', slot: 3 },
  { id: 'shopping', label: 'Shopping', slot: 4 },
  { id: 'entertainment', label: 'Entertainment', slot: 5 },
  { id: 'bills', label: 'Bills', slot: 6 },
  { id: 'travel', label: 'Travel', slot: 7 },
  { id: 'housing', label: 'Housing', slot: 8 },
]

export const CATEGORY_LABEL: Record<Category, string> = {
  groceries: 'Groceries',
  restaurants: 'Restaurants',
  transport: 'Transport',
  shopping: 'Shopping',
  entertainment: 'Entertainment',
  bills: 'Bills & utilities',
  travel: 'Travel',
  housing: 'Housing',
  transfers: 'Transfers',
  income: 'Income',
  topup: 'Top-up',
  exchange: 'Exchange',
  invest: 'Investments',
  savings: 'Savings',
  casino: 'Casino',
  games: 'Minigames',
  quests: 'Quest rewards',
}

/** Local calendar date as YYYY-MM-DD. */
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Whole calendar days between two YYYY-MM-DD dates. */
export function daysBetween(from: string, to: string) {
  const [a, b] = [from, to].map((x) => {
    const [y, m, d] = x.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  })
  return Math.round((b - a) / 86_400_000)
}
