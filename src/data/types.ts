// Domain types for Groat, the Larp Bank. All money here is in-game money.

export type Currency = 'EUR' | 'USD' | 'GBP'

export type Category =
  | 'groceries'
  | 'restaurants'
  | 'transport'
  | 'shopping'
  | 'entertainment'
  | 'bills'
  | 'travel'
  | 'housing'
  | 'transfers'
  | 'income'
  | 'topup'
  | 'exchange'
  | 'invest'
  | 'savings'
  | 'casino'
  | 'games'
  | 'quests'

/** Line-icon keys; mapped to lucide icons in components/icons.tsx. */
export type IconKey =
  | 'basket' | 'cart' | 'coffee' | 'utensils' | 'pizza' | 'train' | 'taxi' | 'shirt' | 'headphones' | 'book'
  | 'film' | 'gamepad' | 'zap' | 'wifi' | 'tv' | 'music' | 'dumbbell' | 'home' | 'briefcase' | 'plane'
  | 'bed' | 'bike' | 'cup' | 'disc' | 'plus' | 'exchange' | 'trend' | 'coin' | 'user'
  | 'palm' | 'umbrella' | 'laptop' | 'target' | 'car' | 'graduation' | 'gift' | 'piggy'
  | 'benefit' | 'spade' | 'cherry' | 'roulette' | 'wallet' | 'fish' | 'crosshair' | 'scroll'

export interface Account {
  id: string
  name: string
  currency: Currency
  balance: number
  iban: string
  bic: string
}

export interface Transaction {
  id: string
  accountId: string
  title: string
  subtitle?: string
  /** Signed amount in the account's currency (negative = money out). */
  amount: number
  currency: Currency
  /** ISO timestamp. */
  date: string
  category: Category
  icon: IconKey
  status: 'completed' | 'pending' | 'declined'
  cardId?: string
  note?: string
}

export interface Contact {
  id: string
  name: string
  handle: string
  favourite: boolean
}

export interface CardSettings {
  online: boolean
  contactless: boolean
  atm: boolean
  abroad: boolean
}

export type CardDesign = 'graphite' | 'ink' | 'brass' | 'sage' | 'bone'

export interface Card {
  id: string
  label: string
  kind: 'physical' | 'virtual'
  number: string
  expiry: string
  cvv: string
  frozen: boolean
  design: CardDesign
  accountId: string
  monthlyLimit: number
  settings: CardSettings
}

/** A position in a real, exchange-listed security (prices come from the live market feed). */
export interface Holding {
  symbol: string
  name: string
  /** Quote currency as reported by the exchange, e.g. USD, EUR, GBp. */
  currency: string
  quantity: number
  /** Average purchase price in the quote currency. */
  avgPrice: number
  /** What the position cost in euros (sum of buys minus cost basis of sells). */
  costEur: number
}

export type CasinoGame = 'blackjack' | 'slots' | 'roulette'

export interface Vault {
  id: string
  name: string
  icon: IconKey
  saved: number
  goal: number
}

export interface ScheduledPayment {
  id: string
  title: string
  amount: number
  day: number
  icon: IconKey
  active: boolean
}

export interface MoneyRequest {
  id: string
  contactId: string
  amount: number
  note?: string
  date: string
  direction: 'incoming' | 'outgoing'
}

export interface AppNotification {
  id: string
  title: string
  body: string
  date: string
  read: boolean
}

export interface BankState {
  version: number
  accounts: Account[]
  transactions: Transaction[]
  contacts: Contact[]
  cards: Card[]
  holdings: Holding[]
  vaults: Vault[]
  scheduled: ScheduledPayment[]
  requests: MoneyRequest[]
  notifications: AppNotification[]
  /** Local date (YYYY-MM-DD) of the last daily Uitkering payout. */
  lastUitkering: string
  /** Symbols the player follows on the Markets page. */
  watchlist: string[]
  /** Stake on the table for a hand still in play (blackjack). */
  activeBet?: { game: CasinoGame; amount: number }
  /** Admin grants already booked, so a retry never pays twice. */
  appliedGrants?: string[]
  /** Counters that drive the questline. */
  stats?: PlayerStats
  /** Quest rewards and chapter bonuses already collected. */
  quests?: { claimed: string[] }
  /** Minigame plays used today (resets at local midnight). */
  plays?: { date: string; fishing: number; range: number }
}

export interface PlayerStats {
  fish: number
  rareFish: number
  bestFish: number
  rangeRuns: number
  bestRange: number
  bjWins: number
  slotWins: number
  rouletteSpins: number
  payments: number
  stocksBought: number
  stocksSold: number
  newsRead: number
}

export type MiniGame = 'fishing' | 'range'
