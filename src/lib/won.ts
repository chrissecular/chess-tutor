import { Chess } from 'chess.js'
import { PIECE_NAME } from './names'
import type { PieceKind } from './pieceShapes'
import type { Analysis, Color, Game } from './types'

/** Win chance that counts as winning. About a rook's worth. */
export const WINNING = 85

/** Where a game was last yours to win. */
export interface Hold {
  /** Half-moves played by then. It's your move. */
  ply: number
  /** Your win chance there. */
  chance: number
}

/** A game you were winning and didn't win. */
export interface LetSlip extends Hold {
  game: Game
}

/**
 * The last time it was your move and you were still winning. It has to have lasted: you were winning on your
 * move before too. A chance that came and went in one move is a missed shot, and Rematch has those.
 */
export function lastHold(game: Game, { curve }: Analysis): Hold | null {
  const chance = (ply: number) => (game.me === 'w' ? curve[ply] : 100 - curve[ply])
  const mine = (ply: number) => (ply % 2 === 0) === (game.me === 'w')
  for (let ply = curve.length - 1; ply >= 2; ply--) {
    if (mine(ply) && chance(ply) >= WINNING && chance(ply - 2) >= WINNING) return { ply, chance: chance(ply) }
  }
  return null
}

/** How many checked games you were winning, and the ones that got away, in the order the games came. */
export function letSlip(games: Game[], analyses: ReadonlyMap<string, Analysis>): { checked: number; winning: number; slipped: LetSlip[] } {
  let checked = 0
  let winning = 0
  const slipped: LetSlip[] = []
  for (const game of games) {
    const analysis = analyses.get(game.id)
    if (!analysis) continue
    checked++
    const hold = lastHold(game, analysis)
    if (!hold) continue
    winning++
    if (game.outcome !== 'win') slipped.push({ game, ...hold })
  }
  return { checked, winning, slipped }
}

export interface Position {
  fen: string
  last: { from: string; to: string } | null
}

/** The board after so many half-moves of a game. */
export function positionAt(game: Game, ply: number): Position {
  const chess = new Chess()
  let last: Position['last'] = null
  for (const san of game.sans.slice(0, ply)) {
    const { from, to } = chess.move(san)
    last = { from, to }
  }
  return { fen: chess.fen(), last }
}

const VALUE: Record<PieceKind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const KINDS: PieceKind[] = ['q', 'r', 'b', 'n', 'p']
const NUMBERS = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']

/** One thing to keep in mind while you win this. Picked from what's on the board, not from the engine. */
export function howToWin(fen: string, me: Color): string {
  const board = fen.split(' ')[0]
  const count = (kind: PieceKind, color: Color) => board.split(color === 'w' ? kind.toUpperCase() : kind).length - 1
  const them: Color = me === 'w' ? 'b' : 'w'
  const officers = (color: Color) => count('q', color) + count('r', color) + count('b', color) + count('n', color)
  const ahead = KINDS.map((kind) => ({ kind, by: count(kind, me) - count(kind, them) })).filter(({ by }) => by)
  const lead = ahead.reduce((sum, { kind, by }) => sum + by * VALUE[kind], 0)

  if (!officers(them) && !count('p', them)) {
    return 'They only have a king left. Before each move, check it still has a square to go to, or it’s stalemate.'
  }
  const [only] = ahead
  const up =
    ahead.length === 1 && only.by > 0
      ? `${NUMBERS[only.by]} ${PIECE_NAME[only.kind]}${only.by > 1 ? 's' : ''} up`
      : 'ahead on material'
  if (officers(me) + officers(them) <= 4) {
    if (lead < 1) return 'Material is level, so your king and your passed pawns have to win this one. Bring the king up first.'
    return count('p', me)
      ? `You’re ${up}. Bring your king up, stop their pawns, then push yours.`
      : `You’re ${up}. Bring your king up: it takes the king and your pieces together to give mate.`
  }
  return lead < 2
    ? 'You’re not far ahead on material, so this one is won by attacking. Look at every check and capture first.'
    : `You’re ${up}. Swap pieces, not pawns. Every trade makes your extra material count for more.`
}
