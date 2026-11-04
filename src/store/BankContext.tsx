import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { STATE_VERSION } from '../data/seed'
import { useToast } from '../components/Toast'
import { useSite } from './Site'
import type { BankState, CardDesign, CardSettings, CasinoGame, Currency, Holding, IconKey, MiniGame, PlayerStats, Transaction } from '../data/types'
import { convert, daysBetween, localDate, money, uid } from '../lib/format'

const MAX_BACKPAY_DAYS = 7
const GAME_LABEL: Record<CasinoGame, string> = { blackjack: 'Blackjack', slots: 'Slots', roulette: 'Roulette' }
const GAME_ICON: Record<CasinoGame, IconKey> = { blackjack: 'spade', slots: 'cherry', roulette: 'roulette' }

export const storageKey = (userId: string) => `lumo-bank:${userId}`

export const EMPTY_STATS: PlayerStats = { fish: 0, rareFish: 0, bestFish: 0, rangeRuns: 0, bestRange: 0, bjWins: 0, slotWins: 0, rouletteSpins: 0, payments: 0, stocksBought: 0, stocksSold: 0, newsRead: 0 }
/** Daily plays per minigame. Quests pay more than grinding, by design. */
export const DAILY_PLAYS: Record<MiniGame, number> = { fishing: 25, range: 8 }

function bump(s: BankState, changes: Partial<Record<keyof PlayerStats, number | ((v: number) => number)>>): BankState {
  const stats = { ...EMPTY_STATS, ...s.stats }
  for (const [k, v] of Object.entries(changes) as [keyof PlayerStats, number | ((v: number) => number)][]) stats[k] = typeof v === 'function' ? v(stats[k]) : stats[k] + v
  return { ...s, stats }
}

export function playsLeft(s: BankState, game: MiniGame) {
  const used = s.plays?.date === localDate() ? s.plays[game] : 0
  return Math.max(0, DAILY_PLAYS[game] - used)
}

