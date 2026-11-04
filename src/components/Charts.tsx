import { useId, useMemo, useRef, useState, type PointerEvent } from 'react'

/*
 * Small hand-rolled SVG charts. Mark specs follow the project's dataviz rules:
 * 2px lines, thin bars with 4px rounded data-ends anchored to the baseline,
 * recessive gridlines, a 2px surface gap between donut segments, and a
 * hover tooltip on every chart.
 */

export interface Point {
  label: string
  value: number
}

function niceMax(v: number) {
  if (v <= 0) return 1
  const mag = 10 ** Math.floor(Math.log10(v))
  const n = v / mag
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag
}

/** Line/area chart with a crosshair + tooltip. */
export function AreaChart({ data, height = 220, format, color = 'var(--series-1)', label }: { data: Point[]; height?: number; format: (v: number) => string; color?: string; label: string }) {
  const id = useId()
  const ref = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const W = 640
  const H = height
  const pad = { t: 12, r: 8, b: 26, l: 8 }

  const { path, area, xs, ys, min, max } = useMemo(() => {
    const vals = data.map((d) => d.value)
    let min = Math.min(...vals)
    let max = Math.max(...vals)
    const span = max - min || max || 1
    min -= span * 0.12
    max += span * 0.08
    const xs = data.map((_, i) => pad.l + (i / Math.max(1, data.length - 1)) * (W - pad.l - pad.r))
    const ys = data.map((d) => pad.t + (1 - (d.value - min) / (max - min)) * (H - pad.t - pad.b))
    const path = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${ys[i].toFixed(1)}`).join('')
    const area = `${path}L${xs[xs.length - 1]},${H - pad.b}L${xs[0]},${H - pad.b}Z`
    return { path, area, xs, ys, min, max }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, H])

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = ref.current!.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * W
    let best = 0
    for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i
    setHover(best)
  }

  const ticks = [0, Math.floor((data.length - 1) / 2), data.length - 1]
  const h = hover ?? null

  return (
    <div className="chart">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label}: from ${format(data[0]?.value ?? 0)} to ${format(data[data.length - 1]?.value ?? 0)}`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.28" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + f * (H - pad.t - pad.b)} y2={pad.t + f * (H - pad.t - pad.b)} className="grid" />
        ))}
        <path d={area} fill={`url(#${id})`} />
        <path d={path} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {h !== null && (
          <g>
            <line x1={xs[h]} x2={xs[h]} y1={pad.t} y2={H - pad.b} className="crosshair" vectorEffect="non-scaling-stroke" />
          </g>
        )}
        {ticks.map((i) =>
          data[i] ? (
            <text key={i} x={xs[i]} y={H - 6} className="axis-label" textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}>
              {data[i].label}
            </text>
          ) : null,
        )}
      </svg>
      {h !== null && (
        <>
          <span className="chart-dot" style={{ left: `${(xs[h] / W) * 100}%`, top: `${(ys[h] / H) * 100}%`, background: color }} />
          <div className="chart-tip" style={{ left: `${(xs[h] / W) * 100}%`, top: 0 }}>
            <strong>{format(data[h].value)}</strong>
            <span>{data[h].label}</span>
          </div>
        </>
      )}
      <span className="sr-only">
        Range {format(min)} – {format(max)}
      </span>
    </div>
  )
}

/** Vertical bar chart, one series, with per-bar hover tooltip. */
export function BarChart({ data, height = 200, format, highlight, label, onSelect }: { data: Point[]; height?: number; format: (v: number) => string; highlight?: number; label: string; onSelect?: (index: number) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = niceMax(Math.max(...data.map((d) => d.value)))
  return (
    <div className="bar-chart" style={{ height }} role={onSelect ? 'group' : 'img'} aria-label={label}>
      <div className="bar-grid" aria-hidden>
        {[1, 0.5, 0].map((f) => (
          <div key={f}>
            <span>{format(max * f)}</span>
          </div>
        ))}
      </div>
      <div className="bars">
        {data.map((d, i) => (
          <div
            key={d.label}
            className={`bar-col ${highlight === i ? 'current' : ''} ${hover === i ? 'hover' : ''}`}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            tabIndex={0}
            role={onSelect ? 'button' : undefined}
            aria-pressed={onSelect ? highlight === i : undefined}
            onClick={() => onSelect?.(i)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect?.(i))}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            aria-label={`${d.label}: ${format(d.value)}`}
          >
            <div className="bar-track">
              <div className="bar" style={{ height: `${(d.value / max) * 100}%` }} />
              {hover === i && (
                <div className="chart-tip bar-tip" style={{ bottom: `calc(${(d.value / max) * 100}% + 8px)` }}>
                  <strong>{format(d.value)}</strong>
                  <span>{d.label}</span>
                </div>
              )}
            </div>
            <span className="bar-label">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export interface Slice {
  id: string
  label: string
  value: number
  color: string
}

/** Donut with a 2px surface gap between segments and a centre readout on hover. */
export function Donut({ data, format, total, size = 220, centerLabel }: { data: Slice[]; format: (v: number) => string; total: number; size?: number; centerLabel: string }) {
  const [hover, setHover] = useState<string | null>(null)
  const r = 80
  const stroke = 22
  const C = 2 * Math.PI * r
  const sum = data.reduce((s, d) => s + d.value, 0) || 1
  let offset = 0
  const active = data.find((d) => d.id === hover)

  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" role="img" aria-label={`${centerLabel}: ${format(total)}`}>
        <circle cx="100" cy="100" r={r} fill="none" className="donut-track" strokeWidth={stroke} />
        {data.map((d) => {
          const len = (d.value / sum) * C
          const gap = data.length > 1 ? Math.min(2.5, len / 2) : 0
          const el = (
            <circle
              key={d.id}
              cx="100"
              cy="100"
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth={hover === d.id ? stroke + 6 : stroke}
              strokeDasharray={`${Math.max(0, len - gap)} ${C}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 100 100)"
              onPointerEnter={() => setHover(d.id)}
              onPointerLeave={() => setHover(null)}
              style={{ transition: 'stroke-width .15s', cursor: 'pointer' }}
            >
              <title>
                {d.label}: {format(d.value)}
              </title>
            </circle>
          )
          offset += len
          return el
        })}
      </svg>
      <div className="donut-center">
        <span>{active ? active.label : centerLabel}</span>
        <strong>{format(active ? active.value : total)}</strong>
        {active && <em>{Math.round((active.value / sum) * 100)}%</em>}
      </div>
    </div>
  )
}

/** Tiny trend line for list rows. */
export function Sparkline({ values, up, width = 72, height = 28 }: { values: number[]; up: boolean; width?: number; height?: number }) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const d = values
    .map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - min) / (max - min || 1)) * (height - 4)).toFixed(1)}`)
    .join('')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="sparkline">
      <path d={d} fill="none" stroke={up ? 'var(--positive)' : 'var(--negative)'} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
