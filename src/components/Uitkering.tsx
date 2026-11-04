import { useEffect, useState } from 'react'
import { HandCoins } from 'lucide-react'
import { useSite } from '../store/Site'
import { money } from '../lib/format'

function untilMidnight() {
  const now = new Date()
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return next.getTime() - now.getTime()
}

/** Countdown to the next daily Uitkering (paid at local midnight, or on your next visit). */
export function useNextUitkering() {
  const [ms, setMs] = useState(untilMidnight)
  useEffect(() => {
    const t = window.setInterval(() => setMs(untilMidnight()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return { ms, label: h > 0 ? `${h}h ${m}m` : `${m}m`, progress: 1 - ms / 86_400_000 }
}

export function UitkeringCard() {
  const { label, progress } = useNextUitkering()
  const { settings } = useSite()
  return (
    <div className="uitkering">
      <span className="icon-well" aria-hidden>
        <HandCoins size={18} />
      </span>
      <span className="uitkering-main">
        <strong>Uitkering · {money(settings.uitkering)} a day</strong>
        <small>Next payout in {label}</small>
        <span className="progress" role="progressbar" aria-label="Time until next Uitkering" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${progress * 100}%` }} />
        </span>
      </span>
    </div>
  )
}
