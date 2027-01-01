import { Chess } from 'chess.js'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Board, type Arrow, type BoardHandle, type BoardMove, type Tone } from '../components/board/Board'
import { Piece } from '../components/board/Piece'
import { RESULT, Tape } from '../components/Tape'
import { Fit, HealthBars, Notice, Slam, useSlam } from '../components/ui'
import { WinGraph } from '../components/WinGraph'
import { howLabel } from '../lib/chesscom'
import { explain, isBad } from '../lib/explain'
import { GRADE, gradesOf, type Grade } from '../lib/grade'
import { timeControlLabel } from '../lib/pgn'
import { sound } from '../lib/sound'
import { parseUci, toSan } from '../lib/tactics'
import type { Analysis, Game, MoveReview } from '../lib/types'
import { winChance } from '../lib/winChance'
import { lastHold } from '../lib/won'
import { href, replace, type Route } from '../router'
import { liveEngine, useStore } from '../store'
import { useWorkout, WorkoutCard } from './Workout'
import './review.css'

export default function Review({ route }: { route: Route }) {
  const { games, analyses, profile, loading } = useStore(
    useShallow((s) => ({ games: s.library, analyses: s.analyses, profile: s.profile, loading: s.loading })),
  )
  const game = games.find((g) => g.id === route.id)
  const analysis = route.id ? analyses.get(route.id) : undefined
  const [splash, setSplash] = useState(true)

  // Games checked before they had stats, or by the background check, still need their best moves looked at.
  const ungraded = !!analysis && !analysis.others
  useEffect(() => {
    if (!ungraded) return
    const abort = new AbortController()
    useStore.getState().gradeNow(route.id!, abort.signal).catch(() => {})
    return () => abort.abort()
  }, [ungraded, route.id])

  if (!game) {
    return (
      <div className="room">
        {profile && loading !== 'idle' ? null : (
          <Notice title="Can’t find that game" action={<a className="btn yellow" href={href.games}>See your games</a>}>
            It isn’t among the games loaded in this browser.
          </Notice>
        )}
      </div>
    )
  }
  return (
    <>
      <AnimatePresence>
        {(splash || !analysis) && <Versus key="vs" game={game} ready={!!analysis} onDone={() => setSplash(false)} />}
      </AnimatePresence>
      {analysis && <Fight key={game.id} game={game} analysis={analysis} start={route.sub ? +route.sub : null} today={route.today} />}
    </>
  )
}

/** The face-off. It covers the wait while an unchecked game is analysed. */
function Versus({ game, ready, onDone }: { game: Game; ready: boolean; onDone: () => void }) {
  const [progress, setProgress] = useState(0)
  const [failed, setFailed] = useState(false)
  const engineDown = useStore((s) => s.engineDown)
  useEffect(() => {
    if (ready) {
      const timer = setTimeout(onDone, 1150)
      return () => clearTimeout(timer)
    }
    const abort = new AbortController()
    useStore
      .getState()
      .analyseNow(game.id, setProgress, abort.signal)
      .catch(() => !abort.signal.aborted && setFailed(true))
    return () => abort.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, game.id])

  const sides = (['w', 'b'] as const).map((c) => ({ c, ...(c === 'w' ? game.white : game.black), you: game.me === c }))
  const [me, rival] = game.me === 'w' ? sides : sides.toReversed()
  return (
    <motion.div className="versus-splash" onClick={() => ready && onDone()} exit={{ opacity: 0, transition: { duration: 0.18 } }}>
      {[me, rival].map((s, i) => (
        <motion.div
          key={s.c}
          className="corner-card"
          data-side={i ? 'right' : 'left'}
          initial={{ x: i ? '105%' : '-105%' }}
          animate={{ x: 0 }}
          exit={{ x: i ? '105%' : '-105%', transition: { duration: 0.25, ease: 'easeIn' } }}
          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="corner-piece">
            <Piece kind="k" color={s.c} />
          </div>
          <strong className="display">{s.name}</strong>
          <span>{s.rating}</span>
        </motion.div>
      ))}
      <motion.div
        className="vs display"
        initial={{ scale: 5, opacity: 0, rotate: 20 }}
        animate={{ scale: 1, opacity: 1, rotate: -6 }}
        exit={{ scale: 3, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 22, delay: 0.28 }}
      >
        VS
      </motion.div>
      {!ready && (
        <div className="vs-progress" role="status">
          {failed ? (
            <>
              This game couldn’t be analysed. <a href={href.games}>Pick another one</a>
            </>
          ) : (
            <>
              <i style={{ transform: `scaleX(${progress})` }} />
              <span>{engineDown ? 'Waiting for the chess engine' : `Checking every move, ${Math.round(progress * 100)}%`}</span>
            </>
          )}
        </div>
      )}
    </motion.div>
  )
}

