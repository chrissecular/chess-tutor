import { Chess, type Move, type Square } from 'chess.js'
import type { PieceKind } from './pieceShapes'
import { exchange, other, parseUci, VALUE } from './tactics'
import type { Color, MoveReview } from './types'

/**
 * Finds the reason behind a mistake that no single capture explains, from the position,
 * the better move and the opponent's best answer. Each claim is checked against what would
 * have happened after the better move, so an attacked piece isn't blamed just for being there.
 */

/** Something a side could do next if the other side did nothing about it. */
export interface Threat {
  kind: 'mate' | 'win'
  san: string
  to: Square
  /** What gets taken, and what that nets in pawns. */
  piece?: PieceKind
  material: number
}

const same = (a: Threat, b: Threat) => a.kind === b.kind && (a.kind === 'mate' || a.to === b.to)

/** The same position with `color` to move. */
function asIfToMove(fen: string, color: Color): Chess {
  const [board, , castling] = fen.split(' ')
  return new Chess(`${board} ${color} ${castling} - 0 1`, { skipValidation: true })
}

/** What `by` threatens on this board: mate on the move, or taking two pawns' worth or more. Biggest first. */
export function threats(fen: string, by: Color): Threat[] {
  const chess = asIfToMove(fen, by)
  const inCheck = asIfToMove(fen, other(by)).inCheck()
  const found: Threat[] = []
  for (const m of chess.moves({ verbose: true }) as Move[]) {
    if (m.captured === 'k') continue
    let threat: Threat | null = null
    // Already in check, the other side has to answer that first.
    if (!inCheck && m.san.endsWith('#')) threat = { kind: 'mate', san: m.san, to: m.to, material: 100 }
    else if (m.captured && m.captured !== 'p') {
      const material = exchange(fen, m.to, by, m.from)
      if (material >= 2) threat = { kind: 'win', san: m.san, to: m.to, piece: m.captured, material }
    }
    if (!threat) continue
    const old = found.findIndex((t) => same(t, threat))
    if (old < 0) found.push(threat)
    else if (found[old].material < threat.material) found[old] = threat
  }
  return found.toSorted((a, b) => b.material - a.material)
}

/** Facing a piece with one of its own kind offers a trade. It isn't a threat. */
const swaps = (move: Move, t: Threat) => move.piece === t.piece

export const fresh = (now: Threat[], before: Threat[]) => now.filter((t) => !before.some((b) => same(b, t) && b.material >= t.material))

export type Reason =
  /** The reply creates threats the better move would have stopped. */
  | { kind: 'allowed-threat'; threats: Threat[]; how: 'first' | 'covered' | 'avoided'; at: string; lost?: { piece: PieceKind; by: 'moved' | 'blocked' } }
  /** The better move made a threat of its own. */
  | { kind: 'missed-threat'; threats: Threat[] }
  /** A pawn was there to take. `worse` when the move played also loses something. */
  | { kind: 'free'; square: string; worse: boolean }
  /** A few moves later you're this many pawns down. */
  | { kind: 'costs'; material: number; plies: number }
  /** A run of checks: against you after the reply, or yours with the better move. */
  | { kind: 'hunt'; mine: boolean; plies: number }
  /** Nothing is lost. This is what the two moves do. */
  | { kind: 'idea'; best: Idea | null; reply: Idea | null }

export interface Idea {
  kind: 'pawn' | 'castle' | 'offer' | 'hit' | 'check' | 'trade' | 'develop' | 'centre' | 'file' | 'passer' | 'king'
  piece?: PieceKind
  square?: string
}

const play = (fen: string, uci: string) => {
  const chess = new Chess(fen)
  return { move: chess.move(parseUci(uci)), fen: chess.fen() }
}

