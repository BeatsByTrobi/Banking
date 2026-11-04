import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Fish as FishIcon } from 'lucide-react'
import { DemoError, DAILY_PLAYS, EMPTY_STATS, playsLeft, useBank } from '../store/BankContext'
import { localDate, money } from '../lib/format'
import { randomInt } from '../lib/casino'
import { Section, Segmented } from '../components/ui'
import { TransactionList } from '../components/Transactions'
import type { MiniGame } from '../data/types'

const rand = () => randomInt(1_000_000) / 1_000_000
const between = (a: number, b: number) => a + rand() * (b - a)

/* -------------------------------------------------------------------- Fishing */

interface Species {
  name: string
  weight: number
  value: [number, number]
  kg: [number, number]
  strength: number
  rare?: boolean
}

/** Fish of the River Varn, by how often they bite. */
const SPECIES: Species[] = [
  { name: 'Roach', weight: 40, value: [3, 7], kg: [0.1, 0.5], strength: 0.8 },
  { name: 'Perch', weight: 28, value: [6, 14], kg: [0.2, 1.2], strength: 1 },
  { name: 'Bream', weight: 15, value: [10, 18], kg: [0.8, 3], strength: 1 },
  { name: 'Pike', weight: 9, value: [18, 35], kg: [2, 9], strength: 1.35 },
  { name: 'Zander', weight: 5, value: [25, 45], kg: [1.5, 6], strength: 1.45 },
  { name: 'Eel', weight: 2.2, value: [40, 70], kg: [0.5, 3], strength: 1.7, rare: true },
  { name: 'Sturgeon', weight: 0.7, value: [80, 150], kg: [8, 40], strength: 2.1, rare: true },
  { name: 'Golden groatfish', weight: 0.1, value: [250, 250], kg: [1, 2], strength: 2.4, rare: true },
]

function pickSpecies() {
  const total = SPECIES.reduce((a, s) => a + s.weight, 0)
  let r = rand() * total
  for (const s of SPECIES) {
    r -= s.weight
    if (r <= 0) return s
  }
  return SPECIES[0]
}

type FishPhase = 'idle' | 'waiting' | 'bite' | 'reeling' | 'caught' | 'lost'

