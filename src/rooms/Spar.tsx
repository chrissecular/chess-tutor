import { Chess } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Board, type BoardHandle, type BoardMove, type Tone } from '../components/board/Board'
import { Choice, Fit, HealthBars, Slam, useSlam } from '../components/ui'
import type { Opening, OpeningLine } from '../data/openings'
import { weigh } from '../lib/judge'
import { sound } from '../lib/sound'
import { parseUci, toSan } from '../lib/tactics'
import type { Color } from '../lib/types'
import { THRESHOLD, winChance } from '../lib/winChance'
import { liveEngine, useStore } from '../store'

/** Rough strength per level. Low skill plus shallow search keeps it beatable. */
const LEVELS = [
  { name: 'Gentle', rating: 500, skill: 0, depth: 1 },
  { name: 'Club', rating: 1000, skill: 3, depth: 4 },
  { name: 'Tough', rating: 1500, skill: 8, depth: 7 },
  { name: 'Brutal', rating: 2200, skill: 20, depth: 12 },
]

interface Turn {
  fen: string
  last: { from: string; to: string } | null
  /** Your win chance here, once the engine has looked. */
  chance?: number
}

interface Slip {
  fen: string
  san: string
  best: string
  drop: number
}

/** Play the position on against the engine, with every slip called out as it happens. */
export function Spar({ opening, line, onQuit }: { opening: Opening; line: OpeningLine; onQuit: () => void }) {
  const { profile, games } = useStore()
  const you = opening.side
  const mine = games[0] && (games[0].me === 'w' ? games[0].white : games[0].black).rating
  const [level, setLevel] = useState(() => {
    const at = LEVELS.findLastIndex((l) => (mine ?? 800) >= l.rating - 250)
    return Math.max(0, at)
  })
  const start = useMemo(() => {
    const chess = new Chess()
    for (const m of line.moves) chess.move(m.san)
    return chess.fen()
  }, [line])

  const [history, setHistory] = useState<Turn[]>([{ fen: start, last: null }])
  const [opened, setOpened] = useState(50)
  const [chance, setChance] = useState(50)
  const [slip, setSlip] = useState<Slip | null>(null)
  const [tone, setTone] = useState<Tone>('plain')
  const board = useRef<BoardHandle>(null)
  /** Cancels the check on your last move, so a late engine answer can't scold you for one you've undone. */
  const checking = useRef<AbortController>(null)
  useEffect(() => () => checking.current?.abort(), [])
  const { message, hit } = useSlam()

  const here = history.at(-1)!
  const chess = useMemo(() => new Chess(here.fen), [here.fen])
  const yourTurn = chess.turn() === you
  // Counters restart with the FEN, so repetition is tracked from the history instead.
  const repeated = history.filter((h) => sameSpot(h.fen, here.fen)).length >= 3
  const over = chess.isGameOver() || repeated

  // Where the line leaves you, before anyone moves.
  useEffect(() => {
    const abort = new AbortController()
    liveEngine()
      .search(start, { depth: 12, signal: abort.signal })
      .then(({ lines }) => {
        const c = winChance(lines[0].score)
        const yours = start.split(' ')[1] === you ? c : 100 - c
        setOpened(yours)
        setChance(yours)
      })
      .catch(() => {})
    return () => abort.abort()
  }, [start, you])

  useEffect(() => {
    if (!over) return
    const won = chess.isCheckmate() && chess.turn() !== you
    const lost = chess.isCheckmate() && chess.turn() === you
    hit({ text: won ? 'Checkmate' : lost ? 'Mated' : 'Draw', sub: won ? 'You win' : undefined, tone: won ? 'good' : lost ? 'blunder' : 'yellow' }, 2200)
    if (won) sound.win()
    else if (lost) sound.blunder()
  }, [over, chess, hit, you])

  // The engine's turn. Cancelled if you take back or leave.
  useEffect(() => {
    if (yourTurn || over) return
    const abort = new AbortController()
    const { skill, depth } = LEVELS[level]
    const wait = new Promise((r) => setTimeout(r, 420))
    Promise.all([liveEngine().search(here.fen, { depth, skill, signal: abort.signal }), wait])
      .then(([{ best }]) => {
        if (abort.signal.aborted || !best) return
        const next = new Chess(here.fen)
        const m = next.move(parseUci(best))
        setTone('plain')
        setHistory((h) => [...h, { fen: next.fen(), last: { from: m.from, to: m.to } }])
      })
      .catch(() => {})
    return () => abort.abort()
  }, [here.fen, yourTurn, over, level])

  const play = async (m: BoardMove) => {
    const from = here.fen
    const next = new Chess(from)
    const moved = next.move(m)
    setSlip(null)
    setHistory((h) => [...h, { fen: next.fen(), last: m }])
    checking.current = new AbortController()
    const verdict = await weigh(from, next, liveEngine(), checking.current.signal)
    if (!verdict) return
    const { was, now, best } = verdict
    setChance(now)
    // Kept, so taking the move back puts the bar back too.
    setHistory((h) => h.map((turn) => (turn.fen === from ? { ...turn, chance: was } : turn)))
    const drop = was - now
    if (drop >= THRESHOLD.mistake && best !== moved.from + moved.to + (moved.promotion ?? '')) {
      const cls = drop >= THRESHOLD.blunder ? 'blunder' : 'mistake'
      setTone(cls)
      setSlip({ fen: from, san: moved.san, best: toSan(from, [best!])[0], drop })
      hit({ text: cls === 'blunder' ? 'Blunder' : 'Mistake', sub: `You lose ${drop.toFixed(0)} points`, tone: cls })
      board.current?.shake()
      sound.blunder()
    }
  }

  const takeBack = () => {
    const at = history.findLastIndex((h, i) => i < history.length - 1 && h.fen.split(' ')[1] === you)
    if (at < 0) return
    checking.current?.abort()
    setSlip(null)
    setTone('plain')
    setChance(history[at].chance ?? chance)
    setHistory(history.slice(0, at + 1))
  }

  const rival: Color = you === 'w' ? 'b' : 'w'
  return (
    <div className="lesson-grid spar">
      <div className="spar-stage">
        <HealthBars
          left={{ name: profile?.username ?? 'You', rating: mine ?? 0, chance, you: !!profile }}
          right={{ name: 'Stockfish', rating: LEVELS[level].rating, chance: 100 - chance }}
          round={here.fen.split(' ')[5]}
        />
        <div className="stage-board">
          <Board
            ref={board}
            fen={here.fen}
            orientation={you}
            lastMove={here.last}
            tone={tone}
            play={over ? null : you}
            onMove={(m) => void play(m)}
            label={`Sparring from the ${opening.name}. You are ${you === 'w' ? 'White' : 'Black'}, Stockfish is ${rival === 'w' ? 'White' : 'Black'}.`}
          />
          <Slam message={message} />
        </div>
      </div>
      <div className="lesson-side">
        <Choice
          label="Opponent strength"
          value={LEVELS[level].name}
          options={LEVELS.map((l) => ({ value: l.name, label: l.name }))}
          onChange={(name) => setLevel(LEVELS.findIndex((l) => l.name === name))}
        />
        <Fit className="note">
          <section aria-live="polite">
          {slip ? (
            <>
              <h2 className="display san">Play {slip.best}</h2>
              <p>
                {slip.san} cost you {slip.drop.toFixed(0)} points of win chance. {slip.best} was the move. Take it back and try again, or fight
                on.
              </p>
            </>
          ) : (
            <>
              <h2 className="display">{over ? 'That’s the game' : yourTurn ? 'Your move' : 'Thinking'}</h2>
              <p>{over ? 'Start again from the end of the line, or go back and drill it.' : opening.plans[2]}</p>
            </>
          )}
          <div className="note-actions">
            {over ? (
              <button type="button" className="btn yellow" onClick={() => (checking.current?.abort(), setHistory([{ fen: start, last: null }]), setChance(opened), setSlip(null), setTone('plain'))}>
                Start again
              </button>
            ) : (
              <button type="button" className="btn yellow" onClick={takeBack} disabled={history.length < 2}>
                Take it back
              </button>
            )}
            <button type="button" className="btn ghost" onClick={onQuit}>
              Back to the drill
            </button>
          </div>
          </section>
        </Fit>
      </div>
    </div>
  )
}

const sameSpot = (a: string, b: string) => a.split(' ', 4).join() === b.split(' ', 4).join()
