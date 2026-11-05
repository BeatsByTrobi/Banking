// Live market data via the same-origin proxy (see server/market-proxy.mjs).
// Prices are real; the money used to trade them in Groat is not.

const BASE: string = import.meta.env.VITE_MARKET_PROXY ?? './api/yahoo'

export interface Quote {
  symbol: string
  price: number
  prevClose: number
  /** Unix ms of the latest bar. */
  time: number
  /** Intraday closes (5-minute bars) for sparklines. */
  closes: number[]
}

export interface ChartPoint {
  t: number
  v: number
}

export interface ChartData {
  symbol: string
  name: string
  currency: string
  exchange: string
  price: number
  prevClose: number
  time: number
  points: ChartPoint[]
}

export interface SearchResult {
  symbol: string
  name: string
  exchange: string
  type: string
}

export class MarketError extends Error {}

async function get<T>(path: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { cache: 'no-store' })
  } catch {
    throw new MarketError('Market data is unreachable')
  }
  // A static host (like GitHub Pages) answers with an HTML page: there is no price proxy there.
  const type = res.headers.get('content-type') ?? ''
  if (!type.includes('json')) throw new MarketError('Live prices aren’t available on this copy of Groat. They need the Groat server')
  if (!res.ok) throw new MarketError(res.status === 404 ? 'Symbol not found' : 'Market data is unavailable right now')
  return res.json() as Promise<T>
}

const lastValue = (xs: (number | null)[]) => {
  for (let i = xs.length - 1; i >= 0; i--) if (xs[i] != null) return xs[i] as number
  return NaN
}

/** Latest prices for many symbols at once. */
export async function fetchQuotes(symbols: string[]): Promise<Record<string, Quote>> {
  const out: Record<string, Quote> = {}
  const unique = [...new Set(symbols)].filter(Boolean)
  for (let i = 0; i < unique.length; i += 20) {
    const chunk = unique.slice(i, i + 20)
    type Spark = Record<string, { symbol: string; timestamp?: number[]; close?: (number | null)[]; previousClose?: number | null; chartPreviousClose?: number }>
    const data = await get<Spark>(`/v8/finance/spark?symbols=${encodeURIComponent(chunk.join(','))}&range=1d&interval=5m`)
    for (const [symbol, s] of Object.entries(data)) {
      const closes = (s.close ?? []).filter((x): x is number => x != null)
      const price = lastValue(s.close ?? [])
      if (!Number.isFinite(price)) continue
      out[symbol] = {
        symbol,
        price,
        prevClose: s.previousClose ?? s.chartPreviousClose ?? closes[0] ?? price,
        time: ((s.timestamp ?? []).at(-1) ?? Date.now() / 1000) * 1000,
        closes,
      }
    }
  }
  return out
}

export const RANGES = {
  '1D': { range: '1d', interval: '2m' },
  '5D': { range: '5d', interval: '15m' },
  '1M': { range: '1mo', interval: '1h' },
  '6M': { range: '6mo', interval: '1d' },
  '1Y': { range: '1y', interval: '1d' },
  '5Y': { range: '5y', interval: '1wk' },
} as const
export type RangeKey = keyof typeof RANGES

/** Price history plus the instrument's meta data (name, currency, exchange). */
export async function fetchChart(symbol: string, range: RangeKey = '1D'): Promise<ChartData> {
  const r = RANGES[range]
  type Chart = {
    chart: {
      result?: {
        meta: { symbol: string; longName?: string; shortName?: string; currency: string; fullExchangeName?: string; exchangeName?: string; regularMarketPrice: number; chartPreviousClose?: number; previousClose?: number; regularMarketTime: number }
        timestamp?: number[]
        indicators: { quote: { close: (number | null)[] }[] }
      }[]
      error?: { description?: string } | null
    }
  }
  const data = await get<Chart>(`/v8/finance/chart/${encodeURIComponent(symbol)}?range=${r.range}&interval=${r.interval}&includePrePost=false`)
  const res = data.chart.result?.[0]
  if (!res) throw new MarketError(data.chart.error?.description ?? 'Symbol not found')
  const closes = res.indicators.quote[0]?.close ?? []
  const points: ChartPoint[] = []
  ;(res.timestamp ?? []).forEach((t, i) => {
    const v = closes[i]
    if (v != null) points.push({ t: t * 1000, v })
  })
  const m = res.meta
  return {
    symbol: m.symbol,
    name: m.longName ?? m.shortName ?? m.symbol,
    currency: m.currency,
    exchange: m.fullExchangeName ?? m.exchangeName ?? '',
    price: m.regularMarketPrice,
    prevClose: m.previousClose ?? m.chartPreviousClose ?? points[0]?.v ?? m.regularMarketPrice,
    time: m.regularMarketTime * 1000,
    points,
  }
}