function allowedThreat(move: MoveReview, fenAfter: string): Reason | null {
  const me = move.color
  const enemy = other(me)
  const reply = play(fenAfter, move.replyUci!)
  const at = reply.move.to
  // A reply you can simply take isn't a threat.
  if (exchange(reply.fen, at, me) > 0) return null
  const made = fresh(threats(reply.fen, enemy), [...threats(fenAfter, enemy), ...threats(move.fen, enemy)]).filter((t) => !swaps(reply.move, t))
  if (!made.length) return null

  const instead = play(move.fen, move.bestUci!)
  let after
  try {
    after = play(instead.fen, move.replyUci!)
  } catch {
    return { kind: 'allowed-threat', threats: made, how: instead.move.to === at ? 'first' : 'avoided', at }
  }
  if (exchange(after.fen, at, me) >= 1) {
    const guards = (fen: string) => asIfToMove(fen, me).attackers(at, me)
    const board = new Chess(move.fen)
    const left = guards(fenAfter)
    const gone = guards(move.fen).find((sq) => !left.includes(sq))
    const lost = gone && { piece: board.get(gone)!.type, by: gone === move.uci.slice(0, 2) ? ('moved' as const) : ('blocked' as const) }
    return { kind: 'allowed-threat', threats: made, how: 'covered', at, lost: lost || undefined }
  }
  const still = threats(after.fen, enemy)
  const gone = made.filter((t) => !still.some((s) => same(s, t)))
  return gone.length ? { kind: 'allowed-threat', threats: gone, how: 'avoided', at } : null
}

function missedThreat(move: MoveReview, fenAfter: string): Reason | null {
  const me = move.color
  const best = play(move.fen, move.bestUci!)
  if (exchange(best.fen, best.move.to, other(me)) > 0) return null
  const made = fresh(threats(best.fen, me), [...threats(move.fen, me), ...threats(fenAfter, me)]).filter((t) => !swaps(best.move, t))
  return made.length ? { kind: 'missed-threat', threats: made } : null
}

/** Net pawns `me` is up at the end of a saved line, and whether the dust has settled there. A capture the line stops on is played out first. */
function net(fen: string, sans: string[], me: Color): { pawns: number; settled: boolean } {
  const chess = new Chess(fen)
  let sum = 0
  let last: Move | undefined
  for (const san of sans) {
    last = chess.move(san)
    const gain = (last.captured ? VALUE[last.captured] : 0) + (last.promotion ? VALUE[last.promotion] - 1 : 0)
    sum += last.color === me ? gain : -gain
  }
  const end = asIfToMove(chess.fen(), me)
  const regains = (end.moves({ verbose: true }) as Move[]).some(
    (m) => m.captured && m.captured !== 'k' && exchange(end.fen(), m.to, me, m.from) > 0,
  )
  const back = last?.captured ? exchange(chess.fen(), last.to, other(last.color)) : 0
  return { pawns: last?.color === me ? sum - back : sum + back, settled: sum <= -1 && !regains }
}

/** Win chance back into pawns, near enough. */
const pawnsFor = (chance: number) => Math.log(Math.max(1, chance) / Math.max(1, 100 - chance)) / 0.368208

/** How far the two lines end up apart in material, as far as they were saved. */
function material(move: MoveReview): Reason | null {
  // Small slips rarely come down to material, and a deeper search kept disagreeing when we said so.
  if (move.cls === 'inaccuracy') return null
  const me = move.color
  const { pawns: up } = net(move.fen, move.bestLine, me)
  const { pawns: down, settled } = net(move.fen, [move.san, ...move.reply], me)
  // The saved lines are short. If they disagree with the engine's own score, there's more to it than counting.
  const swing = pawnsFor(move.before) - pawnsFor(move.after) + 0.5
  if (up - down < 1 || up - down > swing) return null
  // The other way round, "you could have won a pawn", didn't hold up when searched deeper.
  return down <= -1 && settled ? { kind: 'costs', material: Math.min(-down, up - down), plies: move.reply.length } : null
}

/** A line that gives check on its first move and keeps at it. */
function hunt(sans: string[]): number {
  const checks = sans.flatMap((san, i) => (i % 2 === 0 && san.endsWith('+') ? [i] : []))
  return sans[0]?.endsWith('+') && checks.length >= 3 ? checks.at(-1)! + 1 : 0
}
function chased(move: MoveReview): Reason | null {
  const against = hunt(move.reply)
  if (against) return { kind: 'hunt', mine: false, plies: against }
  const missed = hunt(move.bestLine)
  return missed && !hunt([move.san, ...move.reply]) ? { kind: 'hunt', mine: true, plies: missed } : null
}

