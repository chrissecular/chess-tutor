import { Chess } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { BoardHandle, BoardMove, Tone } from '../components/board/Board'
import { useSlam } from '../components/ui'
import { weigh } from '../lib/judge'
import { sound } from '../lib/sound'
import { parseUci, toSan } from '../lib/tactics'
import type { Color, Game } from '../lib/types'
import { THRESHOLD, winChance } from '../lib/winChance'
import { liveEngine } from '../store'

/** Rough strength per level. Low skill plus shallow search keeps it beatable. */
export const LEVELS = [
  { name: 'Gentle', rating: 500, skill: 0, depth: 1 },
  { name: 'Club', rating: 1000, skill: 3, depth: 4 },
  { name: 'Tough', rating: 1500, skill: 8, depth: 7 },
  { name: 'Brutal', rating: 2200, skill: 20, depth: 12 },
]
export type Level = (typeof LEVELS)[number]

/** Your rating after your newest game. */
export const ratingIn = (game: Game | undefined) => game && (game.me === 'w' ? game.white : game.black).rating

/** The level nearest your rating, erring on the side of a fair fight. */
export const levelFor = (rating = 800) => LEVELS[Math.max(0, LEVELS.findLastIndex((l) => rating >= l.rating - 250))]

export interface Turn {
  fen: string
  last: { from: string; to: string } | null
  /** Your win chance here, once the engine has looked. */
  chance?: number
}

export interface Slip {
  san: string
  /** The engine's choice instead. */
  best: string
  was: number
  now: number
}

/** A bout that was left halfway. */
export interface Bout {
  history: Turn[]
  chance: number
  takeBacks: number
}

/** Plays a position on against the engine, with every slip called out as it happens. */
export function useSpar({
  start,
  last = null,
  you,
  level,
  known,
  resume,
}: {
  start: string
  /** The move that led to `start`. */
  last?: Turn['last']
  you: Color
  level: Level
  /** Your win chance at the start. Leave out and the engine takes a look. */
  known?: number
  resume?: Bout
}) {
  const [history, setHistory] = useState<Turn[]>(resume?.history ?? [{ fen: start, last }])
  const [opened, setOpened] = useState(known ?? 50)
  const [chance, setChance] = useState(resume?.chance ?? known ?? 50)
  const [takeBacks, setTakeBacks] = useState(resume?.takeBacks ?? 0)
  const [slip, setSlip] = useState<Slip | null>(null)
  const [tone, setTone] = useState<Tone>('plain')
  const board = useRef<BoardHandle>(null)
  /** Cancels the check on your last move, so a late engine answer can't scold you for one you've undone. */
  const checking = useRef<AbortController>(null)
  useEffect(() => () => checking.current?.abort(), [])
  const { message, hit } = useSlam()
  const resumed = useRef(!!resume)

  const here = history.at(-1)!
  const chess = useMemo(() => new Chess(here.fen), [here.fen])
  const yourTurn = chess.turn() === you
  // Counters restart with the FEN, so repetition is tracked from the history instead.
  const repeated = history.filter((h) => sameSpot(h.fen, here.fen)).length >= 3
  const over = !(chess.isGameOver() || repeated) ? null : !chess.isCheckmate() ? 'drawn' : yourTurn ? 'lost' : 'won'

  // Where you begin, before anyone moves.
  const unknown = known === undefined
  useEffect(() => {
    if (!unknown) return
    const abort = new AbortController()
    liveEngine()
      .search(start, { depth: 12, signal: abort.signal })
      .then(({ lines }) => {
        const c = winChance(lines[0].score)
        const yours = start.split(' ')[1] === you ? c : 100 - c
        setOpened(yours)
        if (!resumed.current) setChance(yours)
      })
      .catch(() => {})
    return () => abort.abort()
  }, [start, you, unknown])

  useEffect(() => {
    if (!over) return
    hit(
      {
        text: over === 'won' ? 'Checkmate' : over === 'lost' ? 'Mated' : 'Draw',
        sub: over === 'won' ? 'You win' : undefined,
        tone: over === 'won' ? 'good' : over === 'lost' ? 'blunder' : 'yellow',
      },
      2200,
    )
    if (over === 'won') sound.win()
    else if (over === 'lost') sound.blunder()
  }, [over, hit])

  // The engine's turn. Cancelled if you take back or leave.
  const { skill, depth } = level
  useEffect(() => {
    if (yourTurn || over) return
    const abort = new AbortController()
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
  }, [here.fen, yourTurn, over, skill, depth])

  const play = async (m: BoardMove) => {
    const from = here.fen
    const next = new Chess(from)
    const moved = next.move(m)
    resumed.current = true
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
      setSlip({ san: moved.san, best: toSan(from, [best!])[0], was, now })
      hit({ text: cls === 'blunder' ? 'Blunder' : 'Mistake', sub: `You lose ${drop.toFixed(0)} points`, tone: cls })
      board.current?.shake()
      sound.blunder()
    }
  }

  const back = history.findLastIndex((h, i) => i < history.length - 1 && h.fen.split(' ')[1] === you)
  const takeBack = () => {
    if (back < 0) return
    checking.current?.abort()
    setSlip(null)
    setTone('plain')
    setChance(history[back].chance ?? chance)
    setHistory(history.slice(0, back + 1))
    setTakeBacks(takeBacks + 1)
  }

  const restart = () => {
    checking.current?.abort()
    setHistory([{ fen: start, last }])
    setChance(opened)
    setTakeBacks(0)
    setSlip(null)
    setTone('plain')
  }

  // Once it's over the result says it all. The engine knows nothing of a position that came up three times.
  const settled = over ? { won: 100, drawn: 50, lost: 0 }[over] : chance
  return { here, history, yourTurn, over, stalemate: chess.isStalemate(), chance: settled, slip, tone, takeBacks, canTakeBack: back >= 0, board, message, play, takeBack, restart }
}

const sameSpot = (a: string, b: string) => a.split(' ', 4).join() === b.split(' ', 4).join()
