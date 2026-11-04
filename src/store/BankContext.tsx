import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createSeedState, STATE_VERSION } from '../data/seed'
import type { BankState, CardDesign, CardSettings, Currency, Transaction } from '../data/types'
import { convert, money, uid } from '../lib/format'

const STORAGE_KEY = 'lumo-demo-bank-state'

function load(): BankState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as BankState
      if (parsed.version === STATE_VERSION) return parsed
    }
  } catch {
    /* storage unavailable or corrupt — fall back to fresh demo data */
  }
  return createSeedState()
}

export class DemoError extends Error {}

function now() {
  return new Date().toISOString()
}

function withNotification(s: BankState, title: string, body: string): BankState {
  return { ...s, notifications: [{ id: uid('n'), title, body, date: now(), read: false }, ...s.notifications].slice(0, 30) }
}

function adjust(s: BankState, accountId: string, delta: number): BankState {
  return {
    ...s,
    accounts: s.accounts.map((a) => (a.id === accountId ? { ...a, balance: Math.round((a.balance + delta) * 100) / 100 } : a)),
  }
}

function addTx(s: BankState, t: Omit<Transaction, 'id' | 'date' | 'status'> & Partial<Pick<Transaction, 'status'>>): BankState {
  return { ...s, transactions: [{ status: 'completed', ...t, id: uid('t'), date: now() }, ...s.transactions] }
}

function account(s: BankState, id: string) {
  const a = s.accounts.find((x) => x.id === id)
  if (!a) throw new DemoError('Account not found')
  return a
}

function requireFunds(s: BankState, id: string, amount: number) {
  const a = account(s, id)
  if (!(amount > 0)) throw new DemoError('Enter an amount greater than zero')
  if (a.balance < amount) throw new DemoError(`Insufficient demo funds in your ${a.currency} account`)
  return a
}

