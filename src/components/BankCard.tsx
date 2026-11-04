import { Snowflake, Wifi } from 'lucide-react'
import type { Card } from '../data/types'

export const DESIGNS: Record<Card['design'], { label: string; bg: string }> = {
  aurora: { label: 'Aurora', bg: 'linear-gradient(135deg, #7b61ff 0%, #4b7bec 48%, #19c2c9 100%)' },
  midnight: { label: 'Midnight', bg: 'linear-gradient(135deg, #1b1f3b 0%, #2d2a5a 55%, #121426 100%)' },
  sunset: { label: 'Sunset', bg: 'linear-gradient(135deg, #ff7a59 0%, #ff4d8d 55%, #a43cf0 100%)' },
  mint: { label: 'Mint', bg: 'linear-gradient(135deg, #0fbf8f 0%, #1aa6b7 60%, #2563eb 100%)' },
  graphite: { label: 'Graphite', bg: 'linear-gradient(135deg, #3a3d44 0%, #1f2126 60%, #0d0e10 100%)' },
}

export function BankCard({ card, revealed = false, compact = false, holder }: { card: Pick<Card, 'design' | 'number' | 'expiry' | 'cvv' | 'frozen' | 'label' | 'kind'>; revealed?: boolean; compact?: boolean; holder?: string }) {
  const last4 = card.number.slice(-4)
  return (
    <div className={`bank-card ${compact ? 'compact' : ''} ${card.frozen ? 'frozen' : ''}`} style={{ background: DESIGNS[card.design].bg }} aria-label={`${card.label} ${card.kind} card ending ${last4}${card.frozen ? ', frozen' : ''}`}>
      <div className="bank-card-top">
        <span className="bank-card-brand">lumo</span>
        <span className="bank-card-kind">{card.kind === 'virtual' ? 'Virtual' : 'Physical'}</span>
      </div>
      {!compact && (
        <div className="bank-card-chip">
          {card.kind === 'physical' && <span className="chip" />}
          <Wifi size={20} style={{ transform: 'rotate(90deg)', opacity: 0.8 }} />
        </div>
      )}
      <div className="bank-card-number">{revealed ? card.number : `•••• ${last4}`}</div>
      {!compact && (
        <div className="bank-card-bottom">
          <div>
            <small>Card holder</small>
            <span>{holder ?? 'Demo User'}</span>
          </div>
          <div>
            <small>Expires</small>
            <span>{revealed ? card.expiry : '••/••'}</span>
          </div>
          <div>
            <small>CVV</small>
            <span>{revealed ? card.cvv : '•••'}</span>
          </div>
          <span className="bank-card-network" aria-hidden>
            <i />
            <i />
          </span>
        </div>
      )}
      {card.frozen && (
        <div className="frozen-overlay">
          <Snowflake size={compact ? 18 : 28} />
          {!compact && <span>Frozen</span>}
        </div>
      )}
      <span className="demo-watermark">DEMO</span>
    </div>
  )
}
