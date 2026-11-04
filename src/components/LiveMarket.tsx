import { useEffect, useMemo, useState } from 'react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { fetchChart, type ChartData } from '../lib/market'
import { AreaChart } from './Charts'
import { Segmented } from './ui'

export const INDICES = [
  { symbol: '^GSPC', label: 'S&P 500' },
  { symbol: '^IXIC', label: 'Nasdaq' },
  { symbol: '^AEX', label: 'AEX' },
  { symbol: '^STOXX50E', label: 'Euro Stoxx 50' },
] as const

const REFRESH_MS = 15_000
const STALE_MS = 20 * 60_000
const points = (v: number) => v.toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Live intraday graph of a major index, redrawn every 15 seconds from real market data. */
export function LiveMarket({ height = 240, compact = false }: { height?: number; compact?: boolean }) {
  const [symbol, setSymbol] = useState<string>(INDICES[0].symbol)
  const [chart, setChart] = useState<ChartData | null>(null)
  const [error, setError] = useState<string>()
  const [updated, setUpdated] = useState<number>()

  useEffect(() => {
    let alive = true
    setChart(null)
    const load = () =>
      fetchChart(symbol, '1D')
        .then((c) => {
          if (!alive) return
          setChart(c)
          setError(undefined)
          setUpdated(Date.now())
        })
        .catch((e) => alive && setError(e.message))
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), REFRESH_MS)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [symbol])

  const series = useMemo(
    () => (chart?.points ?? []).map((p) => ({ label: new Date(p.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), value: p.v })),
    [chart],
  )
  const change = chart ? chart.price - chart.prevClose : 0
  const pct = chart?.prevClose ? (change / chart.prevClose) * 100 : 0
  const closed = chart ? Date.now() - chart.time > STALE_MS : false
  const name = INDICES.find((i) => i.symbol === symbol)?.label

  return (
    <div className={`live-market ${compact ? 'compact' : ''}`}>
      <div className="live-market-head">
        <div>
          <small className="muted">{name}</small>
          <div className="live-market-value">{chart ? points(chart.price) : '—'}</div>
          {chart && (
            <span className={`delta ${change >= 0 ? 'good' : 'bad'}`}>
              {change >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              {change >= 0 ? '+' : '−'}
              {points(Math.abs(change))} ({pct.toFixed(2)}%) today
            </span>
          )}
        </div>
        <Segmented label="Index" value={symbol} onChange={setSymbol} options={INDICES.map((i) => ({ value: i.symbol, label: i.label }))} />
      </div>
      {series.length > 1 ? (
        <AreaChart data={series} format={points} label={`${name} today`} height={height} color={change >= 0 ? 'var(--accent)' : 'var(--negative)'} />
      ) : (
        <div className="chart-placeholder" style={{ height }}>
          {error ?? 'Loading the market…'}
        </div>
      )}
      <div className="detail-foot">
        <span className={`live-status ${error ? 'error' : 'live'}`}>
          {!error && <span className={`live-dot ${closed ? 'off' : ''}`} aria-hidden />}
          {error ? error : closed ? `Market closed · last trade ${new Date(chart!.time).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : `Live · updated ${updated ? new Date(updated).toLocaleTimeString('en-GB') : '…'}`}
        </span>
      </div>
    </div>
  )
}
