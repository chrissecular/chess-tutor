import type { PieceKind } from './pieceShapes'

export type Color = 'w' | 'b'
export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'daily'
export type Outcome = 'win' | 'loss' | 'draw'
export type Phase = 'opening' | 'middlegame' | 'endgame'

export interface Side {
  name: string
  rating: number
}

/** One finished game, trimmed down from what chess.com returns. */
export interface Game {
  id: string
  url: string
  /** Lower-cased chess.com username this game was loaded for. */
  user: string
  /** Unix seconds when the game finished. */
  end: number
  timeClass: TimeClass
  /** chess.com notation: "180+2", "600", "1/86400". */
  timeControl: string
  rated: boolean
  me: Color
  white: Side
  black: Side
  outcome: Outcome
  /** How it ended, in chess.com's words: "checkmated", "timeout", "resigned"... */
  how: string
  opening: string | null
  sans: string[]
  /** Seconds left after each ply; null where the PGN has no clock. */
  clocks: (number | null)[]
}

/** Engine score from the side to move. Exactly one of cp / mate is set. */
export interface Score {
  cp?: number
  mate?: number
}

export type MoveClass = 'book' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'forced'

export type LeakId = 'hanging' | 'missed' | 'tactics' | 'mates' | 'opening' | 'plan' | 'endgame'

export interface Motif {
  kind:
    | 'missed-mate'
    | 'allowed-mate'
    | 'moved-into-danger'
    | 'ignored-threat'
    | 'dropped-defence'
    | 'bad-trade'
    | 'missed-capture'
    | 'allowed-fork'
    | 'missed-fork'
    | 'allowed-tactic'
    | 'missed-tactic'
    | 'lost-pawn'
    | 'king-stuck'
    | 'drift'
  leak: LeakId
  /** The piece the story is about, and where it stands. */
  piece?: PieceKind
  square?: string
  /** Fork targets. */
  targets?: { piece: PieceKind; square: string }[]
  /** Net material involved, in pawns. */
  material?: number
  mateIn?: number
}

export interface MoveReview {
  ply: number
  color: Color
  san: string
  uci: string
  /** Position before the move. */
  fen: string
  /** Win chance (0-100) for the player who moved, before and after. */
  before: number
  after: number
  drop: number
  cls: MoveClass
  phase: Phase
  /** Best line from this position, as SAN. */
  bestLine: string[]
  bestUci: string | null
  /** The opponent's strongest answer to the move played, as SAN. */
  reply: string[]
  replyUci: string | null
  motif?: Motif
  clock: number | null
  spent: number | null
}

export interface Analysis {
  id: string
  user: string
  version: number
  moves: MoveReview[]
  /** White's win chance at every position, start included. */
  curve: number[]
  accuracy: { w: number; b: number }
  /** Name of the last book position reached, and the ply where the game left book. */
  bookName: string | null
  bookPly: number
  /** Win chance with the best move other than the one played, where that matters. Missing until the game's stats are opened. */
  others?: (number | null)[]
}
