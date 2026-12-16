import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bell, Cherry, Citrus, Clover, Club, Crown, Diamond, Gem, Heart, Spade, RotateCcw, Undo2 } from 'lucide-react'
import { DemoError, useBank } from '../store/BankContext'
import { localDate, money } from '../lib/format'
import {
  blackjackPayout, colorOf, dealerShouldHit, handValue, isBlackjack, newShoe, randomInt, roulettePayout, rouletteLabel, slotMultiplier, spinReel,
  OUTSIDE_LABELS, SLOT_PAIR, SLOT_SYMBOLS, SLOT_THREE, SLOT_TWO_CHERRIES, WHEEL,
  type BlackjackOutcome, type PlayingCard, type RouletteBet, type SlotSymbol,
} from '../lib/casino'
import { Section, Segmented } from '../components/ui'
import { TransactionList } from '../components/Transactions'
import { useNextUitkering } from '../components/Uitkering'
import type { CasinoGame } from '../data/types'

const CHIPS = [1, 5, 10, 25, 50, 100]

function useBalance() {
  const { state } = useBank()
  return state.accounts.find((a) => a.id === 'acc-eur')?.balance ?? 0
}

function BetPicker({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled?: boolean }) {
  const balance = useBalance()
  return (
    <div className="bet-picker" role="radiogroup" aria-label="Bet size">
      {CHIPS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} className={`bet-chip ${value === c ? 'active' : ''}`} disabled={disabled || c > balance} onClick={() => onChange(c)}>
          €{c}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ Blackjack */

const SUIT_ICON = { spades: Spade, hearts: Heart, diamonds: Diamond, clubs: Club }

function CardFace({ card, hidden }: { card: PlayingCard; hidden?: boolean }) {
  if (hidden) return <div className="pcard back" aria-label="Face-down card" />
  const Icon = SUIT_ICON[card.suit]
  const red = card.suit === 'hearts' || card.suit === 'diamonds'
  return (
    <div className={`pcard ${red ? 'red' : ''}`} aria-label={`${card.rank} of ${card.suit}`}>
      <span className="pcard-rank">{card.rank}</span>
      <Icon className="pcard-suit" size={28} fill="currentColor" strokeWidth={0} />
      <span className="pcard-rank flip">{card.rank}</span>
    </div>
  )
}

type Phase = 'bet' | 'player' | 'dealer' | 'done'

const OUTCOME_TEXT: Record<BlackjackOutcome, string> = { blackjack: 'Blackjack, pays 3 to 2', win: 'You win', push: 'Push, stake returned', lose: 'Dealer wins', bust: 'Bust' }

function Blackjack() {
  const { state, actions } = useBank()
  const balance = useBalance()
  const shoe = useRef<PlayingCard[]>(newShoe())
  const [bet, setBet] = useState(10)
  const [phase, setPhase] = useState<Phase>('bet')
  const [player, setPlayer] = useState<PlayingCard[]>([])
  const [dealer, setDealer] = useState<PlayingCard[]>([])
  const [stake, setStake] = useState(0)
  const [result, setResult] = useState<{ outcome: BlackjackOutcome; payout: number } | null>(null)
  const [error, setError] = useState<string>()

  // Leaving the table while it's your turn forfeits the hand, as closing the page does.
  // Once the dealer plays, the hand finishes by itself.
  const phaseRef = useRef(phase)
  useEffect(() => {
    phaseRef.current = phase
  }, [phase])
  useEffect(() => () => void (phaseRef.current === 'player' && actions.settle('blackjack', 0, 'Hand abandoned')), [actions])

  const draw = () => {
    if (shoe.current.length < 60) shoe.current = newShoe()
    return shoe.current.pop()!
  }

  const finish = useCallback(
    (outcome: BlackjackOutcome, stakeAmount: number, p: PlayingCard[], d: PlayingCard[]) => {
      const payout = blackjackPayout(outcome, stakeAmount)
      actions.settle('blackjack', payout, `${OUTCOME_TEXT[outcome].split(',')[0]} · ${handValue(p).total} vs ${handValue(d).total}`)
      setResult({ outcome, payout })
      setPhase('done')
    },
    [actions],
  )

  const deal = () => {
    setError(undefined)
    try {
      actions.stake('blackjack', bet)
    } catch (e) {
      return setError(e instanceof DemoError ? e.message : 'Could not place bet')
    }
    const p = [draw(), draw()]
    const d = [draw(), draw()]
    setPlayer(p)
    setDealer(d)
    setStake(bet)
    setResult(null)
    if (isBlackjack(p) || isBlackjack(d)) finish(isBlackjack(p) && isBlackjack(d) ? 'push' : isBlackjack(p) ? 'blackjack' : 'lose', bet, p, d)
    else setPhase('player')
  }

  const runDealer = useCallback(
    (p: PlayingCard[], d: PlayingCard[], stakeAmount: number) => {
      setPhase('dealer')
      let hand = d
      const step = () => {
        if (dealerShouldHit(hand)) {
          hand = [...hand, shoe.current.pop() ?? newShoe()[0]]
          setDealer(hand)
          window.setTimeout(step, 550)
          return
        }
        const pt = handValue(p).total
        const dt = handValue(hand).total
        finish(dt > 21 || pt > dt ? 'win' : pt === dt ? 'push' : 'lose', stakeAmount, p, hand)
      }
      window.setTimeout(step, 550)
    },
    [finish],
  )

  const hit = () => {
    const p = [...player, draw()]
    setPlayer(p)
    const t = handValue(p).total
    if (t > 21) finish('bust', stake, p, dealer)
    else if (t === 21) runDealer(p, dealer, stake)
  }

  const double = () => {
    setError(undefined)
    try {
      actions.stake('blackjack', stake)
    } catch (e) {
      return setError(e instanceof DemoError ? e.message : 'Not enough balance to double')
    }
    const total = stake * 2
    setStake(total)
    const p = [...player, draw()]
    setPlayer(p)
    if (handValue(p).total > 21) finish('bust', total, p, dealer)
    else runDealer(p, dealer, total)
  }

  const hideHole = phase === 'player'
  const playerTotal = handValue(player)
  const dealerShown = hideHole ? handValue(dealer.slice(0, 1)) : handValue(dealer)
  const busyElsewhere = state.activeBet && state.activeBet.game !== 'blackjack'

  return (
    <div className="game">
      <div className="felt">
        <div className="hand">
          <span className="hand-label">Dealer {dealer.length > 0 && <b>{dealerShown.total}</b>}</span>
          <div className="cards">{dealer.length ? dealer.map((c, i) => <CardFace key={c.id} card={c} hidden={hideHole && i === 1} />) : <div className="pcard slot" />}</div>
        </div>
        <div className="felt-rule" style={{ visibility: result ? 'hidden' : 'visible' }}>
          Blackjack pays 3 to 2 · Dealer stands on 17
        </div>
        <div className="hand">
          <div className="cards">{player.length ? player.map((c) => <CardFace key={c.id} card={c} />) : <div className="pcard slot" />}</div>
          <span className="hand-label">
            You {player.length > 0 && <b>{playerTotal.soft && playerTotal.total < 21 ? `${playerTotal.total - 10}/${playerTotal.total}` : playerTotal.total}</b>}
            {stake > 0 && phase !== 'bet' && <em>{money(stake)} on the table</em>}
          </span>
        </div>
        {result && (
          <div className={`result ${result.payout > stake ? 'win' : result.payout === stake ? 'push' : 'lose'}`} role="status">
            <strong>{OUTCOME_TEXT[result.outcome]}</strong>
            <span>{result.payout > 0 ? `${money(result.payout)} returned` : `${money(stake)} lost`}</span>
          </div>
        )}
      </div>

      <div className="game-controls">
        {phase === 'player' ? (
          <div className="row-actions">
            <button type="button" className="btn primary" onClick={hit}>
              Hit
            </button>
            <button type="button" className="btn" onClick={() => runDealer(player, dealer, stake)}>
              Stand
            </button>
            <button type="button" className="btn" onClick={double} disabled={player.length !== 2 || balance < stake}>
              Double
            </button>
          </div>
        ) : (
          <>
            <BetPicker value={bet} onChange={setBet} disabled={phase === 'dealer'} />
            <button type="button" className="btn primary block" onClick={deal} disabled={phase === 'dealer' || bet > balance || !!busyElsewhere}>
              {phase === 'done' ? 'Deal again' : 'Deal'} · {money(bet)}
            </button>
          </>
        )}
        {error && <p className="form-error">{error}</p>}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------- Slots */

const SLOT_ICON: Record<SlotSymbol, { Icon: typeof Cherry; label: string }> = {
  cherry: { Icon: Cherry, label: 'Cherry' },
  lemon: { Icon: Citrus, label: 'Lemon' },
  bell: { Icon: Bell, label: 'Bell' },
  clover: { Icon: Clover, label: 'Clover' },
  gem: { Icon: Gem, label: 'Gem' },
  crown: { Icon: Crown, label: 'Crown' },
}

function SlotIcon({ symbol, size = 40 }: { symbol: SlotSymbol; size?: number }) {
  const { Icon, label } = SLOT_ICON[symbol]
  return <Icon className={`sym sym-${symbol}`} size={size} aria-label={label} />
}

function Slots() {
  const { actions } = useBank()
  const balance = useBalance()
  const [bet, setBet] = useState(5)
  const [reels, setReels] = useState<SlotSymbol[]>(['crown', 'crown', 'crown'])
  const [stopped, setStopped] = useState([true, true, true])
  const [result, setResult] = useState<{ mult: number; payout: number; bet: number } | null>(null)
  const [error, setError] = useState<string>()
  const spinning = stopped.some((s) => !s)
  const timers = useRef<number[]>([])
  const shuffle = useRef<number | undefined>(undefined)
  // The outcome is fixed when the spin starts. Leaving mid-spin still books it.
  const unsettled = useRef<(() => void) | null>(null)

  useEffect(
    () => () => {
      timers.current.forEach(window.clearTimeout)
      window.clearInterval(shuffle.current)
      unsettled.current?.()
    },
    [],
  )

  const spin = () => {
    setError(undefined)
    try {
      actions.stake('slots', bet)
    } catch (e) {
      return setError(e instanceof DemoError ? e.message : 'Could not place bet')
    }
    const final = [spinReel(), spinReel(), spinReel()]
    const stake = bet
    const mult = slotMultiplier(final)
    const payout = stake * mult
    const labels = final.map((s) => SLOT_ICON[s].label).join(' · ')
    const settle = () => {
      unsettled.current = null
      actions.settle('slots', payout, mult ? `${labels} · ${mult}x` : labels)
    }
    unsettled.current = settle
    timers.current = []
    setResult(null)
    setStopped([false, false, false])
    // Reels that have landed keep their symbol; only the ones still turning shuffle.
    let landed = 0
    shuffle.current = window.setInterval(() => setReels((r) => r.map((_, j) => (j < landed ? final[j] : SLOT_SYMBOLS[randomInt(SLOT_SYMBOLS.length)]))), 90)
    ;[700, 1100, 1500].forEach((ms, i) =>
      timers.current.push(
        window.setTimeout(() => {
          landed = i + 1
          setReels((r) => r.map((s, j) => (j <= i ? final[j] : s)))
          setStopped((st) => st.map((s, j) => (j <= i ? true : s)))
          if (i === 2) {
            window.clearInterval(shuffle.current)
            setReels(final)
            settle()
            setResult({ mult, payout, bet: stake })
          }
        }, ms),
      ),
    )
  }

  return (
    <div className="game">
      <div className="slot-machine">
        <div className="reels">
          {reels.map((s, i) => (
            <div key={i} className={`reel ${stopped[i] ? 'stopped' : 'spinning'} ${result && result.mult > 0 && stopped[i] ? 'hit' : ''}`}>
              <SlotIcon symbol={s} />
            </div>
          ))}
        </div>
        <div className={`result ${result ? (result.payout > result.bet ? 'win' : result.payout === result.bet ? 'push' : 'lose') : ''}`} role="status">
          {result ? (
            result.mult ? (
              <>
                <strong>{result.mult >= 10 ? 'Jackpot line' : 'Winner'}</strong>
                <span>
                  {result.mult}x · {money(result.payout)}
                </span>
              </>
            ) : (
              <>
                <strong>No win</strong>
                <span>{money(result.bet)} lost</span>
              </>
            )
          ) : (
            <span className="muted">{spinning ? 'Spinning…' : 'Three on the line to win'}</span>
          )}
        </div>
      </div>

      <div className="game-controls">
        <BetPicker value={bet} onChange={setBet} disabled={spinning} />
        <button type="button" className="btn primary block" onClick={spin} disabled={spinning || bet > balance}>
          Spin · {money(bet)}
        </button>
        {error && <p className="form-error">{error}</p>}
      </div>

      <table className="paytable">
        <caption>Paytable, multiples of your bet</caption>
        <tbody>
          {(Object.keys(SLOT_THREE) as SlotSymbol[])
            .slice()
            .reverse()
            .map((s) => (
              <tr key={s}>
                <td>
                  <SlotIcon symbol={s} size={16} />
                  <SlotIcon symbol={s} size={16} />
                  <SlotIcon symbol={s} size={16} />
                </td>
                <td className="num">{SLOT_THREE[s]}x</td>
              </tr>
            ))}
          <tr>
            <td>Any two cherries</td>
            <td className="num">{SLOT_TWO_CHERRIES}x</td>
          </tr>
          <tr>
            <td>First two reels match</td>
            <td className="num">{SLOT_PAIR}x</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/* -------------------------------------------------------------------- Roulette */

const STEP = 360 / WHEEL.length

function Wheel({ rotation, spinning }: { rotation: number; spinning: boolean }) {
  return (
    <div className="wheel-wrap">
      <span className="wheel-pointer" aria-hidden />
      <svg className="wheel" viewBox="-110 -110 220 220" style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? 'transform 4.6s cubic-bezier(0.17, 0.67, 0.12, 1)' : 'none' }} aria-hidden>
        {WHEEL.map((n, i) => {
          const a0 = ((i - 0.5) * STEP - 90) * (Math.PI / 180)
          const a1 = ((i + 0.5) * STEP - 90) * (Math.PI / 180)
          const R = 104
          const r = 70
          const d = `M${r * Math.cos(a0)},${r * Math.sin(a0)} L${R * Math.cos(a0)},${R * Math.sin(a0)} A${R},${R} 0 0 1 ${R * Math.cos(a1)},${R * Math.sin(a1)} L${r * Math.cos(a1)},${r * Math.sin(a1)} A${r},${r} 0 0 0 ${r * Math.cos(a0)},${r * Math.sin(a0)}Z`
          const mid = (i * STEP - 90) * (Math.PI / 180)
          return (
            <g key={n}>
              <path d={d} className={`pocket ${colorOf(n)}`} />
              <text x={92 * Math.cos(mid)} y={92 * Math.sin(mid)} transform={`rotate(${i * STEP} ${92 * Math.cos(mid)} ${92 * Math.sin(mid)})`} className="pocket-num">
                {n}
              </text>
            </g>
          )
        })}
        <circle r="70" className="wheel-hub-ring" />
        <circle r="44" className="wheel-hub" />
        {Array.from({ length: 8 }, (_, i) => (
          <line key={i} x1="0" y1="0" x2={40 * Math.cos((i * Math.PI) / 4)} y2={40 * Math.sin((i * Math.PI) / 4)} className="wheel-spoke" />
        ))}
      </svg>
    </div>
  )
}

/** Grid placement for the wide table (r, c) and the tall phone table (vr, vc). */
const place2 = (r: string, c: string, vr: string, vc: string) => ({ '--r': r, '--c': c, '--vr': vr, '--vc': vc }) as CSSProperties

function BetCell({ bet, bets, onPlace, className = '', children, style }: { bet: RouletteBet; bets: Partial<Record<RouletteBet, number>>; onPlace: (b: RouletteBet) => void; className?: string; children: ReactNode; style?: CSSProperties }) {
  const amount = bets[bet]
  return (
    <button type="button" className={`cell ${className}`} style={style} onClick={() => onPlace(bet)} aria-label={`Bet on ${rouletteLabel(bet)}${amount ? `, ${money(amount)} placed` : ''}`}>
      {children}
      {amount ? <span className="placed">{amount}</span> : null}
    </button>
  )
}

function Roulette() {
  const { actions } = useBank()
  const balance = useBalance()
  const [chip, setChip] = useState(5)
  const [bets, setBets] = useState<Partial<Record<RouletteBet, number>>>({})
  const [stack, setStack] = useState<{ bet: RouletteBet; amount: number }[]>([])
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [history, setHistory] = useState<number[]>([])
  const [result, setResult] = useState<{ n: number; payout: number; stake: number } | null>(null)
  const [error, setError] = useState<string>()
  const total = Object.values(bets).reduce<number>((a, b) => a + (b ?? 0), 0)

  const place = (bet: RouletteBet) => {
    if (spinning) return
    if (total + chip > balance) return setError('Not enough balance for that chip')
    setError(undefined)
    setBets((b) => ({ ...b, [bet]: (b[bet] ?? 0) + chip }))
    setStack((s) => [...s, { bet, amount: chip }])
    setResult(null)
  }
  const undo = () => {
    const last = stack.at(-1)
    if (!last) return
    setStack((s) => s.slice(0, -1))
    setBets((b) => {
      const left = (b[last.bet] ?? 0) - last.amount
      const next = { ...b }
      if (left > 0) next[last.bet] = left
      else delete next[last.bet]
      return next
    })
  }

  const spin = () => {
    setError(undefined)
    try {
      actions.stake('roulette', total)
    } catch (e) {
      return setError(e instanceof DemoError ? e.message : 'Could not place bets')
    }
    const idx = randomInt(WHEEL.length)
    const n = WHEEL[idx]
    const placed = bets
    const current = ((rotation % 360) + 360) % 360
    const target = rotation + 360 * 6 + ((360 - idx * STEP - current + 720) % 360)
    setSpinning(true)
    setResult(null)
    setRotation(target)
    window.setTimeout(() => {
      const payout = (Object.entries(placed) as [RouletteBet, number][]).reduce((sum, [bet, amt]) => sum + roulettePayout(bet, amt, n), 0)
      actions.settle('roulette', payout, `Landed on ${n} ${colorOf(n)}`)
      setResult({ n, payout, stake: total })
      setHistory((h) => [n, ...h].slice(0, 12))
      setSpinning(false)
      setBets({})
      setStack([])
    }, 4700)
  }

  const rows = [3, 2, 1]
  return (
    <div className="game">
      <div className="roulette-top">
        <Wheel rotation={rotation} spinning={spinning} />
        <div className="roulette-side">
          <div className={`result ${result ? (result.payout > result.stake ? 'win' : result.payout === result.stake ? 'push' : 'lose') : ''}`} role="status">
            {result ? (
              <>
                <span className={`ball-num ${colorOf(result.n)}`}>{result.n}</span>
                <strong>{result.payout > 0 ? `You win ${money(result.payout)}` : 'No win this time'}</strong>
                <span>Staked {money(result.stake)}</span>
              </>
            ) : (
              <span className="muted">{spinning ? 'No more bets' : 'Place chips on the table, then spin'}</span>
            )}
          </div>
          {history.length > 0 && (
            <div className="history" aria-label="Last numbers">
              {history.map((n, i) => (
                <span key={i} className={`ball-num small ${colorOf(n)}`}>
                  {n}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="table-scroll">
        <div className="roulette-board" role="group" aria-label="Roulette table">
          <BetCell bet="n0" bets={bets} onPlace={place} className="zero green" style={place2('1 / span 3', '1', '1', '1 / span 3')}>
            0
          </BetCell>
          {rows.map((r, ri) =>
            Array.from({ length: 12 }, (_, c) => {
              const n = c * 3 + r
              return (
                <BetCell key={n} bet={`n${n}`} bets={bets} onPlace={place} className={colorOf(n)} style={place2(String(ri + 1), String(c + 2), String(Math.ceil(n / 3) + 1), String(((n - 1) % 3) + 1))}>
                  {n}
                </BetCell>
              )
            }),
          )}
          {(['dozen1', 'dozen2', 'dozen3'] as const).map((d, i) => (
            <BetCell key={d} bet={d} bets={bets} onPlace={place} className="outside" style={place2('4', `${2 + i * 4} / span 4`, `${2 + i * 4} / span 4`, '4')}>
              {OUTSIDE_LABELS[d]}
            </BetCell>
          ))}
          {(['low', 'even', 'red', 'black', 'odd', 'high'] as const).map((b, i) => (
            <BetCell key={b} bet={b} bets={bets} onPlace={place} className={`outside ${b === 'red' || b === 'black' ? `swatch-${b}` : ''}`} style={place2('5', `${2 + i * 2} / span 2`, String(14 + Math.floor(i / 3)), String((i % 3) + 1))}>
              {OUTSIDE_LABELS[b]}
            </BetCell>
          ))}
        </div>
      </div>

      <div className="game-controls">
        <BetPicker value={chip} onChange={setChip} disabled={spinning} />
        <div className="row-actions">
          <button type="button" className="btn" onClick={undo} disabled={spinning || !stack.length}>
            <Undo2 size={16} /> Undo
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setBets({})
              setStack([])
            }}
            disabled={spinning || !stack.length}
          >
            <RotateCcw size={16} /> Clear
          </button>
          <button type="button" className="btn primary" onClick={spin} disabled={spinning || total === 0}>
            Spin · {money(total)}
          </button>
        </div>
        {error && <p className="form-error">{error}</p>}
        <p className="disclaimer">Single zero. Numbers pay 35 to 1, dozens 2 to 1, red, black, odd, even, low and high 1 to 1.</p>
      </div>
    </div>
  )
}

/* ----------------------------------------------------------------------- Page */

const GAMES: { value: CasinoGame; label: string }[] = [
  { value: 'blackjack', label: 'Blackjack' },
  { value: 'slots', label: 'Slots' },
  { value: 'roulette', label: 'Roulette' },
]

export default function CasinoPage() {
  const { state } = useBank()
  const balance = useBalance()
  const [params, setParams] = useSearchParams()
  const game = (GAMES.some((g) => g.value === params.get('game')) ? params.get('game') : 'blackjack') as CasinoGame
  const { label: nextPayout } = useNextUitkering()

  const rounds = useMemo(() => state.transactions.filter((t) => t.category === 'casino'), [state.transactions])
  const today = localDate()
  const todayRounds = rounds.filter((t) => localDate(new Date(t.date)) === today)
  const todayNet = todayRounds.reduce((s, t) => s + t.amount, 0)
  const roundsToday = todayRounds.length

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Casino</h1>
          <p className="muted">Play with your Euro balance</p>
        </div>
        <Segmented label="Game" value={game} onChange={(g) => setParams({ game: g }, { replace: true })} options={GAMES} />
      </header>

      <div className="stat-tiles three">
        <div className="stat-tile">
          <small>Balance</small>
          <span className="stat-value">{money(balance)}</span>
        </div>
        <div className="stat-tile">
          <small>Today’s result</small>
          <span className={`stat-value ${todayNet > 0 ? 'pos' : todayNet < 0 ? 'neg' : ''}`}>{money(todayNet, 'EUR', { sign: true })}</span>
          <span className="muted small">
            {roundsToday} round{roundsToday === 1 ? '' : 's'} played
          </span>
        </div>
        <div className="stat-tile">
          <small>Next Uitkering</small>
          <span className="stat-value">{nextPayout}</span>
          <span className="muted small">Out of money? Your daily payout tops you up</span>
        </div>
      </div>

      <div className="analytics-grid">
        <Section className="game-panel">
          {game === 'blackjack' && <Blackjack />}
          {game === 'slots' && <Slots />}
          {game === 'roulette' && <Roulette />}
        </Section>
        <Section title="Recent rounds">{rounds.length ? <TransactionList items={rounds} limit={12} /> : <p className="muted">Your results show up here</p>}</Section>
      </div>
    </div>
  )
}
