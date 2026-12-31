import { Chess } from 'chess.js'
import type { EnginePool } from './engine'
import { explain } from './explain'
import type { MoveReview } from './types'
import { winChance } from './winChance'

/** Any move this close to the best one counts. There's often more than one right answer. */
export const CLOSE_ENOUGH = 4

export interface Verdict {
  right: boolean
  /** Win chance after the move, for the player who made it. */
  chance: number
  /** Why it's wrong. */
  note?: string
  /** The answer to fear, as UCI. */
  reply?: string
}

/** Marks a second go at a position from one of your games. */
export async function judge(
  move: MoveReview,
  attempt: { from: string; to: string; promotion?: string },
  engine: Pick<EnginePool, 'search'>,
): Promise<Verdict> {
  const chess = new Chess(move.fen)
  const { san } = chess.move(attempt)
  const uci = attempt.from + attempt.to + (attempt.promotion ?? '')
  if (chess.isCheckmate()) return { right: true, chance: 100 }
  if (uci === move.bestUci) return { right: true, chance: move.before }
  if (uci === move.uci) {
    return { right: false, chance: move.after, note: `That’s what you played last time, and it cost you ${move.drop.toFixed(0)} points.`, reply: move.replyUci ?? undefined }
  }
  if (chess.isGameOver()) {
    return move.before - 50 <= CLOSE_ENOUGH
      ? { right: true, chance: 50 }
      : { right: false, chance: 50, note: `${san} ends the game in a draw. There’s better.` }
  }
  const { lines, best } = await engine.search(chess.fen(), { depth: 14 })
  const chance = 100 - winChance(lines[0].score)
  if (move.before - chance <= CLOSE_ENOUGH) return { right: true, chance }
  return { right: false, chance, note: `${san} drops you from ${move.before.toFixed(0)}% to ${chance.toFixed(0)}%.`, reply: best ?? undefined }
}

/** Win chance before and after a move you've just played. Null if `signal` calls it off first. */
export async function weigh(
  from: string,
  next: Chess,
  engine: Pick<EnginePool, 'search'>,
  signal: AbortSignal,
): Promise<{ was: number; now: number; best: string | null } | null> {
  try {
    const [before, after] = await Promise.all([
      engine.search(from, { depth: 12, signal }),
      next.isGameOver() ? null : engine.search(next.fen(), { depth: 12, signal }),
    ])
    if (signal.aborted) return null
    const now = after ? 100 - winChance(after.lines[0].score) : next.isCheckmate() ? 100 : 50
    return { was: winChance(before.lines[0].score), now, best: before.best }
  } catch (error) {
    if (signal.aborted) return null
    throw error
  }
}

/** What to say once it's solved or shown. Credits a good move that wasn't the engine's first choice. */
export function lesson(move: MoveReview, san: string | undefined, solved: boolean): { body: string; habit: string } {
  const { body, habit } = explain(move)!
  const best = move.bestLine[0]
  const credit = solved && san && best && san !== best ? `${san} works too. The engine’s first choice was ${best}. ` : ''
  return { body: credit + body, habit }
}
