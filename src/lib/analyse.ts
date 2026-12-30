import { Chess, type Move } from 'chess.js'
import type { Book } from './book'
import type { SearchOptions, SearchResult } from './engine'
import { parseTimeControl } from './pgn'
import { diagnose, toSan } from './tactics'
import type { Analysis, Game, MoveReview, Phase, Score } from './types'
import { THRESHOLD, classify, gameAccuracy, winChance } from './winChance'

/** Bump when results would change, so saved analyses are redone. */
export const ANALYSIS_VERSION = 1

const SCAN_DEPTH = 12
const CONFIRM_DEPTH = 16

export interface Searcher {
  search(fen: string, options: SearchOptions): Promise<SearchResult>
}

export interface AnalyseOptions {
  signal?: AbortSignal
  /** 0-1 as positions come back. */
  onProgress?: (done: number) => void
}

interface PositionEval {
  /** From the side to move. */
  score: Score
  pv: string[]
}

/**
 * Two passes. A quick one scores every position; anything that looks like a mistake
 * is then searched deeper, so a shallow misread doesn't get reported as your fault.
 */
export async function analyseGame(
  game: Game,
  engine: Searcher,
  book: Book,
  { signal, onProgress }: AnalyseOptions = {},
): Promise<Analysis> {
  const chess = new Chess()
  const fens = [chess.fen()]
  const played: Move[] = []
  for (const san of game.sans) {
    played.push(chess.move(san))
    fens.push(chess.fen())
  }

  let bookPly = 0
  let bookName: string | null = null
  for (let i = 1; i < fens.length && book.has(fens[i]); i++) {
    bookPly = i
    bookName = book.name(fens[i])?.name ?? bookName
  }

  let done = 0
  const evals = await Promise.all(
    fens.map(async (fen) => {
      const result = await evaluate(fen, SCAN_DEPTH, engine, signal)
      onProgress?.((++done / fens.length) * 0.8)
      return result
    }),
  )

  const chanceFor = (i: number, color: 'w' | 'b') => {
    const mover = fens[i].split(' ')[1]
    const chance = winChance(evals[i].score)
    return mover === color ? chance : 100 - chance
  }
  const dropAt = (i: number) => chanceFor(i, played[i].color) - chanceFor(i + 1, played[i].color)

  const suspects = played.flatMap((_, i) => (dropAt(i) >= THRESHOLD.inaccuracy - 1 ? [i] : []))
  const recheck = [...new Set(suspects.flatMap((i) => [i, i + 1]))]
  done = 0
  await Promise.all(
    recheck.map(async (i) => {
      evals[i] = await evaluate(fens[i], CONFIRM_DEPTH, engine, signal)
      onProgress?.(0.8 + (++done / recheck.length) * 0.2)
    }),
  )

  const phases = findPhases(fens)
  const clock = parseTimeControl(game.timeControl)
  const curve = fens.map((_, i) => chanceFor(i, 'w'))

  const moves = played.map((move, i): MoveReview => {
    const before = chanceFor(i, move.color)
    const after = chanceFor(i + 1, move.color)
    const uci = move.from + move.to + (move.promotion ?? '')
    const isBest = evals[i].pv[0] === uci
    const drop = isBest ? 0 : Math.max(0, before - after)
    const forced = new Chess(fens[i]).moves().length === 1
    const inBook = i < bookPly && drop < THRESHOLD.mistake
    const cls = forced ? 'forced' : inBook ? 'book' : classify(drop, isBest)
    const bad = cls === 'inaccuracy' || cls === 'mistake' || cls === 'blunder'

    const left = game.clocks[i] ?? null
    const previous = i >= 2 ? (game.clocks[i - 2] ?? null) : (clock?.base ?? null)
    const spent = left !== null && previous !== null && clock ? Math.max(0, previous - left + clock.increment) : null

    return {
      ply: i,
      color: move.color,
      san: move.san,
      uci,
      fen: fens[i],
      before,
      after,
      drop,
      cls,
      phase: phases[i],
      bestLine: toSan(fens[i], evals[i].pv),
      bestUci: evals[i].pv[0] ?? null,
      reply: toSan(fens[i + 1], evals[i + 1].pv),
      replyUci: evals[i + 1].pv[0] ?? null,
      motif: bad
        ? diagnose({
            fen: fens[i],
            fenAfter: fens[i + 1],
            color: move.color,
            uci,
            phase: phases[i],
            before: evals[i].score,
            bestPv: evals[i].pv,
            after: flip(evals[i + 1].score),
            replyPv: evals[i + 1].pv,
          })
        : undefined,
      clock: left,
      spent,
    }
  })

  onProgress?.(1)
  return {
    id: game.id,
    user: game.user,
    version: ANALYSIS_VERSION,
    moves,
    curve,
    accuracy: { w: gameAccuracy(curve, 'w'), b: gameAccuracy(curve, 'b') },
    bookName,
    bookPly,
  }
}

const flip = (s: Score): Score => (s.mate !== undefined ? { mate: -s.mate } : { cp: -(s.cp ?? 0) })

/** Finished positions are scored by the rules; everything else goes to the engine. */
async function evaluate(fen: string, depth: number, engine: Searcher, signal?: AbortSignal): Promise<PositionEval> {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return { score: { mate: 0 }, pv: [] }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { score: { cp: 0 }, pv: [] }
  const { lines } = await engine.search(fen, { depth, signal })
  return { score: lines[0]?.score ?? { cp: 0 }, pv: lines[0]?.pv ?? [] }
}

/**
 * The opening ends once pieces have come off or left the back rank; the endgame starts
 * at six or fewer major and minor pieces. A phase never goes backwards.
 */
export function findPhases(fens: string[]): Phase[] {
  let phase: Phase = 'opening'
  return fens.map((fen) => {
    const board = fen.split(' ')[0]
    const ranks = board.split('/')
    const officers = (s: string) => s.replace(/[^nbrq]/gi, '').length
    const total = officers(board)
    const whiteHome = ranks[7].replace(/[^NBRQK]/g, '').length
    const blackHome = ranks[0].replace(/[^nbrqk]/g, '').length
    if (total <= 6) phase = 'endgame'
    else if (phase === 'opening' && (total <= 10 || whiteHome < 4 || blackHome < 4)) phase = 'middlegame'
    return phase
  })
}
