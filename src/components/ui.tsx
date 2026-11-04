import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { Currency } from '../data/types'
import { initials, money, moneyParts } from '../lib/format'
import { usePrefs } from '../store/Prefs'

export function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: color, fontSize: size * 0.38 }} aria-hidden>
      {initials(name)}
    </span>
  )
}

export function EmojiIcon({ emoji, size = 40, tone }: { emoji: string; size?: number; tone?: string }) {
  return (
    <span className="emoji-icon" style={{ width: size, height: size, fontSize: size * 0.48, background: tone }} aria-hidden>
      {emoji}
    </span>
  )
}

/** Renders an amount, masked when the user has chosen to hide balances. */
export function Money({ amount, currency = 'EUR', sign, className, mask = true }: { amount: number; currency?: Currency; sign?: boolean; className?: string; mask?: boolean }) {
  const { prefs } = usePrefs()
  if (mask && prefs.hideBalances) return <span className={className}>••••</span>
  return <span className={className}>{money(amount, currency, { sign })}</span>
}

export function BigBalance({ amount, currency }: { amount: number; currency: Currency }) {
  const { prefs } = usePrefs()
  if (prefs.hideBalances) return <span className="big-balance">••••••</span>
  const { whole, frac } = moneyParts(amount, currency)
  return (
    <span className="big-balance">
      {whole}
      <small>{frac}</small>
    </span>
  )
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`toggle ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; wide?: boolean }) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    const t = window.setTimeout(() => {
      const target = panel.current?.querySelector<HTMLElement>('[autofocus], input, button:not(.modal-close)')
      ;(target ?? panel.current)?.focus()
    }, 30)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} ref={panel} tabIndex={-1}>
        <div className="modal-grip" aria-hidden />
        <div className="modal-head">
          {title && <h2 id={titleId}>{title}</h2>}
          <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function Section({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <header className="panel-head">
          {title && <h2>{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function Progress({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(100, value * 100))
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Large, centred currency amount input used in money-moving flows. */
export function AmountField({ value, onChange, currency, label = 'Amount', autoFocus }: { value: string; onChange: (v: string) => void; currency: Currency; label?: string; autoFocus?: boolean }) {
  const id = useId()
  return (
    <div className="amount-field">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <span className="amount-symbol">{money(0, currency).replace(/[\d.,\s]/g, '')}</span>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => {
          const v = e.target.value.replace(',', '.')
          if (/^\d{0,7}(\.\d{0,2})?$/.test(v)) onChange(v)
        }}
        style={{ width: `${Math.max(1, value.length || 1) + 0.5}ch` }}
      />
    </div>
  )
}

export function Empty({ icon, title, body }: { icon: ReactNode; title: string; body?: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      {body && <p>{body}</p>}
    </div>
  )
}
