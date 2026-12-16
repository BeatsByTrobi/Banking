import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { migrateState, STATE_VERSION } from '../data/seed'
import { useToast } from '../components/Toast'
import { useSite } from './Site'
import type { BankState, CardDesign, CardSettings, CasinoGame, Category, Currency, IconKey, Transaction } from '../data/types'
import type { Grant, GrantTx } from '../lib/api'
import { ICONS } from '../components/icons'
import { brandById, CATEGORY_ICON } from '../lib/brands'
import { convert, daysBetween, localDate, money, uid } from '../lib/format'

const MAX_BACKPAY_DAYS = 7
const GAME_LABEL: Record<CasinoGame, string> = { blackjack: 'Blackjack', slots: 'Slots', roulette: 'Roulette' }
const GAME_ICON: Record<CasinoGame, IconKey> = { blackjack: 'spade', slots: 'cherry', roulette: 'roulette' }

export const storageKey = (userId: string) => `lumo-bank:${userId}`

/** Load a browser-only state (the demo sandbox). */
export function loadLocal(userId: string, fresh: () => BankState): BankState {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    if (raw) {
      const parsed = JSON.parse(raw) as BankState
      if (parsed.version === STATE_VERSION) {
        const loaded = forfeitOpenBet(migrateState(parsed))
        // Save a forfeit right away, so the next load doesn't book it again.
        if (parsed.activeBet) saveLocal(userId, loaded)
        return loaded
      }
    }
  } catch {
    /* storage unavailable or corrupt — start from the initial state */
  }
  return fresh()
}

export function saveLocal(userId: string, state: BankState) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(state))
  } catch {
    /* ignore quota / private-mode errors; the sandbox still works in memory */
  }
}