function Fishing() {
  const { state, actions } = useBank()
  const [phase, setPhase] = useState<FishPhase>('idle')
  const [tension, setTension] = useState(0)
  const [progress, setProgress] = useState(0)
  const [message, setMessage] = useState('Cast your line into the Varn')
  const [catchInfo, setCatchInfo] = useState<{ name: string; kg: number; value: number; rare: boolean } | null>(null)
  const [error, setError] = useState<string>()
  const holding = useRef(false)
  const fish = useRef<Species | null>(null)
  const timers = useRef<number[]>([])
  const left = playsLeft(state, 'fishing')

  const clear = () => {
    timers.current.forEach(window.clearTimeout)
    timers.current = []
  }
  useEffect(() => clear, [])

  const cast = () => {
    setError(undefined)
    try {
      actions.startPlay('fishing')
    } catch (e) {
      return setError(e instanceof DemoError ? e.message : 'Can’t cast right now')
    }
    clear()
    setCatchInfo(null)
    setPhase('waiting')
    setMessage('Waiting for a bite…')
    timers.current.push(
      window.setTimeout(() => {
        setPhase('bite')
        setMessage('Something’s biting. Strike now!')
        timers.current.push(
          window.setTimeout(() => {
            setPhase((p) => {
              if (p !== 'bite') return p
              setMessage('Too slow. It spat the hook out')
              return 'lost'
            })
          }, 1100),
        )
      }, between(1500, 5000)),
    )
  }

  const strike = () => {
    if (phase === 'waiting') {
      clear()
      setPhase('lost')
      setMessage('You struck too early and spooked the fish')
      return
    }
    if (phase !== 'bite') return
    clear()
    fish.current = pickSpecies()
    setTension(0.3)
    setProgress(0.1)
    setPhase('reeling')
    setMessage('Hold to reel in. Let go before the line snaps')
  }

  // Reeling: holding raises tension and progress; the fish fights back in surges.
  useEffect(() => {
    if (phase !== 'reeling') return
    let raf = 0
    let last = performance.now()
    let t = 0.3
    let p = 0.1
    let nextSurge = last + between(600, 1400)
    const strength = fish.current!.strength
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (holding.current) {
        t += dt * 0.55 * strength
        p += dt * (t < 0.85 ? 0.32 : 0.12) / Math.sqrt(strength)
      } else {
        t -= dt * 0.7
        p -= dt * 0.06 * strength
      }
      if (now > nextSurge) {
        t += 0.12 * strength
        nextSurge = now + between(700, 1500) / strength
      }
      t = Math.max(0, t)
      p = Math.max(0, p)
      setTension(t)
      setProgress(p)
      if (t >= 1) {
        setPhase('lost')
        setMessage('Snap! The line broke')
        return
      }
      if (p >= 1) {
        const f = fish.current!
        const value = Math.round(between(f.value[0], f.value[1]) * 100) / 100
        const kg = between(f.kg[0], f.kg[1])
        actions.landFish({ name: f.name, value, rare: !!f.rare, weight: kg })
        setCatchInfo({ name: f.name, kg, value, rare: !!f.rare })
        setPhase('caught')
        setMessage(f.rare ? `A rare ${f.name.toLowerCase()}!` : `You caught a ${f.name.toLowerCase()}`)
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase, actions])

  // Space bar: cast, strike, or hold to reel.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      e.preventDefault()
      if (phase === 'reeling') holding.current = true
      else if (phase === 'bite' || phase === 'waiting') strike()
      else if (!e.repeat && left > 0) cast()
    }
    const up = (e: KeyboardEvent) => e.code === 'Space' && (holding.current = false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  })

  const hold = (on: boolean) => () => (holding.current = on)

  return (
    <div className="game">
      <div className={`river ${phase}`}>
        <div className="river-water" aria-hidden />
        <div className="bobber-wrap" aria-hidden>
          {(phase === 'waiting' || phase === 'bite' || phase === 'reeling') && <span className={`bobber ${phase === 'bite' ? 'dip' : ''}`} />}
        </div>
        <p className="river-msg" role="status">
          {message}
        </p>
        {catchInfo && (
          <div className={`catch ${catchInfo.rare ? 'rare' : ''}`}>
            <FishIcon size={24} />
            <strong>{catchInfo.name}</strong>
            <span>
              {catchInfo.kg.toFixed(1)} kg · sold for {money(catchInfo.value)}
            </span>
          </div>
        )}
      </div>

      {phase === 'reeling' && (
        <div className="meters">
          <div className="meter">
            <span>Line tension</span>
            <div className="meter-track danger-zone">
              <span style={{ transform: `scaleX(${Math.min(1, tension)})` }} className={tension > 0.85 ? 'hot' : ''} />
            </div>
          </div>
          <div className="meter">
            <span>Reeled in</span>
            <div className="meter-track">
              <span style={{ transform: `scaleX(${Math.min(1, progress)})` }} />
            </div>
          </div>
        </div>
      )}

      <div className="game-controls">
        {phase === 'reeling' ? (
          <button
            type="button"
            className="btn primary block hold-btn"
            onPointerDown={hold(true)}
            onPointerUp={hold(false)}
            onPointerLeave={hold(false)}
            onPointerCancel={hold(false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            Hold to reel
          </button>
        ) : phase === 'waiting' || phase === 'bite' ? (
          <button type="button" className={`btn block ${phase === 'bite' ? 'primary' : ''}`} onClick={strike}>
            Strike
          </button>
        ) : (
          <button type="button" className="btn primary block" onClick={cast} disabled={left <= 0}>
            {phase === 'idle' ? 'Cast your line' : 'Cast again'}
          </button>
        )}
        <p className="muted small center">
          {left} of {DAILY_PLAYS.fishing} casts left today · Space bar works too
        </p>
        {error && <p className="form-error">{error}</p>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------- Shooting range */

const ROUND_MS = 30_000
interface Target {
  id: number
  x: number
  y: number
  size: number
  born: number
  life: number
}

const RANGE_MAX_PAYOUT = 60

/** €1 a point plus a bonus at 20 and 35, capped so the range can't outpay the questline. */
export function rangePayout(score: number) {
  return Math.min(RANGE_MAX_PAYOUT, score + (score >= 35 ? 15 : score >= 20 ? 5 : 0))
}

function Range() {
  const { state, actions } = useBank()
  const [running, setRunning] = useState(false)
  const [targets, setTargets] = useState<Target[]>([])
  const [score, setScore] = useState(0)
  const [shots, setShots] = useState({ fired: 0, hit: 0 })
  const [remaining, setRemaining] = useState(ROUND_MS)
  const [result, setResult] = useState<{ score: number; payout: number; accuracy: number } | null>(null)
  const [hits, setHits] = useState<{ id: number; x: number; y: number; pts: number }[]>([])
  const [error, setError] = useState<string>()
  const startedAt = useRef(0)
  const nextId = useRef(1)
  const scoreRef = useRef(0)
  const shotsRef = useRef({ fired: 0, hit: 0 })
  const left = playsLeft(state, 'range')

  const finish = useCallback(() => {
    setRunning(false)
    setTargets([])
    const s = scoreRef.current
    const payout = rangePayout(s)
    const accuracy = shotsRef.current.fired ? shotsRef.current.hit / shotsRef.current.fired : 0
    actions.finishRange(s, payout)
    setResult({ score: s, payout, accuracy })
  }, [actions])

  useEffect(() => {
    if (!running) return
    let spawnAt = performance.now() + 400
    const t = window.setInterval(() => {
      const now = performance.now()
      const elapsed = now - startedAt.current
      setRemaining(Math.max(0, ROUND_MS - elapsed))
      if (elapsed >= ROUND_MS) {
        window.clearInterval(t)
        finish()
        return
      }
      const pace = elapsed / ROUND_MS // targets get smaller and quicker
      // Decide on a new target out here: state updaters must stay pure (React may run them twice).
      let spawn: Target | null = null
      if (now >= spawnAt) {
        spawn = { id: nextId.current++, x: between(8, 92), y: between(12, 88), size: 72 - pace * 28, born: now, life: 1700 - pace * 700 }
        spawnAt = now + between(450, 850) - pace * 200
      }
      setTargets((ts) => {
        const alive = ts.filter((x) => now - x.born < x.life)
        return spawn && alive.length < 3 ? [...alive, spawn] : alive
      })
    }, 40)
    return () => window.clearInterval(t)
  }, [running, finish])

  const start = () => {
    setError(undefined)
    try {
      actions.startPlay('range')
    } catch (e) {
      return setError(e instanceof DemoError ? e.message : 'The range is closed')
    }
    scoreRef.current = 0
    shotsRef.current = { fired: 0, hit: 0 }
    setScore(0)
    setShots({ fired: 0, hit: 0 })
    setResult(null)
    setHits([])
    setTargets([])
    setRemaining(ROUND_MS)
    startedAt.current = performance.now()
    setRunning(true)
  }

  const fire = (e: PointerEvent<HTMLDivElement>) => {
    if (!running) return
    const box = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - box.left
    const py = e.clientY - box.top
    let pts = 0
    let hitId = -1
    for (const t of targets) {
      const d = Math.hypot(px - (t.x / 100) * box.width, py - (t.y / 100) * box.height) / (t.size / 2)
      if (d <= 1) {
        const p = d <= 0.33 ? 3 : d <= 0.66 ? 2 : 1
        if (p > pts) {
          pts = p
          hitId = t.id
        }
      }
    }
    shotsRef.current = { fired: shotsRef.current.fired + 1, hit: shotsRef.current.hit + (pts ? 1 : 0) }
    setShots(shotsRef.current)
    if (pts) {
      scoreRef.current += pts
      setScore(scoreRef.current)
      setTargets((ts) => ts.filter((t) => t.id !== hitId))
      const id = nextId.current++
      setHits((h) => [...h.slice(-6), { id, x: (px / box.width) * 100, y: (py / box.height) * 100, pts }])
    }
  }

  return (
    <div className="game">
      <div className="range-hud">
        <span>
          Score <strong className="mono">{score}</strong>
        </span>
        <span>
          Accuracy <strong className="mono">{shots.fired ? Math.round((shots.hit / shots.fired) * 100) : 0}%</strong>
        </span>
        <span>
          Time <strong className="mono">{(remaining / 1000).toFixed(1)}s</strong>
        </span>
      </div>
      <div className={`range ${running ? 'live' : ''}`} onPointerDown={fire} role="application" aria-label="Shooting range">
        {targets.map((t) => (
          <svg key={t.id} className="target" viewBox="-50 -50 100 100" style={{ left: `${t.x}%`, top: `${t.y}%`, width: t.size, height: t.size }} aria-hidden>
            <circle r="49" className="ring-1" />
            <circle r="33" className="ring-2" />
            <circle r="16" className="ring-3" />
          </svg>
        ))}
        {hits.map((h) => (
          <span key={h.id} className="hit-pop" style={{ left: `${h.x}%`, top: `${h.y}%` }}>
            +{h.pts}
          </span>
        ))}
        {!running && (
          <div className="range-overlay">
            {result ? (
              <>
                <strong>{result.score} points</strong>
                <span>
                  {Math.round(result.accuracy * 100)}% accuracy · paid {money(result.payout)}
                </span>
              </>
            ) : (
              <>
                <strong>30 seconds. Hit what you can.</strong>
                <span>Bullseye 3 · middle 2 · edge 1 · €1 a point, bonus at 20 and 35, up to €60 a round</span>
              </>
            )}
          </div>
        )}
      </div>
      <div className="game-controls">
        <button type="button" className="btn primary block" onClick={start} disabled={running || left <= 0}>
          {running ? 'Round in progress' : result ? 'Another round' : 'Start a round'}
        </button>
        <p className="muted small center">
          {left} of {DAILY_PLAYS.range} rounds left today
        </p>
        {error && <p className="form-error">{error}</p>}
      </div>
    </div>
  )
}

/* ----------------------------------------------------------------------- Page */

const GAMES: { value: MiniGame; label: string }[] = [
  { value: 'fishing', label: 'Fishing' },
  { value: 'range', label: 'Shooting range' },
]

export default function GamesPage() {
  const { state } = useBank()
  const [params, setParams] = useSearchParams()
  const game = (params.get('game') === 'range' ? 'range' : 'fishing') as MiniGame
  const stats = { ...EMPTY_STATS, ...state.stats }
  const today = localDate()
  const rounds = state.transactions.filter((t) => t.category === 'games')
  const earnedToday = rounds.filter((t) => localDate(new Date(t.date)) === today).reduce((a, t) => a + t.amount, 0)

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Games</h1>
          <p className="muted">
            Earn honest money on the river and at the range. Your quests want you here too: <Link to="/quests">open the journal</Link>
          </p>
        </div>
        <Segmented label="Game" value={game} onChange={(g) => setParams({ game: g }, { replace: true })} options={GAMES} />
      </header>

      <div className="stat-tiles three">
        <div className="stat-tile">
          <small>Earned today</small>
          <span className="stat-value">{money(earnedToday)}</span>
        </div>
        <div className="stat-tile">
          <small>{game === 'fishing' ? 'Fish caught' : 'Best score'}</small>
          <span className="stat-value">{game === 'fishing' ? stats.fish : stats.bestRange}</span>
          <span className="muted small">{game === 'fishing' ? `best catch ${money(stats.bestFish)}` : `${stats.rangeRuns} round${stats.rangeRuns === 1 ? '' : 's'} played`}</span>
        </div>
        <div className="stat-tile">
          <small>Plays left today</small>
          <span className="stat-value">{playsLeft(state, game)}</span>
          <span className="muted small">resets at midnight</span>
        </div>
      </div>

      <div className="analytics-grid">
        <Section className="game-panel">{game === 'fishing' ? <Fishing /> : <Range />}</Section>
        <Section title="Recent earnings">{rounds.length ? <TransactionList items={rounds} limit={10} /> : <p className="muted">Your catches and scores show up here</p>}</Section>
      </div>
    </div>
  )
}
