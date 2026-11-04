// Domain types for the Lumo demo bank. Everything here is fictional demo data.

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

export interface Account {
  id: string
  name: string
  currency: Currency
  balance: number
  flag: string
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
  emoji: string
  status: 'completed' | 'pending' | 'declined'
  cardId?: string
  note?: string
}

export interface Contact {
  id: string
  name: string
  handle: string
  color: string
  favourite: boolean
}

export interface CardSettings {
  online: boolean
  contactless: boolean
  atm: boolean
  abroad: boolean
}

export type CardDesign = 'aurora' | 'midnight' | 'sunset' | 'mint' | 'graphite'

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

export interface Holding {
  id: string
  symbol: string
  name: string
  kind: 'stock' | 'crypto'
  quantity: number
  price: number
  /** Daily closing prices, oldest first (365 points). */
  history: number[]
  color: string
}

export interface Vault {
  id: string
  name: string
  emoji: string
  saved: number
  goal: number
}

export interface ScheduledPayment {
  id: string
  title: string
  amount: number
  day: number
  emoji: string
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
}
