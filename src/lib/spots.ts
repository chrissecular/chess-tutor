import type { Analysis, Game, MoveReview } from './types'

/** A position from one of your games that's worth another go. */
export interface Spot {
  key: string
  game: Game
  move: MoveReview
  /** What the opponent had just played. */
  previous: MoveReview | null
}

export function findSpots(games: Game[], analyses: ReadonlyMap<string, Analysis>): Spot[] {
  return games.flatMap((game) => {
    const moves = analyses.get(game.id)?.moves ?? []
    return moves.flatMap((move, i) =>
      move.color === game.me &&
      (move.cls === 'mistake' || move.cls === 'blunder') &&
      move.bestUci &&
      // Lost positions make poor puzzles: every move is bad.
      move.before >= 15
        ? [{ key: `${game.id}:${move.ply}`, game, move, previous: moves[i - 1] ?? null }]
        : [],
    )
  })
}
