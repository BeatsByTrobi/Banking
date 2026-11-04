import { Snowflake } from 'lucide-react'
import type { Card } from '../data/types'

/** Card stock. Each is one material: a tone shift within a single hue, never hue to hue. */
export const DESIGNS: Record<Card['design'], { label: string; base: string; ink: string; text: string }> = {
  graphite: { label: 'Graphite', base: 'linear-gradient(160deg, #3a3a3d 0%, #232325 55%, #19191b 100%)', ink: 'rgba(255,255,255,0.16)', text: '#ededed' },
  ink: { label: 'Ink', base: 'linear-gradient(160deg, #263247 0%, #172030 55%, #101722 100%)', ink: 'rgba(180,200,235,0.18)', text: '#eef0f5' },
  brass: { label: 'Brass', base: 'linear-gradient(160deg, #d9bb83 0%, #b8925a 55%, #9a7744 100%)', ink: 'rgba(60,40,10,0.2)', text: '#2a1f10' },
  sage: { label: 'Sage', base: 'linear-gradient(160deg, #6f8273 0%, #56685a 55%, #475749 100%)', ink: 'rgba(235,245,235,0.2)', text: '#f1f4ef' },
  bone: { label: 'Bone', base: 'linear-gradient(160deg, #f1ece2 0%, #e2dbcd 55%, #d6cebd 100%)', ink: 'rgba(70,55,30,0.16)', text: '#1f1b16' },
}

/**
 * A guilloché band — the fine security print of a banknote. Each strand is a
 * circle modulated by a sine wave; phase-shifted strands weave into lace.
 */
function strands(R: number, A: number, waves: number, count: number) {
  const out: string[] = []
  for (let k = 0; k < count; k++) {
    const phase = (k / count) * ((2 * Math.PI) / waves)
    let d = ''
    for (let i = 0; i <= 360; i++) {
      const t = (i / 360) * 2 * Math.PI
      const r = R + A * Math.sin(waves * t + phase * waves)
      d += `${i ? 'L' : 'M'}${(r * Math.cos(t)).toFixed(2)},${(r * Math.sin(t)).toFixed(2)}`
    }
    out.push(d)
  }
  return out
}
const GUILLOCHE = [...strands(80, 20, 9, 7), ...strands(112, 6, 18, 5)]

function Guilloche({ ink }: { ink: string }) {
  return (
    <svg className="guilloche" viewBox="-125 -125 250 250" aria-hidden>
      {GUILLOCHE.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={ink} strokeWidth="0.6" />
      ))}
    </svg>
  )
}

export function BankCard({ card, revealed = false, compact = false, holder }: { card: Pick<Card, 'design' | 'number' | 'expiry' | 'cvv' | 'frozen' | 'label' | 'kind'>; revealed?: boolean; compact?: boolean; holder?: string }) {
  const last4 = card.number.slice(-4)
  const d = DESIGNS[card.design]
  return (
    <div
      className={`bank-card ${compact ? 'compact' : ''} ${card.frozen ? 'frozen' : ''}`}
      style={{ background: d.base, color: d.text }}
      role="img"
      aria-label={`${card.label} ${card.kind} card ending ${last4}${card.frozen ? ', frozen' : ''}`}
    >
      {!compact && <Guilloche ink={d.ink} />}
      <div className="bank-card-top">
        <span className="bank-card-brand">groat</span>
        {!compact && <span className="specimen on-card">Specimen</span>}
      </div>
      {!compact && <span className="chip" aria-hidden />}
      <div className="bank-card-number">{revealed ? card.number : `•••• ${last4}`}</div>
      {!compact && (
        <div className="bank-card-bottom">
          <div>
            <small>Card holder</small>
            <span>{holder ?? 'Card holder'}</span>
          </div>
          <div>
            <small>Expires</small>
            <span>{revealed ? card.expiry : '••/••'}</span>
          </div>
          <div>
            <small>CVV</small>
            <span>{revealed ? card.cvv : '•••'}</span>
          </div>
          <span className="bank-card-kind">{card.kind === 'virtual' ? 'Virtual' : 'Debit'}</span>
        </div>
      )}
      {card.frozen && (
        <div className="frozen-overlay">
          <Snowflake size={compact ? 16 : 24} />
          {!compact && <span>Frozen</span>}
        </div>
      )}
    </div>
  )
}