export async function searchSymbols(query: string): Promise<SearchResult[]> {
  if (query.trim().length < 1) return []
  type Search = { quotes?: { symbol: string; shortname?: string; longname?: string; exchDisp?: string; quoteType?: string }[] }
  const data = await get<Search>(`/v1/finance/search?q=${encodeURIComponent(query.trim())}&quotesCount=8&newsCount=0`)
  return (data.quotes ?? [])
    .filter((q) => q.quoteType === 'EQUITY' || q.quoteType === 'ETF')
    .map((q) => ({ symbol: q.symbol, name: q.longname ?? q.shortname ?? q.symbol, exchange: q.exchDisp ?? '', type: q.quoteType === 'ETF' ? 'ETF' : 'Stock' }))
}

/**
 * Exchange-rate helpers. `rates[cur]` is units of `cur` per 1 EUR.
 * London prices quote in pence (GBp), so they are scaled to pounds first.
 */
export function fxSymbol(currency: string) {
  const cur = currency === 'GBp' ? 'GBP' : currency.toUpperCase()
  return cur === 'EUR' ? null : `EUR${cur}=X`
}

export function toEur(amount: number, currency: string, rates: Record<string, number>) {
  if (currency === 'EUR') return amount
  const base = currency === 'GBp' ? amount / 100 : amount
  const cur = currency === 'GBp' ? 'GBP' : currency.toUpperCase()
  const rate = rates[cur]
  return rate ? base / rate : NaN
}

export function fromEur(eur: number, currency: string, rates: Record<string, number>) {
  if (currency === 'EUR') return eur
  const cur = currency === 'GBp' ? 'GBP' : currency.toUpperCase()
  const rate = rates[cur]
  if (!rate) return NaN
  return currency === 'GBp' ? eur * rate * 100 : eur * rate
}

const SYMBOLS: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', GBp: 'p', JPY: '¥', CHF: 'CHF ', CAD: 'C$', SEK: 'kr ', DKK: 'kr ', NOK: 'kr ', HKD: 'HK$' }

/** Format a price in its quote currency, falling back gracefully for unusual codes. */
export function price(amount: number, currency: string) {
  if (!Number.isFinite(amount)) return '—'
  const digits = amount >= 1000 ? 2 : amount >= 1 ? 2 : 4
  const n = amount.toLocaleString('en-IE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  if (currency === 'GBp') return `${n}p`
  return `${SYMBOLS[currency] ?? currency + ' '}${n}`
}

/** Well-known names so the watchlist reads well before the first chart load. */
export const KNOWN: Record<string, { name: string; currency: string }> = {
  AAPL: { name: 'Apple', currency: 'USD' },
  MSFT: { name: 'Microsoft', currency: 'USD' },
  NVDA: { name: 'NVIDIA', currency: 'USD' },
  TSLA: { name: 'Tesla', currency: 'USD' },
  AMZN: { name: 'Amazon', currency: 'USD' },
  GOOGL: { name: 'Alphabet', currency: 'USD' },
  META: { name: 'Meta Platforms', currency: 'USD' },
  NFLX: { name: 'Netflix', currency: 'USD' },
  AMD: { name: 'AMD', currency: 'USD' },
  'ASML.AS': { name: 'ASML', currency: 'EUR' },
  'ADYEN.AS': { name: 'Adyen', currency: 'EUR' },
  'INGA.AS': { name: 'ING Groep', currency: 'EUR' },
  'HEIA.AS': { name: 'Heineken', currency: 'EUR' },
  'PHIA.AS': { name: 'Philips', currency: 'EUR' },
  'SHELL.AS': { name: 'Shell', currency: 'EUR' },
  'SAP.DE': { name: 'SAP', currency: 'EUR' },
}