function useBankStore() {
  const [state, setState] = useState<BankState>(load)
  // A ref mirrors the latest state so actions can validate synchronously and
  // throw a DemoError the calling UI can show as a friendly message.
  const ref = useRef(state)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* ignore quota / private-mode errors; the demo still works in memory */
    }
  }, [state])

  const run = useCallback((fn: (s: BankState) => BankState) => {
    const next = fn(ref.current)
    ref.current = next
    setState(next)
  }, [])

  const actions = useMemo(
    () => ({
      reset: () => run(() => createSeedState()),

      addMoney(accountId: string, amount: number) {
        run((s) => {
          if (!(amount > 0)) throw new DemoError('Enter an amount greater than zero')
          if (amount > 10000) throw new DemoError('Demo top-ups are limited to 10,000 per transaction')
          const a = account(s, accountId)
          let next = adjust(s, accountId, amount)
          next = addTx(next, { accountId, title: 'Top-up', subtitle: 'From demo card •• 0001', amount, currency: a.currency, category: 'topup', emoji: '➕' })
          return withNotification(next, 'Money added', `${money(amount, a.currency)} added to your ${a.currency} account`)
        })
      },

      exchange(fromId: string, toId: string, amount: number) {
        run((s) => {
          if (fromId === toId) throw new DemoError('Choose two different accounts')
          const from = requireFunds(s, fromId, amount)
          const to = account(s, toId)
          const received = Math.round(convert(amount, from.currency, to.currency) * 100) / 100
          let next = adjust(s, fromId, -amount)
          next = adjust(next, toId, received)
          next = addTx(next, { accountId: fromId, title: `Exchanged to ${to.currency}`, amount: -amount, currency: from.currency, category: 'exchange', emoji: '💱' })
          next = addTx(next, { accountId: toId, title: `Exchanged from ${from.currency}`, amount: received, currency: to.currency, category: 'exchange', emoji: '💱' })
          return next
        })
      },

      send(contactId: string, accountId: string, amount: number, note?: string) {
        run((s) => {
          const a = requireFunds(s, accountId, amount)
          const c = s.contacts.find((x) => x.id === contactId)
          if (!c) throw new DemoError('Contact not found')
          let next = adjust(s, accountId, -amount)
          next = addTx(next, { accountId, title: c.name, subtitle: 'Sent', amount: -amount, currency: a.currency, category: 'transfers', emoji: '👤', note })
          return withNotification(next, 'Payment sent', `You sent ${money(amount, a.currency)} to ${c.name}`)
        })
      },

      request(contactId: string, amount: number, note?: string) {
        run((s) => {
          if (!(amount > 0)) throw new DemoError('Enter an amount greater than zero')
          const c = s.contacts.find((x) => x.id === contactId)
          if (!c) throw new DemoError('Contact not found')
          return {
            ...s,
            requests: [{ id: uid('r'), contactId, amount, note, date: now(), direction: 'outgoing' as const }, ...s.requests],
          }
        })
      },

      /** Pay an incoming request, or cancel/decline one. */
      settleRequest(requestId: string, pay: boolean) {
        run((s) => {
          const r = s.requests.find((x) => x.id === requestId)
          if (!r) return s
          let next: BankState = { ...s, requests: s.requests.filter((x) => x.id !== requestId) }
          if (pay && r.direction === 'incoming') {
            requireFunds(next, 'acc-eur', r.amount)
            const c = next.contacts.find((x) => x.id === r.contactId)!
            next = adjust(next, 'acc-eur', -r.amount)
            next = addTx(next, { accountId: 'acc-eur', title: c.name, subtitle: 'Request paid', amount: -r.amount, currency: 'EUR', category: 'transfers', emoji: '👤', note: r.note })
          }
          return next
        })
      },

      addContact(name: string, handle: string) {
        run((s) => {
          if (name.trim().length < 2) throw new DemoError('Enter a name')
          const palette = ['#2a78d6', '#eb6834', '#1baf7a', '#e87ba4', '#6250d6', '#eda100']
          const h = handle.trim() ? (handle.startsWith('@') ? handle.trim() : `@${handle.trim()}`) : `@${name.trim().toLowerCase().replace(/\s+/g, '')}`
          return {
            ...s,
            contacts: [...s.contacts, { id: uid('c'), name: name.trim(), handle: h, color: palette[s.contacts.length % palette.length], favourite: false }],
          }
        })
      },

      toggleFavourite(contactId: string) {
        run((s) => ({ ...s, contacts: s.contacts.map((c) => (c.id === contactId ? { ...c, favourite: !c.favourite } : c)) }))
      },

      toggleFreeze(cardId: string) {
        run((s) => {
          const card = s.cards.find((c) => c.id === cardId)!
          const next = { ...s, cards: s.cards.map((c) => (c.id === cardId ? { ...c, frozen: !c.frozen } : c)) }
          return withNotification(next, card.frozen ? 'Card unfrozen' : 'Card frozen', `Your ${card.label} card is now ${card.frozen ? 'active' : 'frozen'}.`)
        })
      },

      setCardSetting(cardId: string, key: keyof CardSettings, value: boolean) {
        run((s) => ({ ...s, cards: s.cards.map((c) => (c.id === cardId ? { ...c, settings: { ...c.settings, [key]: value } } : c)) }))
      },

      setCardLimit(cardId: string, limit: number) {
        run((s) => ({ ...s, cards: s.cards.map((c) => (c.id === cardId ? { ...c, monthlyLimit: limit } : c)) }))
      },

      createCard(label: string, design: CardDesign) {
        const digits = () => Math.floor(1000 + Math.random() * 9000).toString()
        const exp = new Date()
        exp.setFullYear(exp.getFullYear() + 3)
        const card = {
          id: uid('card'),
          label: label.trim() || 'Virtual card',
          kind: 'virtual' as const,
          number: `4000 00${digits().slice(0, 2)} ${digits()} ${digits()}`,
          expiry: `${String(exp.getMonth() + 1).padStart(2, '0')}/${String(exp.getFullYear()).slice(2)}`,
          cvv: digits().slice(0, 3),
          frozen: false,
          design,
          accountId: 'acc-eur',
          monthlyLimit: 1000,
          settings: { online: true, contactless: false, atm: false, abroad: true },
        }
        run((s) => withNotification({ ...s, cards: [...s.cards, card] }, 'New virtual card', `“${card.label}” is ready to use (demo).`))
        return card.id
      },

      deleteCard(cardId: string) {
        run((s) => ({ ...s, cards: s.cards.filter((c) => c.id !== cardId) }))
      },

      /** Buy (positive eurAmount) or sell (negative) a holding using the EUR account. */
      trade(holdingId: string, eurAmount: number) {
        run((s) => {
          const h = s.holdings.find((x) => x.id === holdingId)
          if (!h) throw new DemoError('Asset not found')
          const qty = eurAmount / h.price
          if (eurAmount > 0) requireFunds(s, 'acc-eur', eurAmount)
          else if (-qty > h.quantity + 1e-9) throw new DemoError(`You only hold ${h.quantity.toFixed(h.kind === 'crypto' ? 5 : 2)} ${h.symbol}`)
          if (eurAmount === 0) throw new DemoError('Enter an amount greater than zero')
          let next: BankState = {
            ...s,
            holdings: s.holdings.map((x) => (x.id === holdingId ? { ...x, quantity: Math.max(0, x.quantity + qty) } : x)),
          }
          next = adjust(next, 'acc-eur', -eurAmount)
          next = addTx(next, {
            accountId: 'acc-eur', title: `${eurAmount > 0 ? 'Bought' : 'Sold'} ${h.symbol}`, subtitle: h.name,
            amount: -eurAmount, currency: 'EUR', category: 'invest', emoji: h.kind === 'crypto' ? '🪙' : '📈',
          })
          return withNotification(next, eurAmount > 0 ? 'Order filled' : 'Sale complete', `${eurAmount > 0 ? 'Bought' : 'Sold'} ${money(Math.abs(eurAmount))} of ${h.name} (demo)`)
        })
      },

      /** Move money between the EUR account and a vault (positive = into the vault). */
      moveToVault(vaultId: string, amount: number) {
        run((s) => {
          const v = s.vaults.find((x) => x.id === vaultId)
          if (!v) throw new DemoError('Vault not found')
          if (amount > 0) requireFunds(s, 'acc-eur', amount)
          else if (-amount > v.saved) throw new DemoError(`This vault only holds ${money(v.saved)}`)
          if (amount === 0) throw new DemoError('Enter an amount greater than zero')
          let next: BankState = { ...s, vaults: s.vaults.map((x) => (x.id === vaultId ? { ...x, saved: Math.round((x.saved + amount) * 100) / 100 } : x)) }
          next = adjust(next, 'acc-eur', -amount)
          return addTx(next, { accountId: 'acc-eur', title: v.name, subtitle: amount > 0 ? 'Moved to vault' : 'Withdrawn from vault', amount: -amount, currency: 'EUR', category: 'savings', emoji: v.emoji })
        })
      },

      createVault(name: string, emoji: string, goal: number) {
        run((s) => {
          if (name.trim().length < 2) throw new DemoError('Give your vault a name')
          if (!(goal > 0)) throw new DemoError('Set a goal greater than zero')
          return { ...s, vaults: [...s.vaults, { id: uid('v'), name: name.trim(), emoji: emoji || '🎯', saved: 0, goal }] }
        })
      },

      toggleScheduled(id: string) {
        run((s) => ({ ...s, scheduled: s.scheduled.map((p) => (p.id === id ? { ...p, active: !p.active } : p)) }))
      },

      markNotificationsRead() {
        run((s) => ({ ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) }))
      },
    }),
    [run],
  )

  const totalEur = useMemo(
    () => state.accounts.reduce((sum, a) => sum + convert(a.balance, a.currency as Currency, 'EUR'), 0),
    [state.accounts],
  )

  return { state, actions, totalEur }
}

type Store = ReturnType<typeof useBankStore>
const BankContext = createContext<Store | null>(null)

export function BankProvider({ children }: { children: ReactNode }) {
  const store = useBankStore()
  return <BankContext.Provider value={store}>{children}</BankContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useBank() {
  const ctx = useContext(BankContext)
  if (!ctx) throw new Error('useBank must be used inside <BankProvider>')
  return ctx
}
