import { useState } from 'react'

/*
 * Small hand-rolled SVG charts. Mark specs follow the project's dataviz rules:
 * 2px lines, thin bars with 4px rounded data-ends anchored to the baseline,
 * recessive gridlines with mono labels, one accent per chart, and a hover
 * tooltip on every chart.
 */

export interface Slice {
  id: string
  label: string
  value: number
  color: string
}

/** Donut with a 2px surface gap between segments and a centre readout that follows hover/focus. */
export function Donut({ data, format, total, size = 200, centerLabel, onSelect }: { data: Slice[]; format: (v: number) => string; total?: number; size?: number; centerLabel: string; onSelect?: (id: string | null) => void }) {
  const [hover, setHover] = useState<string | null>(null)
  const r = 80
  const stroke = 22
  const C = 2 * Math.PI * r
  const sum = data.reduce((s, d) => s + d.value, 0)
  const active = data.find((d) => d.id === hover)
  let offset = 0
  const pick = (id: string | null) => {
    setHover(id)
    onSelect?.(id)
  }
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" role="img" aria-label={`${centerLabel}: ${format(total ?? sum)}. ${data.map((d) => `${d.label} ${format(d.value)}`).join(', ')}`}>
        <circle cx="100" cy="100" r={r} fill="none" className="donut-track" strokeWidth={stroke} />
        {sum > 0 &&
          data.map((d) => {
            const len = (d.value / sum) * C
            const gap = data.length > 1 ? Math.min(2, len / 2) : 0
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
                className="donut-seg"
                tabIndex={0}
                onPointerEnter={() => pick(d.id)}
                onPointerLeave={() => pick(null)}
                onFocus={() => pick(d.id)}
                onBlur={() => pick(null)}
              />
            )
            offset += len
            return el
          })}
      </svg>
      <div className="donut-center">
        <span>{active ? active.label : centerLabel}</span>
        <strong>{format(active ? active.value : total ?? sum)}</strong>
        {active && sum > 0 && <em>{Math.round((active.value / sum) * 100)}%</em>}
      </div>
    </div>
  )
}

/** Single-value ring gauge (0–1+), e.g. budget used. Overflow turns the ring negative. */
export function Ring({ value, label, caption, size = 160 }: { value: number; label: string; caption: string; size?: number }) {
  const r = 70
  const C = 2 * Math.PI * r
  const v = Math.max(0, value)
  const over = v > 1
  return (
    <div className="donut ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 180 180" role="img" aria-label={`${label}: ${Math.round(v * 100)}%`}>
        <circle cx="90" cy="90" r={r} fill="none" className="donut-track" strokeWidth={14} />
        {v > 0.005 && <circle
          cx="90"
          cy="90"
          r={r}
          fill="none"
          stroke={over ? 'var(--negative)' : 'var(--accent)'}
          strokeWidth={14}
          strokeLinecap="round"
          strokeDasharray={`${Math.min(1, v) * C} ${C}`}
          transform="rotate(-90 90 90)"
        />}
      </svg>
      <div className="donut-center">
        <strong>{Math.round(v * 100)}%</strong>
        <span>{caption}</span>
      </div>
    </div>
  )
}
