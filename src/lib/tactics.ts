import { Chess, type Square } from 'chess.js'
import type { PieceKind } from './pieceShapes'
import type { Color, Motif, Phase, Score } from './types'

export const VALUE: Record<PieceKind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')

export interface UciMove {
  from: Square
  to: Square
  promotion?: string
}
export const parseUci = (uci: string): UciMove => ({
  from: uci.slice(0, 2) as Square,
  to: uci.slice(2, 4) as Square,
  promotion: uci[4],
})

/** Plays UCI moves from a position until one doesn't fit. Returns what was played, as SAN. */
export function toSan(fen: string, ucis: string[], limit = 8): string[] {
  const chess = new Chess(fen)
  const sans: string[] = []
  for (const uci of ucis.slice(0, limit)) {
    try {
      sans.push(chess.move(parseUci(uci)).san)
    } catch {
      break
    }
  }
  return sans
}

/**
 * Static exchange evaluation: the net material `by` wins, in pawns, by starting a
 * capture sequence on `square` with both sides always recapturing with their
 * cheapest piece and free to stop. Works on a scratch copy of the board.
 */
export function exchange(fen: string, square: Square, by: Color, first?: Square): number {
  const board = new Chess(fen, { skipValidation: true })
  const take = (side: Color, forced?: Square): number => {
    const target = board.get(square)
    if (!target) return 0
    const from = forced ?? cheapestAttacker(board, square, side)
    if (!from) return 0
    const attacker = board.get(from)!
    if (attacker.type === 'k' && board.attackers(square, other(side)).length) return 0
    board.remove(from)
    board.remove(square)
    board.put(attacker, square)
    const gain = VALUE[target.type] - take(other(side))
    return forced ? gain : Math.max(0, gain)
  }
  return take(by, first)
}

function cheapestAttacker(board: Chess, square: Square, side: Color): Square | undefined {
  return board
    .attackers(square, side)
    .toSorted((a, b) => VALUE[board.get(a)!.type] - VALUE[board.get(b)!.type])[0]
}

/** Net material `for_` gains over a line, in pawns, promotions included. */
export function materialSwing(fen: string, ucis: string[], for_: Color, plies: number): number {
  const chess = new Chess(fen)
  let net = 0
  let settled = 0
  for (const [i, uci] of ucis.slice(0, plies).entries()) {
    let move
    try {
      move = chess.move(parseUci(uci))
    } catch {
      break
    }
    let gain = move.captured ? VALUE[move.captured] : 0
    if (move.promotion) gain += VALUE[move.promotion] - 1
    net += move.color === for_ ? gain : -gain
    // A capture that the next move takes back is not a gain, so only bank quiet moments.
    const next = ucis[i + 1]
    if (!next || !move.captured || next.slice(2, 4) !== move.to) settled = net
  }
  return settled
}

/** Pieces worth more than the attacker, or undefended, that a piece on `from` hits at once. */
export function forkTargets(fen: string, from: Square): { piece: PieceKind; square: string }[] {
  const chess = new Chess(fen, { skipValidation: true })
  const attacker = chess.get(from)
  if (!attacker) return []
  const enemy = other(attacker.color)
  const targets: { piece: PieceKind; square: string }[] = []
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== enemy || cell.type === 'p') continue
      if (!chess.attackers(cell.square, attacker.color).includes(from)) continue
      const worthIt = VALUE[cell.type] > VALUE[attacker.type] || !chess.attackers(cell.square, enemy).length
      if (worthIt) targets.push({ piece: cell.type, square: cell.square })
    }
  }
  return targets.toSorted((a, b) => VALUE[b.piece] - VALUE[a.piece])
}

/** Same position with the other side to move; null when that would be illegal. */
function passMove(fen: string): string | null {
  const [board, turn, castling, , half, full] = fen.split(' ')
  const chess = new Chess(fen)
  if (chess.inCheck()) return null
  return [board, turn === 'w' ? 'b' : 'w', castling, '-', half, full].join(' ')
}

export interface MistakeInput {
  fen: string
  fenAfter: string
  color: Color
  uci: string
  phase: Phase
  /** Score before the move, from the mover's side, and the engine's line. */
  before: Score
  bestPv: string[]
  /** Score after the move, still from the mover's side, and the opponent's best line. */
  after: Score
  replyPv: string[]
}