interface Shot {
  fen: string
  last: { from: string; to: string } | null
}
/** Off the game's path: either a line being shown to you, or moves you're trying. */
interface Detour {
  title: string
  shots: Shot[]
  at: number
  auto: boolean
  /** What a played-out line is showing. */
  about?: string
  /** Your win chance here. For your own experiments it arrives once the engine has looked. */
  chance?: number
  best?: string
  bestSan?: string
}

function Fight({ game, analysis, start, today }: { game: Game; analysis: Analysis; start: number | null; today?: boolean }) {
  const { moves, curve } = analysis
  const grades = gradesOf(analysis)
  /** The stats open first, unless you came for one particular move. */
  const [stats, setStats] = useState(start === null)
  const last = moves.length
  const [ply, setPly] = useState(Math.min(Math.max(0, start || 0), last))
  const [playing, setPlaying] = useState(false)
  const [detour, setDetour] = useState<Detour | null>(null)
  const board = useRef<BoardHandle>(null)
  const { message, hit } = useSlam()
  const workout = useWorkout(game, board, hit)
  const { start: ask, close: stopAsking, wants } = workout

  const fens = useMemo(() => {
    const chess = new Chess()
    return [chess.fen(), ...moves.map((m) => (chess.move(m.san), chess.fen()))]
  }, [moves])

  const move = ply > 0 ? moves[ply - 1] : null
  const mine = (i: number) => (game.me === 'w' ? curve[i] : 100 - curve[i])
  const rival = game.me === 'w' ? game.black : game.white
  const you = game.me === 'w' ? game.white : game.black

  const seek = useCallback(
    (next: number, loud = true) => {
      const to = Math.min(last, Math.max(0, next))
      setDetour(null)
      stopAsking()
      setStats(false)
      setPly(to)
      replace(today ? href.round(href.game(game.id, to)) : href.game(game.id, to))
      const arrived = moves[to - 1]
      if (!loud || !arrived) return
      const mineToo = arrived.color === game.me
      if (to === last && fens[to] && new Chess(fens[to]).isCheckmate()) {
        hit({ text: 'Checkmate', sub: game.outcome === 'win' ? 'You win' : 'You lose', tone: game.outcome === 'win' ? 'good' : 'blunder' }, 1500)
        board.current?.shake(1.3)
        if (game.outcome === 'win') sound.win()
        else sound.blunder()
      } else if (arrived.cls === 'blunder' || arrived.cls === 'mistake') {
        const grade = grades[to - 1]
        const text = GRADE[grade].label
        const sub = `${mineToo ? 'You lose' : `${rival.name} loses`} ${arrived.drop.toFixed(0)} points`
        hit({ text, sub, tone: !mineToo ? 'yellow' : grade === 'miss' ? 'miss' : arrived.cls })
        board.current?.shake(arrived.cls === 'blunder' ? 1.2 : 0.7)
        if (mineToo) sound.blunder()
      }
    },
    [fens, game, grades, hit, last, moves, rival.name, stopAsking, today],
  )

  /** Moving forward through the game. Your own blunders stop it, and you get to find the better move. */
  const forward = useCallback(
    (to: number) => {
      seek(to)
      if (!wants(moves[to - 1])) return
      setPlaying(false)
      ask(moves[to - 1], moves[to - 2] ?? null)
    },
    [seek, wants, ask, moves],
  )
  const watch = () => {
    if (ply >= last) seek(0, false)
    else if (workout.state) forward(ply + 1)
    setStats(false)
    setPlaying(true)
  }
  const openStats = () => {
    setPlaying(false)
    seek(0, false)
    setStats(true)
    if (!today) replace(href.game(game.id))
  }

  const myMistakes = useMemo(
    () => moves.filter((m) => m.color === game.me && (m.cls === 'mistake' || m.cls === 'blunder')).map((m) => m.ply + 1),
    [moves, game.me],
  )
  const nextMistake = myMistakes.find((p) => p > ply) ?? myMistakes[0]

  // Autoplay lingers on the moments that mattered.
  useEffect(() => {
    if (!playing) return
    if (ply >= last) return setPlaying(false)
    const here = moves[ply - 1]
    const heavy = here && (here.cls === 'blunder' || here.cls === 'mistake')
    const timer = setTimeout(() => forward(ply + 1), heavy ? (here.color === game.me ? 2600 : 1500) : 620)
    return () => clearTimeout(timer)
  }, [playing, ply, last, moves, game.me, forward])

  // A shown line walks itself forward.
  useEffect(() => {
    if (!detour?.auto || detour.at >= detour.shots.length - 1) return
    const timer = setTimeout(() => setDetour((d) => d && { ...d, at: d.at + 1 }), detour.at === 0 ? 450 : 1000)
    return () => clearTimeout(timer)
  }, [detour])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, [data-play]')) return
      if (e.key === 'ArrowRight') setPlaying(false), forward(Math.min(last, ply + 1))
      else if (e.key === 'ArrowLeft') setPlaying(false), seek(ply - 1, false)
      else if (e.key === 'ArrowDown' && nextMistake) setPlaying(false), forward(nextMistake)
      else if (e.key === ' ' && !(e.target as HTMLElement).closest('button, a')) playing ? setPlaying(false) : watch()
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const showLine = (title: string, about: string, chance: number, from: string, sans: string[]) => {
    setPlaying(false)
    const chess = new Chess(from)
    const shots: Shot[] = [{ fen: from, last: null }]
    for (const san of sans.slice(0, 5)) {
      const m = chess.move(san)
      shots.push({ fen: chess.fen(), last: { from: m.from, to: m.to } })
    }
    setDetour({ title, about, chance, shots, at: 0, auto: true })
  }

  const shot = detour?.shots[detour.at]
  const { view } = workout
  const fen = view?.fen ?? shot?.fen ?? fens[ply]
  const lastMove = view ? view.last : shot ? shot.last : move ? parseUci(move.uci) : null

  const tryMove = async (m: BoardMove) => {
    setPlaying(false)
    setStats(false)
    const chess = new Chess(fen)
    chess.move(m)
    const next: Shot = { fen: chess.fen(), last: m }
    const shots = [...(detour && !detour.auto ? detour.shots.slice(0, detour.at + 1) : []), next]
    setDetour({ title: 'Trying your idea', shots, at: shots.length - 1, auto: false })
    const settle = (chance: number, best?: string) =>
      setDetour((d) => (d?.shots.at(-1) === next ? { ...d, chance, best, bestSan: best && toSan(next.fen, [best])[0] } : d))
    if (chess.isGameOver()) return settle(chess.isCheckmate() ? (chess.turn() === game.me ? 0 : 100) : 50)
    const { lines, best } = await liveEngine().search(next.fen, { depth: 14 })
    const chance = winChance(lines[0].score)
    settle(chess.turn() === game.me ? chance : 100 - chance, best ?? undefined)
  }

  const bad = !!move && isBad(move.cls)
  const grade = move && grades[move.ply]
  const tone: Tone = view ? view.tone : detour || !grade ? 'plain' : TONE[grade]
  const arrows: Arrow[] = view
    ? view.arrows
    : workout.state
    ? []
    : detour
    ? detour.best
      ? [{ ...parseUci(detour.best), kind: 'hint' }]
      : []
    : bad && move.replyUci
      ? [{ ...parseUci(move.replyUci), kind: 'danger' }]
      : []

  const chance = view?.chance ?? detour?.chance ?? mine(ply)
  const clockFor = (c: 'w' | 'b') => {
    for (let i = ply - 1; i >= 0; i--) if (moves[i].color === c) return moves[i].clock
    return null
  }

  return (
    <div className="room review">
      <div className="review-health">
        <HealthBars
          left={{ ...you, chance, clock: clockFor(game.me), you: true }}
          right={{ ...rival, chance: 100 - chance, clock: clockFor(game.me === 'w' ? 'b' : 'w') }}
          round={String(Math.max(1, Math.ceil(ply / 2)))}
        />
      </div>

      <div className="review-stage">
        <div className="stage-board">
          <Board
            ref={board}
            fen={fen}
            orientation={game.me}
            lastMove={lastMove}
            tone={tone}
            stamp={!detour && !view && grade ? GRADE[grade].mark || undefined : undefined}
            arrows={arrows}
            play={workout.state ? (view?.play ?? null) : (fen.split(' ')[1] as 'w' | 'b')}
            onMove={(m) => void (view ? workout.tryMove(m) : tryMove(m))}
            label={
              view
                ? `The position before your blunder, ${move?.san}. Find a better move.`
                : `Position after move ${Math.ceil(ply / 2)}${move ? `, ${move.san}` : ''}. Drag a piece to try your own idea.`
            }
          />
          <Slam message={message} />
        </div>
        <div className="controls">
          <IconButton label="Back to the start" onClick={() => (setPlaying(false), seek(0, false))} d="M6 5v14M19 5 9 12l10 7z" />
          <IconButton label="Previous move" onClick={() => (setPlaying(false), seek(ply - 1, false))} d="M16 5 6 12l10 7z" />
          <button type="button" className="btn yellow" onClick={() => (playing ? setPlaying(false) : watch())}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <IconButton label="Next move" onClick={() => (setPlaying(false), forward(Math.min(last, ply + 1)))} d="m8 5 10 7L8 19z" />
          {nextMistake ? (
            <button type="button" className="btn red" onClick={() => (setPlaying(false), forward(nextMistake))}>
              Next mistake
            </button>
          ) : (
            <IconButton label="To the end" onClick={() => (setPlaying(false), seek(last))} d="M18 5v14M5 5l10 7-10 7z" />
          )}
          {!stats && (
            <button type="button" className="btn small ghost stats-btn" onClick={openStats}>
              Stats
            </button>
          )}
        </div>
      </div>

      <div className="review-side">
        {stats ? (
          <Tape
            game={game}
            analysis={analysis}
            mistakes={myMistakes.length}
            onSeek={(p) => seek(p)}
            onWatch={watch}
            onFix={nextMistake ? () => forward(nextMistake) : undefined}
          />
        ) : (
          <>
            {workout.state ? (
              <WorkoutCard workout={workout} label={move ? GRADE[grades[move.ply]].name : ''} onContinue={watch} onStay={stopAsking} atEnd={ply >= last} />
            ) : detour ? (
              <DetourCard detour={detour} before={mine(ply)} onBack={() => setDetour(null)} />
            ) : (
              <Coach key={ply} game={game} analysis={analysis} move={move} grade={grade} mistakes={myMistakes.length} ended={new Chess(fens[ply]).isGameOver()} onShow={showLine} />
            )}
            <WinGraph analysis={analysis} me={game.me} ply={ply} onSeek={(p) => (setPlaying(false), seek(p, false))} />
            <MoveList moves={moves} grades={grades} ply={ply} onSeek={(p) => (setPlaying(false), seek(p))} />
          </>
        )}
      </div>
    </div>
  )
}

