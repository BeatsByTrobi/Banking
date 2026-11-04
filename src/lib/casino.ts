// Game logic for the Groat casino. Pretend money only.
// Randomness comes from crypto.getRandomValues so outcomes are unbiased.

export function randomInt(max: number) {
  const buf = new Uint32Array(1)
  const limit = Math.floor(0x1_0000_0000 / max) * max
  do crypto.getRandomValues(buf)
  while (buf[0] >= limit)
  return buf[0] % max
}

/* ------------------------------------------------------------------ Blackjack */

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs'
export interface PlayingCard {
  rank: string
  suit: Suit
  id: number
}

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs']

/** A freshly shuffled shoe of `decks` decks (Fisher–Yates). */
export function newShoe(decks = 6): PlayingCard[] {
  const cards: PlayingCard[] = []
  let id = 0
  for (let d = 0; d < decks; d++) for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit, id: id++ })
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

export function handValue(hand: PlayingCard[]) {
  let total = 0
  let aces = 0
  for (const c of hand) {
    if (c.rank === 'A') {
      aces++
      total += 11
    } else total += ['J', 'Q', 'K'].includes(c.rank) ? 10 : Number(c.rank)
  }
  while (total > 21 && aces > 0) {
    total -= 10
    aces--
  }
  return { total, soft: aces > 0 }
}

export const isBlackjack = (hand: PlayingCard[]) => hand.length === 2 && handValue(hand).total === 21

/** Dealer draws to 17 and stands on all 17s. */
export const dealerShouldHit = (hand: PlayingCard[]) => handValue(hand).total < 17

export type BlackjackOutcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust'

/** Total returned to the player (stake included) for a finished hand. */
export function blackjackPayout(outcome: BlackjackOutcome, stake: number) {
  switch (outcome) {
    case 'blackjack':
      return stake * 2.5
    case 'win':
      return stake * 2
    case 'push':
      return stake
    default:
      return 0
  }
}

/* ---------------------------------------------------------------------- Slots */

export type SlotSymbol = 'cherry' | 'lemon' | 'bell' | 'clover' | 'gem' | 'crown'

/** Reel weights (identical reels). Return to player ≈ 95.9%, a win roughly 1 spin in 4. */
export const SLOT_WEIGHTS: Record<SlotSymbol, number> = { cherry: 6, lemon: 7, bell: 6, clover: 5, gem: 3, crown: 2 }
export const SLOT_THREE: Record<SlotSymbol, number> = { cherry: 10, lemon: 10, bell: 15, clover: 25, gem: 75, crown: 200 }
export const SLOT_TWO_CHERRIES = 2
export const SLOT_PAIR = 1
export const SLOT_SYMBOLS = Object.keys(SLOT_WEIGHTS) as SlotSymbol[]

export function spinReel(): SlotSymbol {
  const total = Object.values(SLOT_WEIGHTS).reduce((a, b) => a + b, 0)
  let r = randomInt(total)
  for (const s of SLOT_SYMBOLS) {
    r -= SLOT_WEIGHTS[s]
    if (r < 0) return s
  }
  return 'cherry'
}

/** Multiplier of the stake returned for a line; 0 means the stake is lost. */
export function slotMultiplier([a, b, c]: SlotSymbol[]) {
  if (a === b && b === c) return SLOT_THREE[a]
  if ([a, b, c].filter((s) => s === 'cherry').length === 2) return SLOT_TWO_CHERRIES
  if (a === b) return SLOT_PAIR
  return 0
}

/* -------------------------------------------------------------------- Roulette */

/** European single-zero wheel, in physical order. */
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
export const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])
export const colorOf = (n: number) => (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black')

export type RouletteBet =
  | `n${number}`
  | 'red'
  | 'black'
  | 'odd'
  | 'even'
  | 'low'
  | 'high'
  | 'dozen1'
  | 'dozen2'
  | 'dozen3'

export const OUTSIDE_LABELS: Record<Exclude<RouletteBet, `n${number}`>, string> = {
  low: '1 to 18',
  even: 'Even',
  red: 'Red',
  black: 'Black',
  odd: 'Odd',
  high: '19 to 36',
  dozen1: '1st 12',
  dozen2: '2nd 12',
  dozen3: '3rd 12',
}

/** Total returned (stake included) for one bet on a winning number. */
export function roulettePayout(bet: RouletteBet, stake: number, n: number) {
  if (bet.startsWith('n')) return Number(bet.slice(1)) === n ? stake * 36 : 0
  if (n === 0) return 0
  const wins =
    (bet === 'red' && REDS.has(n)) ||
    (bet === 'black' && !REDS.has(n)) ||
    (bet === 'odd' && n % 2 === 1) ||
    (bet === 'even' && n % 2 === 0) ||
    (bet === 'low' && n <= 18) ||
    (bet === 'high' && n >= 19)
  if (wins) return stake * 2
  const dozen = bet.startsWith('dozen') ? Number(bet.slice(5)) : 0
  if (dozen && Math.ceil(n / 12) === dozen) return stake * 3
  return 0
}

export function rouletteLabel(bet: RouletteBet) {
  return bet.startsWith('n') ? bet.slice(1) : OUTSIDE_LABELS[bet as keyof typeof OUTSIDE_LABELS]
}
