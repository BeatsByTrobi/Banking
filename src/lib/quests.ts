// The Groat questline: "The Seal of Varnholm".
// Seven chapters, played in order. Each quest reads its progress from the
// player's real account activity, so nothing can be ticked off by hand.

import type { BankState } from '../data/types'
import { EMPTY_STATS } from '../store/BankContext'

export interface Quest {
  id: string
  title: string
  hint: string
  reward: number
  /** [current, target] */
  progress: (s: BankState) => [number, number]
  link?: string
}

export interface Chapter {
  id: string
  number: number
  title: string
  character: string
  intro: string
  outro: string
  bonus: number
  quests: Quest[]
}

const stats = (s: BankState) => ({ ...EMPTY_STATS, ...s.stats })
const eur = (s: BankState) => s.accounts.find((a) => a.id === 'acc-eur')?.balance ?? 0
const count = (n: number, target: number): [number, number] => [Math.min(n, target), target]
const hasTx = (s: BankState, test: (t: BankState['transactions'][number]) => boolean) => s.transactions.some(test)

export const CHAPTERS: Chapter[] = [
  {
    id: 'c1',
    number: 1,
    title: 'A New Account',
    character: 'Odile, keeper of the Groat',
    intro:
      'Rain follows you through the gates of Varnholm, a trading town that runs on silver and rumours. At the counting house of the Groat, a woman with ink on her fingers looks up from a ledger. “Odile,” she says. “I keep this bank. You have an account now, and the town will want to see you use it.”',
    outro: '“Good,” Odile says, closing the ledger. “You pay your debts and you read the notices. That is more than most. Now go down to the river. Bram owes me a favour, and you look like you could use a meal.”',
    bonus: 100,
    quests: [
      { id: 'c1q1', title: 'Read the town notices', hint: 'Open any article in News', reward: 25, progress: (s) => count(stats(s).newsRead, 1), link: '/news' },
      { id: 'c1q2', title: 'Collect your Uitkering', hint: 'Your daily payout arrives the day after you open your account', reward: 50, progress: (s) => count(hasTx(s, (t) => t.title === 'Uitkering') ? 1 : 0, 1) },
      { id: 'c1q3', title: 'Pay someone in town', hint: 'Send money to a contact from Payments', reward: 50, progress: (s) => count(stats(s).payments, 1), link: '/payments' },
    ],
  },
  {
    id: 'c2',
    number: 2,
    title: 'The River Varn',
    character: 'Bram the fisherman',
    intro:
      'Bram has been fishing the Varn since before the bridge was built. He hands you a rod without looking up. “The river pays honest wages if you are patient. Bring me fish. Bring me something rare and I’ll tell you what really sank the old toll barge.”',
    outro: '“Silver scales,” Bram mutters, turning your catch in the light. “The barge didn’t sink. It was scuttled, and the toll chest never reached the bottom. Ask the watch captain at the range. She was there that night.”',
    bonus: 150,
    quests: [
      { id: 'c2q1', title: 'Catch 5 fish', hint: 'Cast a line in Games › Fishing', reward: 40, progress: (s) => count(stats(s).fish, 5), link: '/games?game=fishing' },
      { id: 'c2q2', title: 'Land a fish worth €40 or more', hint: 'Bigger fish bite less often. Keep the line tight', reward: 60, progress: (s) => count(stats(s).bestFish >= 40 ? 1 : 0, 1), link: '/games?game=fishing' },
      { id: 'c2q3', title: 'Catch a rare fish', hint: 'Eel, sturgeon or something stranger', reward: 80, progress: (s) => count(stats(s).rareFish, 1), link: '/games?game=fishing' },
    ],
  },
  {
    id: 'c3',
    number: 3,
    title: 'Steady Hands',
    character: 'Captain Ilse of the watch',
    intro:
      'The watch trains behind the granary, firing at straw targets until dusk. Captain Ilse doesn’t ask why you came. “Everyone wants to know about the toll chest. Prove you can hold your nerve and I might remember who signed the barge’s papers.”',
    outro: '“The papers were signed by the Guild of Coin,” Ilse says quietly, “and by someone who sits at the card tables every night. Mirela runs those tables. She hears everything, and she owes nobody.”',
    bonus: 200,
    quests: [
      { id: 'c3q1', title: 'Complete 3 rounds at the range', hint: 'Games › Shooting range', reward: 40, progress: (s) => count(stats(s).rangeRuns, 3), link: '/games?game=range' },
      { id: 'c3q2', title: 'Score 20 points in one round', hint: 'Bullseyes are worth 3', reward: 60, progress: (s) => count(stats(s).bestRange, 20), link: '/games?game=range' },
      { id: 'c3q3', title: 'Score 35 points in one round', hint: 'Fast, accurate, no wasted shots', reward: 100, progress: (s) => count(stats(s).bestRange, 35), link: '/games?game=range' },
    ],
  },
  {
    id: 'c4',
    number: 4,
    title: 'Fortune’s Table',
    character: 'Mirela the croupier',
    intro:
      'Smoke curls under the lamps of the Gilded Wheel. Mirela deals without looking at the cards. “Information costs the same as anything else in this town. Play my tables and win a little. Then we talk.”',
    outro: '“The man you want is Taavi, the broker,” Mirela says, sweeping your chips aside. “He bought the toll chest’s silver the morning after the barge went down, and turned it into paper. Follow the paper.”',
    bonus: 200,
    quests: [
      { id: 'c4q1', title: 'Win a hand of blackjack', hint: 'Casino › Blackjack', reward: 50, progress: (s) => count(stats(s).bjWins, 1), link: '/casino?game=blackjack' },
      { id: 'c4q2', title: 'Win on the slots', hint: 'Casino › Slots', reward: 50, progress: (s) => count(stats(s).slotWins, 1), link: '/casino?game=slots' },
      { id: 'c4q3', title: 'Spin the roulette wheel 5 times', hint: 'Casino › Roulette', reward: 50, progress: (s) => count(stats(s).rouletteSpins, 5), link: '/casino?game=roulette' },
    ],
  },
  {
    id: 'c5',
    number: 5,
    title: 'Paper Riches',
    character: 'Taavi the broker',
    intro:
      'Taavi’s office smells of new paper and old money. He watches the price board, not you. “Silver is heavy. Shares are light, and they travel. If you want to understand where the toll chest went, you have to trade like I do.”',
    outro: 'Taavi finally turns from the board. “The silver bought shares, and the shares were pledged to the Groat as collateral. Whoever holds the bank’s seal holds the chest. Odile knows. She’s known all along.”',
    bonus: 250,
    quests: [
      { id: 'c5q1', title: 'Buy your first shares', hint: 'Markets › pick a company › Buy', reward: 60, progress: (s) => count(stats(s).stocksBought, 1), link: '/markets' },
      { id: 'c5q2', title: 'Own shares in 3 companies', hint: 'Spread your money around', reward: 80, progress: (s) => count(s.holdings.length, 3), link: '/markets' },
      { id: 'c5q3', title: 'Sell some shares', hint: 'Markets › your investment › Sell', reward: 60, progress: (s) => count(stats(s).stocksSold, 1), link: '/markets' },
    ],
  },
  {
    id: 'c6',
    number: 6,
    title: 'The Vault',
    character: 'Odile, keeper of the Groat',
    intro:
      'Odile is waiting at the counting house, the ledger open to a page you haven’t seen. “Yes, the chest is here. The town’s savings are safe because nobody knew where they were. Show me you can keep a secret and keep your money, and I’ll show you the vault.”',
    outro: 'Behind three locks, the toll chest sits under a dust sheet. “The Guild wants it back,” Odile says. “It belongs to Varnholm. Someone with standing has to hold the seal when the Guild comes asking.”',
    bonus: 250,
    quests: [
      { id: 'c6q1', title: 'Open a savings vault', hint: 'Home › Vaults › New', reward: 50, progress: (s) => count(s.vaults.length, 1), link: '/' },
      { id: 'c6q2', title: 'Put €250 aside in vaults', hint: 'Tap a vault to add money', reward: 100, progress: (s) => count(Math.floor(s.vaults.reduce((a, v) => a + v.saved, 0)), 250), link: '/' },
    ],
  },
  {
    id: 'c7',
    number: 7,
    title: 'The Seal of Varnholm',
    character: 'The town of Varnholm',
    intro:
      'Word travels fast. The Guild of Coin will send its auditors at the end of the season, and only someone of real standing can refuse them. Odile slides the bank’s seal across the counter. “It’s yours when your account says you’re ready.”',
    outro:
      'When the auditors arrive, you meet them at the counting house door with the seal on a chain around your neck. They read the ledger, they read your account, and they leave empty-handed. Varnholm keeps its silver. Odile pours two cups of something strong. “To the Groat,” she says. “And to whoever holds it next.”',
    bonus: 1000,
    quests: [
      { id: 'c7q1', title: 'Hold €5,000 in your Euro account', hint: 'Every chapter, catch and win adds up', reward: 0, progress: (s) => count(Math.floor(eur(s)), 5000) },
    ],
  },
]

export const QUEST_COUNT = CHAPTERS.reduce((a, c) => a + c.quests.length, 0)

export type QuestState = 'locked' | 'active' | 'ready' | 'claimed'

export function questline(s: BankState) {
  const claimed = new Set(s.quests?.claimed ?? [])
  let unlocked = true
  return CHAPTERS.map((c) => {
    const quests = c.quests.map((q) => {
      const [cur, target] = q.progress(s)
      const state: QuestState = !unlocked ? 'locked' : claimed.has(q.id) ? 'claimed' : cur >= target ? 'ready' : 'active'
      return { ...q, current: cur, target, state }
    })
    const allClaimed = quests.every((q) => q.state === 'claimed')
    const chapterState: QuestState = !unlocked ? 'locked' : claimed.has(c.id) ? 'claimed' : allClaimed ? 'ready' : 'active'
    const result = { ...c, quests, state: chapterState }
    unlocked = unlocked && chapterState === 'claimed'
    return result
  })
}

/** The chapter the player is on right now (or the last one when everything is done). */
export function currentChapter(s: BankState) {
  const line = questline(s)
  return line.find((c) => c.state !== 'claimed') ?? line[line.length - 1]
}