function IconButton({ label, d, onClick }: { label: string; d: string; onClick: () => void }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="26" aria-hidden>
        <path d={d} fill="currentColor" stroke="currentColor" strokeWidth="2.500" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

/** How the board marks a move. The quieter grades leave it alone. */
const TONE: Record<Grade, Tone> = {
  brilliant: 'brilliant',
  great: 'great',
  tricky: 'tricky',
  best: 'good',
  excellent: 'plain',
  good: 'plain',
  book: 'plain',
  forced: 'plain',
  inaccuracy: 'inaccuracy',
  mistake: 'mistake',
  miss: 'miss',
  blunder: 'blunder',
}

function Coach({
  game,
  analysis,
  move,
  grade,
  mistakes,
  ended,
  onShow,
}: {
  game: Game
  analysis: Analysis
  move: MoveReview | null
  grade: Grade | null
  mistakes: number
  /** Mate or a draw on the board, so there's nothing left to play. */
  ended: boolean
  onShow: (title: string, about: string, chance: number, fen: string, sans: string[]) => void
}) {
  const [tip, setTip] = useState(false)
  const rival = game.me === 'w' ? game.black : game.white
  if (!move || !grade) {
    const blunders = analysis.moves.filter((m) => m.color === game.me && m.cls === 'blunder').length
    const acc = analysis.accuracy
    const hold = game.outcome === 'win' ? null : lastHold(game, analysis)
    return (
      <Fit className="coach">
        <section>
        <h1 className="display">
          {RESULT[game.outcome]} by {howLabel(game.how)}
        </h1>
        <p>
          {mistakes
            ? `${mistakes} big ${mistakes === 1 ? 'mistake' : 'mistakes'} to look at. ${blunders ? 'Press play. When you blunder it stops, and you get to find the better move.' : 'Press play and watch it happen, or jump straight to the first one.'}`
            : 'No big mistakes from you in this one. Press play and enjoy it.'}
        </p>
        {hold && (
          <div className="coach-actions">
            <a className="btn small yellow" href={href.finish(game.id)}>
              Finish it from move {Math.floor(hold.ply / 2) + 1}
            </a>
          </div>
        )}
        <dl>
          <div>
            <dt>Your accuracy</dt>
            <dd>{acc[game.me].toFixed(0)}%</dd>
          </div>
          <div>
            <dt>Theirs</dt>
            <dd>{acc[game.me === 'w' ? 'b' : 'w'].toFixed(0)}%</dd>
          </div>
          <div>
            <dt>Time control</dt>
            <dd>{timeControlLabel(game.timeControl)}</dd>
          </div>
        </dl>
        <p className="meta">
          {game.opening ?? analysis.bookName ?? 'Unnamed opening'}.{' '}
          <a href={game.url} target="_blank" rel="noreferrer">
            Open on chess.com
          </a>
        </p>
        </section>
      </Fit>
    )
  }

  const mine = move.color === game.me
  const who = mine ? 'You' : rival.name
  const story = explain(move, who)
  const rushed = mine && story && move.spent !== null && move.spent < 3 && (move.clock ?? 0) > 60
  return (
    <Fit className="coach">
    <section data-cls={grade} data-tip={tip || undefined} aria-live="polite">
      <p className="coach-move">
        <strong>
          {Math.floor(move.ply / 2) + 1}
          {move.color === 'w' ? '.' : '...'} {move.san}
        </strong>
        <span>
          {GRADE[grade].name}
          {mine ? '' : ` by ${rival.name}`}
        </span>
      </p>
      <h1 className="display">{story?.title ?? QUIET[grade]}</h1>
      <p className="say">
        {story?.body ?? praise(move, grade, who, analysis)}
      </p>
      {rushed && <p className="rushed">You played this in {move.spent!.toFixed(0)} seconds with plenty of time left.</p>}
      {story && mine && <p className="habit slab">{story.habit}</p>}
      {!story && !ended && (
        <div className="coach-actions">
          <a className="btn small ghost" href={href.finish(game.id, move.ply + 1)}>
            Play from here
          </a>
        </div>
      )}
      {story && (
        <div className="coach-actions">
          <button type="button" className="btn small yellow" onClick={() =>
              onShow(
                'What works',
                `${move.bestLine[0]} keeps ${who === 'You' ? 'your' : `${who}’s`} win chance at ${move.before.toFixed(0)}%, where ${move.san} drops it to ${move.after.toFixed(0)}%. This is how both sides would carry on.`,
                move.color === game.me ? move.before : 100 - move.before,
                move.fen,
                move.bestLine,
              )
            }
          >
            Show {move.bestLine[0]}
          </button>
          {move.reply.length > 0 && (
            <button
              type="button"
              className="btn small ghost"
              onClick={() =>
                onShow(
                  'Why it fails',
                  `After ${move.san}, the reply to fear is ${move.reply[0]}. Watch what follows.`,
                  move.color === game.me ? move.after : 100 - move.after,
                  move.fen,
                  [move.san, ...move.reply],
                )
              }
            >
              Why it fails
            </button>
          )}
          {mine && (
            <button type="button" className="btn small ghost tip-toggle" aria-pressed={tip} onClick={() => setTip(!tip)}>
              {tip ? 'Back' : 'Tip'}
            </button>
          )}
        </div>
      )}
    </section>
    </Fit>
  )
}
const QUIET: Partial<Record<Grade, string>> = {
  brilliant: 'Brilliant',
  great: 'Great find',
  tricky: 'Tricky',
  best: 'Spot on',
  excellent: 'Excellent',
  good: 'Good move',
  book: 'By the book',
  forced: 'No choice',
}

/** What to say about a move that didn't cost much. */
function praise(move: MoveReview, grade: Grade, who: string, { bookName, others }: Analysis): string {
  const best = move.bestLine[0]
  const gap = move.before - (others?.[move.ply] ?? move.before)
  switch (grade) {
    case 'brilliant':
      return `${who} offered a piece, and it works. It’s the best move on the board.`
    case 'great':
      return `The only good move. The next best one would have cost ${gap.toFixed(0)} points of win chance.`
    case 'tricky':
      return `The engine’s first choice was ${best}, but this sets a problem that’s hard to answer.`
    case 'book':
      return `Still in known territory${bookName ? `: ${bookName}` : ''}.`
    case 'forced':
      return 'The only legal move.'
    case 'excellent':
      return best ? `Just about as good as the engine’s first choice, ${best}.` : 'As good as anything here.'
    case 'good':
      return best ? `Fine. The engine’s first choice was ${best}, but there’s little in it.` : 'Fine.'
    default:
      return `${who} found the engine’s choice.`
  }
}

function DetourCard({ detour, before, onBack }: { detour: Detour; before: number; onBack: () => void }) {
  const change = detour.chance === undefined ? null : detour.chance - before
  return (
    <Fit className="coach">
    <section aria-live="polite">
      <p className="coach-move">
        <strong>Off the game</strong>
      </p>
      <h1 className="display">{detour.title}</h1>
      {detour.about && <p>{detour.about}</p>}
      {!detour.auto && (
        <p>
          {change === null
            ? 'Asking the engine.'
            : change > -3
              ? `That works. Your win chance is ${detour.chance!.toFixed(0)}%.`
              : `That drops you to ${detour.chance!.toFixed(0)}%.`}
          {detour.bestSan && ` The best answer is ${detour.bestSan}. Keep playing moves to see where it goes.`}
        </p>
      )}
      <button type="button" className="btn small yellow" onClick={onBack}>
        Back to the game
      </button>
    </section>
    </Fit>
  )
}

function MoveList({ moves, grades, ply, onSeek }: { moves: MoveReview[]; grades: Grade[]; ply: number; onSeek: (ply: number) => void }) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('[aria-current]')
    // Scroll only the list, never the page.
    if (el && list.current) list.current.scrollTop = el.offsetTop - list.current.clientHeight / 2
  }, [ply])
  const rows = Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => moves.slice(i * 2, i * 2 + 2))
  return (
    <ol className="move-list" ref={list} aria-label="Moves" tabIndex={-1}>
      {rows.map((pair, i) => (
        <li key={i}>
          <span>{i + 1}</span>
          {pair.map((m) => (
            <button
              key={m.ply}
              type="button"
              data-grade={grades[m.ply]}
              aria-current={m.ply + 1 === ply || undefined}
              aria-label={`${m.san}, ${GRADE[grades[m.ply]].name}`}
              onClick={() => onSeek(m.ply + 1)}
            >
              {m.san}
              {GRADE[grades[m.ply]].mark && <b>{GRADE[grades[m.ply]].mark}</b>}
            </button>
          ))}
        </li>
      ))}
    </ol>
  )
}
