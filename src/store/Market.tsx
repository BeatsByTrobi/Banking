import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { fetchQuotes, fxSymbol, KNOWN, MarketError, toEur, type Quote } from '../lib/market'
import type { Holding } from '../data/types'
import { useBank } from './BankContext'

const POLL_MS = 15_000
const META_KEY = 'lumo-market-meta'

export interface SymbolMeta {
  name: string
  currency: string
  exchange?: string
}

function loadMeta(): Record<string, SymbolMeta> {
  try {
    return { ...KNOWN, ...JSON.parse(localStorage.getItem(META_KEY) ?? '{}') }
  } catch {
    return { ...KNOWN }
  }
}

function useMarketStore() {
  const { state } = useBank()
  const [quotes, setQuotes] = useState<Record<string, Quote>>({})
  const [rates, setRates] = useState<Record<string, number>>({ EUR: 1 })
  const [storedMeta, setMeta] = useState<Record<string, SymbolMeta>>(loadMeta)
  const [extra, setExtra] = useState<string[]>([])
  const [status, setStatus] = useState<{ kind: 'loading' | 'live' | 'error'; message?: string; updatedAt?: number }>({ kind: 'loading' })

  const meta = useMemo(() => {
    const m = { ...storedMeta }
    for (const h of state.holdings) if (!m[h.symbol]) m[h.symbol] = { name: h.name, currency: h.currency }
    return m
  }, [storedMeta, state.holdings])

  const symbols = useMemo(() => [...new Set([...state.watchlist, ...state.holdings.map((h) => h.symbol), ...extra])], [state.watchlist, state.holdings, extra])
  const currencies = useMemo(() => {
    const set = new Set(['USD'])
    for (const s of symbols) if (meta[s]) set.add(meta[s].currency)
    return [...set]
  }, [symbols, meta])

  const inFlight = useRef(false)
  const refresh = useCallback(async () => {
    if (inFlight.current || symbols.length === 0) return
    inFlight.current = true
    try {
      const fx = currencies.map(fxSymbol).filter((x): x is string => !!x)
      const data = await fetchQuotes([...symbols, ...fx])
      const nextRates: Record<string, number> = { EUR: 1 }
      for (const f of fx) if (data[f]) nextRates[f.slice(3, 6)] = data[f].price
      setRates((r) => ({ ...r, ...nextRates }))
      setQuotes((q) => ({ ...q, ...data }))
      setStatus({ kind: 'live', updatedAt: Date.now() })
    } catch (e) {
      setStatus((s) => ({ kind: 'error', message: e instanceof MarketError ? e.message : 'Market data is unavailable', updatedAt: s.updatedAt }))
    } finally {
      inFlight.current = false
    }
  }, [symbols, currencies])

  useEffect(() => {
    refresh()
    const tick = () => document.visibilityState === 'visible' && refresh()
    const t = window.setInterval(tick, POLL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refresh])

  /** Keep a symbol's quote fresh while a detail view is open. */
  const track = useCallback((symbol: string) => {
    setExtra((x) => (x.includes(symbol) ? x : [...x, symbol]))
    return () => setExtra((x) => x.filter((s) => s !== symbol))
  }, [])

  const remember = useCallback((symbol: string, m: SymbolMeta) => {
    setMeta((cur) => {
      if (cur[symbol]?.currency === m.currency && cur[symbol]?.name === m.name) return cur
      const next = { ...cur, [symbol]: m }
      try {
        const stored = JSON.parse(localStorage.getItem(META_KEY) ?? '{}')
        localStorage.setItem(META_KEY, JSON.stringify({ ...stored, [symbol]: m }))
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])

  const holdingValueEur = useCallback(
    (h: Holding) => {
      const q = quotes[h.symbol]
      return toEur((q?.price ?? h.avgPrice) * h.quantity, h.currency, rates)
    },
    [quotes, rates],
  )

  const portfolio = useMemo(() => {
    let value = 0
    let dayChange = 0
    let cost = 0
    for (const h of state.holdings) {
      const q = quotes[h.symbol]
      const v = holdingValueEur(h)
      if (!Number.isFinite(v)) continue
      value += v
      cost += h.costEur
      if (q) dayChange += toEur((q.price - q.prevClose) * h.quantity, h.currency, rates)
    }
    return { value, dayChange, cost, gain: value - cost }
  }, [state.holdings, quotes, rates, holdingValueEur])

  return { quotes, rates, meta, status, refresh, track, remember, holdingValueEur, portfolio }
}

type MarketStore = ReturnType<typeof useMarketStore>
const MarketContext = createContext<MarketStore | null>(null)

export function MarketProvider({ children }: { children: ReactNode }) {
  const store = useMarketStore()
  return <MarketContext.Provider value={store}>{children}</MarketContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useMarket() {
  const ctx = useContext(MarketContext)
  if (!ctx) throw new Error('useMarket must be used inside <MarketProvider>')
  return ctx
}
