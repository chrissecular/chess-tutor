import { Chess, type Move, type Square } from 'chess.js'
import type { Searcher } from './analyse'
import { exchange, other, parseUci } from './tactics'
import type { Analysis, Color, MoveReview } from './types'
import { fresh, threats } from './why'
import { THRESHOLD, winChance } from './winChance'

/**
 * What the stats call a move. `MoveClass` only says how much win chance it cost; this also
 * asks how hard it was to find, what it risked, and what the other side had just done.
 */
export type Grade =
  | 'brilliant'
  | 'great'
  | 'tricky'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'forced'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'

/** Best first, as the stats list them. */
export const GRADE: Record<Grade, { label: string; name: string; mark: string; means: string }> = {
  brilliant: { label: 'Brilliant', name: 'Brilliant move', mark: '!!', means: 'The best move, and it gives up a piece to work.' },
  great: { label: 'Great', name: 'Great move', mark: '!', means: 'The only good move. Anything else would have been a mistake.' },
  tricky: { label: 'Tricky', name: 'Tricky move', mark: '!?', means: 'Not quite best, but it sets a problem that’s hard to answer.' },
  best: { label: 'Best', name: 'Best move', mark: '', means: 'The engine’s first choice.' },
  excellent: { label: 'Excellent', name: 'Excellent move', mark: '', means: 'Not the first choice, but within 2 points of it.' },
  good: { label: 'Good', name: 'Good move', mark: '', means: 'Cost 2 to 5 points.' },
  book: { label: 'Book', name: 'Book move', mark: '', means: 'A known opening move.' },
  forced: { label: 'Forced', name: 'Only move', mark: '', means: 'The only legal move.' },
  inaccuracy: { label: 'Inaccuracy', name: 'Inaccuracy', mark: '?!', means: 'Cost 5 to 10 points.' },
  mistake: { label: 'Mistake', name: 'Mistake', mark: '?', means: 'Cost 10 to 15 points.' },
  miss: { label: 'Miss', name: 'Miss', mark: 'Miss', means: 'The other side had just slipped, and this let them off.' },
  blunder: { label: 'Blunder', name: 'Blunder', mark: '??', means: 'Cost 15 points or more.' },
}
export const GRADES = Object.keys(GRADE) as Grade[]

/** A move this close to the best one is as good as it. */
const NEAR = 2
/** Win chance that leaves nothing to play for, either way. */
const WON = 90
const LOST = 20
/** A game you could still draw. */
const EVEN = 50
const DEPTH = 12

const play = (fen: string, uci: string) => {
  const chess = new Chess(fen)
  return { move: chess.move(parseUci(uci)), fen: chess.fen() }
}

/** Taking back on the square where something was just taken. Anyone would. */
const takesBack = (move: MoveReview, previous: MoveReview | undefined) =>
  !!previous?.san.includes('x') && move.san.includes('x') && previous.uci.slice(2, 4) === move.uci.slice(2, 4)

/**
 * A piece put where it can be taken at a loss, or left there. Pieces that were already lost don't count,
 * and neither does a swap: what the move itself took is set against what it gives up.
 */
function sacrifices(fen: string, uci: string): boolean {
  const { move, fen: after } = play(fen, uci)
  const enemy = other(move.color)
  const took = move.captured ? exchangeValue(move) : 0
  const before = new Chess(fen)
  return (new Chess(after).moves({ verbose: true }) as Move[]).some((m) => {
    if (!m.captured || m.captured === 'p' || (move.promotion && m.to === move.to)) return false
    if (exchange(after, m.to, enemy, m.from) - took < 2) return false
    const stood: Square = m.to === move.to ? move.from : m.to
    return !before.attackers(stood, enemy).length || exchange(fen, stood, enemy) < 2
  })
}
const exchangeValue = (move: Move) => ({ p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 })[move.captured!]

