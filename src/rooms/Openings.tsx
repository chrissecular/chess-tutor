import { Chess } from 'chess.js'
import { AnimatePresence, motion } from 'motion/react'
import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Board } from '../components/board/Board'
import { Piece } from '../components/board/Piece'
import { Safe } from '../components/Safe'
import { Fit, Pips, Punch } from '../components/ui'
import { OPENINGS, type Opening } from '../data/openings'
import { score, type Tally } from '../lib/insights'
import { sound } from '../lib/sound'
import type { Game } from '../lib/types'
import { href, type Route } from '../router'
import { useStore } from '../store'
import { useTraining } from '../training'
import './openings.css'

const Mascot = lazy(() => import('../components/three/Mascot'))

export default function Openings(_: { route: Route }) {
  const games = useStore((s) => s.games)
  const [picked, setPicked] = useState<Opening>(() => suggest(games))
  const drills = useTraining((s) => s.drills)

  const pick = (o: Opening) => {
    if (o.id === picked.id) return
    sound.tick()
    setPicked(o)
  }

  return (
    <div className="room openings">
      <h1 className="sr">Openings</h1>
      <div className="roster">
        {(['w', 'b'] as const).map((side) => (
          <section key={side} aria-label={side === 'w' ? 'Openings for White' : 'Openings for Black'}>
            <h2 className="display">{side === 'w' ? 'Play as White' : 'Play as Black'}</h2>
            <ul>
              {OPENINGS.filter((o) => o.side === side).map((o) => {
                const done = o.lines.filter((l) => drills[`${o.id}/${l.id}`]).length
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      className="fighter"
                      aria-pressed={o.id === picked.id}
                      onClick={() => pick(o)}
                      onPointerEnter={(e) => e.pointerType === 'mouse' && pick(o)}
                      onFocus={() => pick(o)}
                    >
                      <i>
                        <Piece kind={o.mascot} color={o.side} />
                      </i>
                      <span>{o.name}</span>
                      <b role="img" aria-label={`${done} of ${o.lines.length} lines mastered`}>
                        {o.lines.map((l, i) => (
                          <u key={l.id} data-on={i < done || undefined} />
                        ))}
                      </b>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      <Profile opening={picked} games={games} />
    </div>
  )
}

/** Opens on the lesson that would help most: the taught opening you play often and score worst with. */
function suggest(games: Game[]): Opening {
  const ranked = OPENINGS.map((o) => ({ o, t: yourRecord(o, games) }))
    .filter(({ t }) => t.games >= 3)
    .toSorted((a, b) => (100 - score(b.t)) * b.t.games - (100 - score(a.t)) * a.t.games)
  return ranked[0]?.o ?? OPENINGS[0]
}

function yourRecord(o: Opening, games: Game[]): Tally {
  const t: Tally = { games: 0, win: 0, draw: 0, loss: 0 }
  for (const g of games) {
    if (g.me !== o.side || !g.opening || !o.match.test(g.opening)) continue
    t.games++
    t[g.outcome]++
  }
  return t
}

function Profile({ opening, games }: { opening: Opening; games: Game[] }) {
  const record = useMemo(() => yourRecord(opening, games), [opening, games])
  const letters = Math.max(...opening.name.split(/\s|(?<=-)/).map((word) => word.length))
  return (
    <section className="profile" aria-live="polite" style={{ '--letters': letters } as CSSProperties}>
      <div className="mascot">
        <Safe quiet>
          <Suspense fallback={null}>
            <Mascot kind={opening.mascot} color={opening.side} id={opening.id} />
          </Suspense>
        </Safe>
      </div>
      <Fit className="profile-words" key={opening.id}>
        <div className="profile-head">
          <Punch as="h2" width={62}>
            {opening.name}
          </Punch>
          <p className="tagline">{opening.tagline}</p>
        </div>
        <p>{opening.pitch}</p>
        <div className="stats">
          <Pips label="Attack" value={opening.stats.attack} />
          <Pips label="Safety" value={opening.stats.safety} />
          <Pips label="Homework" value={opening.stats.homework} />
        </div>
        {record.games > 0 && (
          <p className="yours">
            You’ve had this in <strong>{record.games}</strong> {record.games === 1 ? 'game' : 'games'} and scored{' '}
            <strong>{score(record).toFixed(0)}%</strong>.
          </p>
        )}
        <a className="btn yellow" href={href.opening(opening.id)}>
          Train this
        </a>
      </Fit>
      <Demo opening={opening} />
    </section>
  )
}

/** The main line playing itself, so you can see the shape before you commit. */
function Demo({ opening }: { opening: Opening }) {
  const shots = useMemo(() => {
    const chess = new Chess()
    return [
      { fen: chess.fen(), last: null as { from: string; to: string } | null },
      ...opening.lines[0].moves.map(({ san }) => {
        const m = chess.move(san)
        return { fen: chess.fen(), last: { from: m.from as string, to: m.to as string } }
      }),
    ]
  }, [opening])
  const [state, setState] = useState({ id: opening.id, at: 0 })
  const at = state.id === opening.id ? state.at : 0
  useEffect(() => {
    const timer = setTimeout(
      () => !document.hidden && setState({ id: opening.id, at: (at + 1) % shots.length }),
      at === shots.length - 1 ? 2600 : at === 0 ? 900 : 700,
    )
    return () => clearTimeout(timer)
  }, [at, opening.id, shots.length])
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={opening.id}
        className="demo"
        initial={{ opacity: 0, x: 60 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, transition: { duration: 0.08 } }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      >
        <Board
          fen={shots[at].fen}
          lastMove={shots[at].last}
          orientation={opening.side}
          silent
          label={`The main line of the ${opening.name}, playing on a loop`}
        />
      </motion.div>
    </AnimatePresence>
  )
}