/** Load a browser-only state (the demo sandbox). */
export function loadLocal(userId: string, fresh: () => BankState): BankState {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    if (raw) {
      const parsed = JSON.parse(raw) as BankState
      if (parsed.version === STATE_VERSION) return forfeitOpenBet(parsed)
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

function useBankStore(initial: BankState, persist: (s: BankState) => void, fresh: () => BankState) {
  const [state, setState] = useState<BankState>(initial)
  // A ref mirrors the latest state so actions can validate synchronously and
  // throw a DemoError the calling UI can show as a friendly message.
  const ref = useRef(state)

  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    persist(state)
  }, [state, persist])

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

      /** Apply a balance adjustment sent by the bank's admins. */
      applyGrant(g: { id: string; amount: number; reason: string }) {
        run((s) => {
          if (s.appliedGrants?.includes(g.id)) return s
          const next = { ...adjust(s, 'acc-eur', g.amount), appliedGrants: [...(s.appliedGrants ?? []), g.id].slice(-200) }
          return addTx(next, { accountId: 'acc-eur', title: 'Larp Bank', subtitle: g.reason, amount: g.amount, currency: 'EUR', category: g.amount > 0 ? 'income' : 'transfers', icon: 'benefit' })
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
          const staked = s.activeBet?.game === game ? s.activeBet.amount : 0
          const net = Math.round((payout - staked) * 100) / 100
          let next: BankState = { ...adjust(s, 'acc-eur', payout), activeBet: undefined }
          next = addTx(next, { accountId: 'acc-eur', title: GAME_LABEL[game], subtitle: detail, amount: net, currency: 'EUR', category: 'casino', icon: GAME_ICON[game] })
          if (game === 'roulette') next = bump(next, { rouletteSpins: 1 })
          if (game === 'blackjack' && payout > staked) next = bump(next, { bjWins: 1 })
          if (game === 'slots' && payout > 0) next = bump(next, { slotWins: 1 })
          return next
        })
      },

      /** Use one of today's plays for a minigame. Throws when none are left. */
      startPlay(game: MiniGame) {
        run((s) => {
          if (playsLeft(s, game) <= 0) throw new DemoError(game === 'fishing' ? 'The fish are done biting for today. Come back tomorrow.' : 'The range is closed for you today. Come back tomorrow.')
          const today = localDate()
          const plays = s.plays?.date === today ? s.plays : { date: today, fishing: 0, range: 0 }
          return { ...s, plays: { ...plays, [game]: plays[game] + 1 } }
        })
      },

      /** Book a fishing catch: pays its value and updates the questline counters. */
      landFish(fish: { name: string; value: number; rare: boolean; weight: number }) {
        run((s) => {
          let next = adjust(s, 'acc-eur', fish.value)
          next = addTx(next, { accountId: 'acc-eur', title: 'Fish market', subtitle: `${fish.name} · ${fish.weight.toFixed(1)} kg`, amount: fish.value, currency: 'EUR', category: 'games', icon: 'fish' })
          return bump(next, { fish: 1, rareFish: fish.rare ? 1 : 0, bestFish: (v) => Math.max(v, fish.value) })
        })
      },

      /** Book a shooting-range round. */
      finishRange(score: number, payout: number) {
        run((s) => {
          let next = bump(s, { rangeRuns: 1, bestRange: (v) => Math.max(v, score) })
          if (payout > 0) {
            next = adjust(next, 'acc-eur', payout)
            next = addTx(next, { accountId: 'acc-eur', title: 'Shooting range', subtitle: `${score} points`, amount: payout, currency: 'EUR', category: 'games', icon: 'crosshair' })
          }
          return next
        })
      },

      /** Collect a quest or chapter reward once. */
      claimQuest(id: string, title: string, reward: number) {
        run((s) => {
          if (s.quests?.claimed.includes(id)) return s
          let next: BankState = { ...s, quests: { claimed: [...(s.quests?.claimed ?? []), id] } }
          if (reward > 0) {
            next = adjust(next, 'acc-eur', reward)
            next = addTx(next, { accountId: 'acc-eur', title: 'Quest reward', subtitle: title, amount: reward, currency: 'EUR', category: 'quests', icon: 'scroll' })
          }
          return next
        })
      },

      readNews() {
        run((s) => bump(s, { newsRead: 1 }))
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
          next = bump(next, { payments: 1 })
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

      /**
       * Buy (positive eurAmount) or sell (negative) a real security at a live price.
       * `price` is in the quote currency; `eurPerUnit` converts one unit of that price to euros.
       */
      trade(order: { symbol: string; name: string; currency: string; price: number; eurPerUnit: number; eurAmount: number }) {
        const { symbol, name, currency, price, eurPerUnit, eurAmount } = order
        run((s) => {
          if (!(price > 0) || !(eurPerUnit > 0)) throw new DemoError('No live price available, try again in a moment')
          if (eurAmount === 0 || !Number.isFinite(eurAmount)) throw new DemoError('Enter an amount greater than zero')
          const qty = eurAmount / (price * eurPerUnit)
          const existing = s.holdings.find((h) => h.symbol === symbol)
          if (eurAmount > 0) requireFunds(s, 'acc-eur', eurAmount)
          else if (!existing || -qty > existing.quantity + 1e-9) throw new DemoError(`You only hold ${existing ? existing.quantity.toFixed(4) : 0} ${symbol}`)
          let holdings: Holding[]
          if (eurAmount > 0) {
            holdings = existing
              ? s.holdings.map((h) => (h.symbol === symbol ? { ...h, quantity: h.quantity + qty, avgPrice: (h.avgPrice * h.quantity + price * qty) / (h.quantity + qty), costEur: h.costEur + eurAmount } : h))
              : [...s.holdings, { symbol, name, currency, quantity: qty, avgPrice: price, costEur: eurAmount }]
          } else {
            const left = existing!.quantity + qty
            holdings = left < 1e-6 ? s.holdings.filter((h) => h.symbol !== symbol) : s.holdings.map((h) => (h.symbol === symbol ? { ...h, quantity: left, costEur: h.costEur * (left / h.quantity) } : h))
          }
          let next: BankState = { ...s, holdings }
          next = adjust(next, 'acc-eur', -eurAmount)
          next = addTx(next, {
            accountId: 'acc-eur', title: `${eurAmount > 0 ? 'Bought' : 'Sold'} ${symbol}`, subtitle: `${Math.abs(qty).toFixed(4)} × ${price.toFixed(2)} ${currency}`,
            amount: -eurAmount, currency: 'EUR', category: 'invest', icon: 'trend',
          })
          return bump(next, eurAmount > 0 ? { stocksBought: 1 } : { stocksSold: 1 })
        })
      },

      toggleWatch(symbol: string) {
        run((s) => ({ ...s, watchlist: s.watchlist.includes(symbol) ? s.watchlist.filter((x) => x !== symbol) : [...s.watchlist, symbol] }))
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

export function BankProvider({ initial, persist, fresh, children }: { initial: BankState; persist: (s: BankState) => void; fresh: () => BankState; children: ReactNode }) {
  const store = useBankStore(initial, persist, fresh)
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