/** Threatens mate, or two things at once. */
function sets(fen: string, uci: string, me: Color): boolean {
  const { fen: after } = play(fen, uci)
  const made = fresh(threats(after, me), threats(fen, me))
  return made.some((t) => t.kind === 'mate') || made.length >= 2
}

/** Costs a little, but the answer is hard to find. Only if the best move didn't ask the same question. */
function isTricky(move: MoveReview, previous: MoveReview | undefined): boolean {
  if (!move.bestUci || move.before > WON || move.after < LOST || takesBack(move, previous)) return false
  const asks = (uci: string) => sacrifices(move.fen, uci) || sets(move.fen, uci, move.color)
  return asks(move.uci) && !asks(move.bestUci)
}

/** Something simply left there to take. */
function takesFree(move: MoveReview): boolean {
  const { from, to } = parseUci(move.uci)
  return move.san.includes('x') && exchange(move.fen, to, move.color, from) >= 2
}

const isTop = (move: MoveReview) => move.uci === move.bestUci

/** The moves that could turn out brilliant or great, once we know how good the next best one was. */
const contenders = (moves: MoveReview[]) =>
  moves.filter((m) => isTop(m) && m.cls === 'best' && m.before >= THRESHOLD.mistake && m.after >= THRESHOLD.mistake)

/**
 * How good the best other move was, at every ply where that decides the grade. Takes an engine,
 * so it's done once, the first time you open a game's stats, and saved with the analysis.
 */
export async function lookForOthers({ moves }: Analysis, engine: Searcher, signal?: AbortSignal): Promise<(number | null)[]> {
  const others: (number | null)[] = moves.map(() => null)
  await Promise.all(
    contenders(moves).map(async (m) => {
      const { lines } = await engine.search(m.fen, { depth: DEPTH, lines: 2, signal })
      const rest = lines.filter((l) => l && l.pv[0] !== m.uci).map((l) => winChance(l.score))
      if (rest.length) others[m.ply] = Math.max(...rest)
    }),
  )
  return others
}

/**
 * A mistake or blunder, or a miss: they'd just slipped, and this hands it back.
 * Ending up worse than before their slip is a mistake of its own.
 */
export function slipOf({ cls, before, after }: MoveReview, previous: MoveReview | undefined): 'mistake' | 'miss' | 'blunder' | null {
  if (cls !== 'mistake' && cls !== 'blunder') return null
  const chance = previous && previous.drop >= THRESHOLD.mistake && before >= EVEN
  return chance && after >= 100 - previous.before - THRESHOLD.inaccuracy ? 'miss' : cls
}

function gradeOf(move: MoveReview, previous: MoveReview | undefined, other: number | null): Grade {
  const { cls, drop, before, after } = move
  if (cls === 'book' || cls === 'forced') return cls
  const slip = slipOf(move, previous)
  if (slip) return slip
  if (isTop(move)) {
    if (other === null) return 'best'
    if (other < WON && after >= EVEN && sacrifices(move.fen, move.uci)) return 'brilliant'
    const only = Math.min(before, after) - other >= THRESHOLD.mistake
    return only && !takesBack(move, previous) && !takesFree(move) ? 'great' : 'best'
  }
  if (drop < NEAR) return 'excellent'
  return isTricky(move, previous) ? 'tricky' : cls === 'inaccuracy' ? cls : 'good'
}

const known = new WeakMap<Analysis, Grade[]>()

/** One for each move. Without `others`, brilliant and great moves are still among the best ones. */
export function gradesOf(analysis: Analysis): Grade[] {
  const found = known.get(analysis) ?? analysis.moves.map((m, i) => gradeOf(m, analysis.moves[i - 1], analysis.others?.[i] ?? null))
  known.set(analysis, found)
  return found
}

export type Tally = Record<Grade, number>

export function tally(analysis: Analysis, color: Color): Tally {
  const grades = gradesOf(analysis)
  const count = Object.fromEntries(GRADES.map((g) => [g, 0])) as Tally
  for (const m of analysis.moves) if (m.color === color) count[grades[m.ply]]++
  return count
}