const CENTRE = ['c4', 'd4', 'e4', 'c5', 'd5', 'e5']

/** One true thing a move does, from the most forceful to the quietest. */
export function idea(fen: string, uci: string, phase: MoveReview['phase']): Idea | null {
  const { move, fen: after } = play(fen, uci)
  const me = move.color
  const enemy = other(me)
  const square = move.to
  if (move.san.startsWith('O-O')) return { kind: 'castle' }
  if (move.captured) {
    const wins = exchange(fen, square, me, move.from)
    if (wins >= 1) return { kind: 'pawn', square }
    if (wins === 0) return { kind: 'trade', piece: move.captured, square }
  }
  // Pieces it newly attacks that would rather not be: worth more than it, or undefended.
  if (exchange(after, square, enemy) <= 0) {
    const chess = new Chess(after)
    const was = new Chess(fen)
    const hits = chess
      .board()
      .flat()
      .filter((c) => c && c.color === enemy && c.type !== 'p' && c.type !== 'k')
      .filter((c) => chess.attackers(c!.square, me).includes(square) && !was.attackers(c!.square, me).includes(move.from))
      .filter((c) => VALUE[c!.type] > VALUE[move.piece] || !chess.attackers(c!.square, enemy).length)
      .toSorted((a, b) => VALUE[b!.type] - VALUE[a!.type])
    if (hits[0]?.type === move.piece) return { kind: 'offer', piece: move.piece }
    if (hits[0]) return { kind: 'hit', piece: hits[0].type, square: hits[0].square }
  }
  if (move.san.endsWith('+')) return { kind: 'check' }
  const home = me === 'w' ? '1' : '8'
  if (phase === 'opening' && (move.piece === 'n' || move.piece === 'b') && move.from[1] === home) return { kind: 'develop', piece: move.piece }
  if (phase === 'opening' && move.piece === 'p' && CENTRE.includes(square)) return { kind: 'centre', square }
  if (move.piece === 'p' && passed(after, square, me)) return { kind: 'passer', square }
  if (move.piece === 'r' && move.from[0] !== square[0] && !pawnsOn(after, square[0], me)) return { kind: 'file', square: square[0] }
  if (phase === 'endgame' && move.piece === 'k') return { kind: 'king' }
  return null
}

const pawns = (fen: string, color: Color) => new Chess(fen, { skipValidation: true }).findPiece({ type: 'p', color })
const pawnsOn = (fen: string, file: string, color: Color) => pawns(fen, color).some((sq) => sq[0] === file)
function passed(fen: string, square: Square, me: Color): boolean {
  return !pawns(fen, other(me)).some(
    (sq) => Math.abs(sq.charCodeAt(0) - square.charCodeAt(0)) <= 1 && (me === 'w' ? sq[1] > square[1] : sq[1] < square[1]),
  )
}

/** The opponent's answer is only news if it does something to you. */
const loud = (i: Idea | null) => (i && ['pawn', 'hit', 'passer'].includes(i.kind) ? i : null)

/** A pawn the better move takes at no cost. */
function free(move: MoveReview): Reason | null {
  const best = play(move.fen, move.bestUci!).move
  return best.captured && !new Chess(move.fen).move(move.san).captured && exchange(move.fen, best.to, move.color, best.from) >= 1
    ? { kind: 'free', square: best.to, worse: !!material(move) }
    : null
}

const known = new WeakMap<MoveReview, Reason>()

export function reason(move: MoveReview): Reason {
  const found = known.get(move) ?? find(move)
  known.set(move, found)
  return found
}
function find(move: MoveReview): Reason {
  if (!move.bestUci || !move.replyUci) return { kind: 'idea', best: null, reply: null }
  const fenAfter = play(move.fen, move.uci).fen
  return (
    free(move) ??
    allowedThreat(move, fenAfter) ??
    missedThreat(move, fenAfter) ??
    material(move) ??
    chased(move) ?? {
      kind: 'idea',
      best: idea(move.fen, move.bestUci, move.phase),
      reply: loud(idea(fenAfter, move.replyUci, move.phase)),
    }
  )
}