/** Says what kind of mistake a move was, from most concrete explanation to least. */
export function diagnose(m: MistakeInput): Motif {
  const enemy = other(m.color)
  const played = parseUci(m.uci)
  const best = m.bestPv[0] ? parseUci(m.bestPv[0]) : null
  const reply = m.replyPv[0] ? parseUci(m.replyPv[0]) : null
  const start = new Chess(m.fen)
  const end = new Chess(m.fenAfter)

  if ((m.before.mate ?? 0) > 0 && !((m.after.mate ?? 0) > 0)) {
    return { kind: 'missed-mate', leak: 'mates', mateIn: m.before.mate }
  }
  if ((m.after.mate ?? 1) <= 0 && !((m.before.mate ?? 1) <= 0)) {
    return { kind: 'allowed-mate', leak: 'mates', mateIn: Math.abs(m.after.mate!) || 1 }
  }

  // The reply simply takes something.
  const victim = reply && end.get(reply.to)
  if (reply && victim && victim.color === m.color) {
    const wins = exchange(m.fenAfter, reply.to, enemy, reply.from)
    const tookFirst = start.get(played.to)
    const paid = played.to === reply.to && tookFirst ? VALUE[tookFirst.type] : 0
    if (wins - paid >= 2) {
      const story = { piece: victim.type, square: reply.to, material: wins - paid, leak: 'hanging' } as const
      if (played.to === reply.to) return { ...story, kind: paid ? 'bad-trade' : 'moved-into-danger' }
      const passed = passMove(m.fen)
      const alreadyLoose = passed && exchange(passed, reply.to, enemy) >= 2
      return { ...story, kind: alreadyLoose ? 'ignored-threat' : 'dropped-defence' }
    }
  }

  // The best move simply took something.
  const prize = best && start.get(best.to)
  if (best && prize && prize.color === enemy && m.bestPv[0] !== m.uci) {
    const wins = exchange(m.fen, best.to, m.color, best.from)
    if (wins >= 2) return { kind: 'missed-capture', leak: 'missed', piece: prize.type, square: best.to, material: wins }
  }

  const swingAgainst = materialSwing(m.fenAfter, m.replyPv, enemy, 6)
  const swingMissed = materialSwing(m.fen, m.bestPv, m.color, 6)

  if (reply && swingAgainst >= 2) {
    const after = new Chess(m.fenAfter)
    const moved = after.move(reply)
    const targets = forkTargets(after.fen(), reply.to)
    if (targets.length >= 2) {
      return { kind: 'allowed-fork', leak: 'tactics', piece: moved.piece, square: reply.to, targets, material: swingAgainst }
    }
  }
  if (best && swingMissed >= 2) {
    const after = new Chess(m.fen)
    const moved = after.move(best)
    const targets = forkTargets(after.fen(), best.to)
    if (targets.length >= 2) {
      return { kind: 'missed-fork', leak: 'missed', piece: moved.piece, square: best.to, targets, material: swingMissed }
    }
  }
  if (swingAgainst >= 2 && swingAgainst >= swingMissed) {
    return { kind: 'allowed-tactic', leak: 'tactics', material: swingAgainst }
  }
  if (swingMissed >= 2) return { kind: 'missed-tactic', leak: 'missed', material: swingMissed }

  const phaseLeak = m.phase === 'opening' ? 'opening' : m.phase === 'endgame' ? 'endgame' : 'plan'
  const mover = start.get(played.from)
  const castled = mover?.type === 'k' && Math.abs(played.from.charCodeAt(0) - played.to.charCodeAt(0)) === 2
  const rights = start.getCastlingRights(m.color)
  if (mover?.type === 'k' && !castled && (rights.k || rights.q) && m.phase !== 'endgame') {
    return { kind: 'king-stuck', leak: phaseLeak, piece: 'k', square: played.to }
  }
  if (victim && victim.color === m.color && swingAgainst >= 1) {
    return { kind: 'lost-pawn', leak: phaseLeak, piece: victim.type, square: reply!.to, material: swingAgainst }
  }
  return { kind: 'drift', leak: phaseLeak }
}
