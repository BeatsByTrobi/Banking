import { useEffect, useState } from 'react'
import { Delete } from 'lucide-react'

const LENGTH = 4

/**
 * Four-dot passcode entry with an on-screen keypad. Physical keyboard digits
 * and Backspace work too. Calls `onComplete` once four digits are entered; it
 * returns `false` to shake and clear the dots.
 */
export function Passcode({ onComplete, error, disabled }: { onComplete: (code: string) => boolean | Promise<boolean>; error?: string; disabled?: boolean }) {
  const [code, setCode] = useState('')
  const [shake, setShake] = useState(false)

  const press = (d: string) => {
    if (disabled) return
    setCode((c) => (c.length < LENGTH ? c + d : c))
  }
  const back = () => setCode((c) => c.slice(0, -1))

  useEffect(() => {
    if (code.length !== LENGTH) return
    let cancelled = false
    const t = window.setTimeout(async () => {
      const ok = await onComplete(code)
      if (cancelled) return
      if (!ok) {
        setShake(true)
        window.setTimeout(() => setShake(false), 450)
      }
      setCode('')
    }, 140)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [code, onComplete])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="passcode">
      <div className={`dots ${shake ? 'shake' : ''}`} aria-label={`${code.length} of ${LENGTH} digits entered`} role="status">
        {Array.from({ length: LENGTH }, (_, i) => (
          <span key={i} className={i < code.length ? 'filled' : ''} />
        ))}
      </div>
      <p className="passcode-error" role="alert">
        {error ?? ' '}
      </p>
      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} disabled={disabled}>
            {d}
          </button>
        ))}
        <span />
        <button type="button" onClick={() => press('0')} disabled={disabled}>
          0
        </button>
        <button type="button" onClick={back} aria-label="Delete digit" disabled={disabled}>
          <Delete size={18} />
        </button>
      </div>
    </div>
  )
}