/** A blackjack hand abandoned mid-play (page closed) loses its stake. */
export function forfeitOpenBet(s: BankState): BankState {
  if (!s.activeBet) return s
  const { game, amount } = s.activeBet
  const next = { ...s, activeBet: undefined }
  return addTx(next, { accountId: 'acc-eur', title: GAME_LABEL[game], subtitle: 'Hand abandoned', amount: -amount, currency: 'EUR', category: 'casino', icon: GAME_ICON[game] })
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

/** Book a transaction with merchant details, in date order. Declined ones don't move money. */
function book(s: BankState, accountId: string, amount: number, m: GrantTx, own = false): BankState {
  const acc = account(s, accountId)
  const status = m.status ?? 'completed'
  const next = status === 'declined' ? s : adjust(s, accountId, amount)
  const brand = brandById(m.brand)
  const category: Category = m.category ?? brand?.category ?? (amount > 0 ? 'income' : 'shopping')
  const icon: IconKey = m.icon && m.icon in ICONS ? m.icon : brand?.icon ?? CATEGORY_ICON[category] ?? 'wallet'
  const card = m.card && amount < 0 ? (s.cards.find((c) => c.accountId === accountId && !c.frozen) ?? s.cards.find((c) => c.accountId === accountId)) : undefined
  const t: Transaction = {
    id: uid('t'), accountId, title: m.title || brand?.name || 'Transaction', subtitle: m.subtitle?.trim() || undefined, amount, currency: acc.currency,
    date: m.date ?? now(), category, icon, status, cardId: card?.id, note: m.note?.trim() || undefined, brand: brand?.id, own: own || undefined,
  }
  // Keep the history newest-first, also for backdated transactions.
  const at = next.transactions.findIndex((x) => x.date <= t.date)
  const transactions = at === -1 ? [...next.transactions, t] : [...next.transactions.slice(0, at), t, ...next.transactions.slice(at)]
  return { ...next, transactions }
}

function account(s: BankState, id: string) {
  const a = s.accounts.find((x) => x.id === id)
  if (!a) throw new DemoError('Account not found')
  return a
}

function requireFunds(s: BankState, id: string, amount: number) {
  const a = account(s, id)
  if (!(amount > 0)) throw new DemoError('Enter an amount greater than zero')
  if (a.balance < amount) throw new DemoError(`Not enough money in your ${a.currency} account`)
  return a
}

/** Lets the loader swap in the state saved on the server (after another window saved). */
export interface BankControl {
  replace: (s: BankState) => void
}

function useBankStore(initial: BankState, persist: (s: BankState) => void, fresh: () => BankState, control?: RefObject<BankControl | null>) {
  const [state, setState] = useState<BankState>(initial)
  // A ref mirrors the latest state so actions can validate synchronously and
  // throw a DemoError the calling UI can show as a friendly message.
  const ref = useRef(state)

  // States that came from storage aren't saved back: the first one and replacements.
  const loaded = useRef<BankState>(initial)
  useEffect(() => {
    if (state === loaded.current) return
    persist(state)
  }, [state, persist])

  useEffect(() => {
    if (!control) return
    control.current = {
      replace: (s) => {
        loaded.current = s
        ref.current = s
        setState(s)
      },
    }
    return () => {
      control.current = null
    }
  }, [control])

  const run = useCallback((fn: (s: BankState) => BankState) => {
    const next = fn(ref.current)
    ref.current = next
    setState(next)
  }, [])

  const actions = useMemo(
    () => ({
      reset: () => run(() => fresh()),

      /** Pays the daily Uitkering for every day since the last payout (up to a week back). Returns the amount paid. */
      payUitkering(amount: number) {
        let paid = 0
        const today = localDate()
        if (ref.current.lastUitkering >= today) return 0
        run((s) => {
          const days = Math.min(MAX_BACKPAY_DAYS, Math.max(0, daysBetween(s.lastUitkering, today)))
          if (days === 0) return { ...s, lastUitkering: today }
          paid = days * amount
          if (paid <= 0) return { ...s, lastUitkering: today }
          let next = adjust({ ...s, lastUitkering: today }, 'acc-eur', paid)
          next = addTx(next, { accountId: 'acc-eur', title: 'Uitkering', subtitle: days === 1 ? 'Daily payout' : `${days} days of payouts`, amount: paid, currency: 'EUR', category: 'income', icon: 'benefit' })
          return withNotification(next, 'Uitkering received', `${money(paid)} was added to your Euro account`)
        })
        return paid
      },

      /**
       * Apply a balance adjustment or transaction created by the bank's admins.
       * Declined transactions are booked in the history but don't move money.
       */
      applyGrant(g: Grant) {
        run((s) => {
          if (s.appliedGrants?.includes(g.id)) return s
          const next: BankState = { ...s, appliedGrants: [...(s.appliedGrants ?? []), g.id].slice(-500) }
          if (!g.tx) return addTx(adjust(next, 'acc-eur', g.amount), { accountId: 'acc-eur', title: 'Trick', subtitle: g.reason, amount: g.amount, currency: 'EUR', category: g.amount > 0 ? 'income' : 'transfers', icon: 'benefit' })
          return book(next, 'acc-eur', g.amount, { ...g.tx, title: g.tx.title || g.reason })
        })
      },

      /** The player books a transaction on their own account (same options as the admin page). */
      addTransaction(accountId: string, amount: number, tx: GrantTx) {
        run((s) => {
          account(s, accountId)
          if (!Number.isFinite(amount) || amount === 0) throw new DemoError('Enter an amount greater than zero')
          if (Math.abs(amount) > 10_000_000) throw new DemoError('That amount is too large')
          if (!tx.title.trim()) throw new DemoError('Enter who the transaction is with')
          if (tx.date && Date.parse(tx.date) > Date.now() + 5 * 60_000) throw new DemoError('The date can’t be in the future')
          return book(s, accountId, Math.round(amount * 100) / 100, tx, true)
        })
      },

      /** Set an account to an exact balance by booking the difference. Returns the difference. */
      setBalance(accountId: string, target: number, title = 'Balance adjustment') {
        let diff = 0
        run((s) => {
          const a = account(s, accountId)
          if (!Number.isFinite(target) || Math.abs(target) > 1_000_000_000) throw new DemoError('Enter a valid balance')
          diff = Math.round((target - a.balance) * 100) / 100
          if (diff === 0) throw new DemoError(`Your balance is already ${money(target, a.currency)}`)
          return book(s, accountId, diff, { title: title.trim() || 'Balance adjustment', category: diff > 0 ? 'income' : 'transfers', icon: 'wallet' }, true)
        })
        return diff
      },

      /** Remove a transaction the player made themselves, and undo its effect on the balance. */
      deleteTransaction(id: string) {
        run((s) => {
          const t = s.transactions.find((x) => x.id === id)
          if (!t || !t.own) throw new DemoError('Only transactions you made yourself can be deleted')
          const next = t.status === 'declined' ? s : adjust(s, t.accountId, -t.amount)
          return { ...next, transactions: next.transactions.filter((x) => x.id !== id) }
        })
      },

      /** Put money on the table for a hand in play; can be called again to double down. */
      stake(game: CasinoGame, amount: number) {
        run((s) => {
          requireFunds(s, 'acc-eur', amount)
          if (s.activeBet && s.activeBet.game !== game) throw new DemoError('Finish your other game first')
          return { ...adjust(s, 'acc-eur', -amount), activeBet: { game, amount: (s.activeBet?.amount ?? 0) + amount } }
        })
      },

      /** Pay out the hand in play and record its net result. */
      settle(game: CasinoGame, payout: number, detail: string) {
        run((s) => {
          // Only a stake on the table can be paid out. A stray or repeated call, or one
          // for another game, changes nothing instead of paying out of thin air.
          if (s.activeBet?.game !== game) return s
          const net = Math.round((payout - s.activeBet.amount) * 100) / 100
          let next: BankState = { ...adjust(s, 'acc-eur', payout), activeBet: undefined }
          next = addTx(next, { accountId: 'acc-eur', title: GAME_LABEL[game], subtitle: detail, amount: net, currency: 'EUR', category: 'casino', icon: GAME_ICON[game] })
          return next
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
          next = addTx(next, { accountId: fromId, title: `Exchanged to ${to.currency}`, amount: -amount, currency: from.currency, category: 'exchange', icon: 'exchange' })
          next = addTx(next, { accountId: toId, title: `Exchanged from ${from.currency}`, amount: received, currency: to.currency, category: 'exchange', icon: 'exchange' })
          return next
        })
      },

      send(contactId: string, accountId: string, amount: number, note?: string) {
        run((s) => {
          const a = requireFunds(s, accountId, amount)
          const c = s.contacts.find((x) => x.id === contactId)
          if (!c) throw new DemoError('Contact not found')
          let next = adjust(s, accountId, -amount)
          next = addTx(next, { accountId, title: c.name, subtitle: 'Sent', amount: -amount, currency: a.currency, category: 'transfers', icon: 'user', note })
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
            next = addTx(next, { accountId: 'acc-eur', title: c.name, subtitle: 'Request paid', amount: -r.amount, currency: 'EUR', category: 'transfers', icon: 'user', note: r.note })
          }
          return next
        })
      },

      addContact(name: string, handle: string) {
        run((s) => {
          if (name.trim().length < 2) throw new DemoError('Enter a name')
          const h = handle.trim() ? (handle.startsWith('@') ? handle.trim() : `@${handle.trim()}`) : `@${name.trim().toLowerCase().replace(/\s+/g, '')}`
          return {
            ...s,
            contacts: [...s.contacts, { id: uid('c'), name: name.trim(), handle: h, favourite: false }],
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
        run((s) => withNotification({ ...s, cards: [...s.cards, card] }, 'New virtual card', `“${card.label}” is ready to use`))
        return card.id
      },

      deleteCard(cardId: string) {
        run((s) => ({ ...s, cards: s.cards.filter((c) => c.id !== cardId) }))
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
          return addTx(next, { accountId: 'acc-eur', title: v.name, subtitle: amount > 0 ? 'Moved to vault' : 'Withdrawn from vault', amount: -amount, currency: 'EUR', category: 'savings', icon: v.icon })
        })
      },

      createVault(name: string, icon: IconKey, goal: number) {
        run((s) => {
          if (name.trim().length < 2) throw new DemoError('Give your vault a name')
          if (!(goal > 0)) throw new DemoError('Set a goal greater than zero')
          return { ...s, vaults: [...s.vaults, { id: uid('v'), name: name.trim(), icon, saved: 0, goal }] }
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

export function BankProvider({
  initial,
  persist,
  fresh,
  control,
  children,
}: {
  initial: BankState
  persist: (s: BankState) => void
  fresh: () => BankState
  control?: RefObject<BankControl | null>
  children: ReactNode
}) {
  const store = useBankStore(initial, persist, fresh, control)
  const toast = useToast()
  const { settings, online } = useSite()
  const { payUitkering } = store.actions

  // The Uitkering lands once per calendar day: on load, and when the date rolls over.
  // Wait for the server's settings so the admin-configured amount is used.
  useEffect(() => {
    if (online === null) return
    const check = () => {
      const paid = payUitkering(settings.uitkering)
      if (paid > 0) toast(`Uitkering received: ${money(paid)}`)
    }
    check()
    const t = window.setInterval(check, 60_000)
    return () => window.clearInterval(t)
  }, [payUitkering, toast, settings.uitkering, online])

  return <BankContext.Provider value={store}>{children}</BankContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useBank() {
  const ctx = useContext(BankContext)
  if (!ctx) throw new Error('useBank must be used inside <BankProvider>')
  return ctx
}
