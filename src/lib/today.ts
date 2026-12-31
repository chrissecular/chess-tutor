import { lessonFor, OPENINGS, type Opening, type OpeningLine } from '../data/openings'
import { isBad } from './explain'
import type { Spot } from './spots'
import type { Analysis, Game, LeakId, MoveReview } from './types'

/** Positions in a day's rematches. Small enough to finish, so it gets done. */
export const REMATCHES = 5
/** Of those, how many can be old ones coming back. */
const REVIEWS = 2
/** How far back to look for an opening you strayed from. */
const RECENT = 20
const DAY = 86_400_000
/** Days until a line you've played from memory comes back: tomorrow, then further and further out. */
const LINE_GAPS = [1, 3, 7, 21, 60]

/** Your newest checked game, and the move of yours that cost the most in it. */
export function lastMoment(games: Game[], analyses: ReadonlyMap<string, Analysis>): { game: Game; move: MoveReview | null } | null {
  const game = games.find((g) => analyses.has(g.id))
  if (!game) return null
  const slips = analyses.get(game.id)!.moves.filter((m) => m.color === game.me && isBad(m.cls))
  return { game, move: slips.toSorted((a, b) => b.drop - a.drop)[0] ?? null }
}

export interface Hand {
  spots: Spot[]
  /** The habit the new ones come from, and how many of them do. */
  habit: { id: LeakId; count: number } | null
  /** How many are old ones coming back. */
  reviews: number
}

/** A few old positions that are due, then new ones from the habit that costs you the most. */
export function dealHand(spots: Spot[], seen: Record<string, { due: number }>, now: number, size = REMATCHES): Hand {
  const due = spots.filter((s) => seen[s.key] && seen[s.key].due <= now).toSorted((a, b) => seen[a.key].due - seen[b.key].due)
  const fresh = spots.filter((s) => !seen[s.key])

  const costs = new Map<LeakId, number>()
  for (const { move } of fresh) if (move.motif) costs.set(move.motif.leak, (costs.get(move.motif.leak) ?? 0) + move.drop)
  const id = [...costs].toSorted((a, b) => b[1] - a[1])[0]?.[0]

  const worst = fresh.toSorted((a, b) => +(b.move.motif?.leak === id) - +(a.move.motif?.leak === id) || b.move.drop - a.move.drop)
  // One from each game first, so a single bad day doesn't fill the hand.
  const games = new Set<string>()
  const spread = worst.filter((s) => !games.has(s.game.id) && games.add(s.game.id))
  const news = [...new Set([...spread.filter((s) => s.move.motif?.leak === id), ...worst])]

  const reviews = due.slice(0, Math.max(REVIEWS, size - news.length))
  const hand = [...news.slice(0, size - reviews.length), ...reviews]
  const count = hand.filter((s) => !reviews.includes(s) && s.move.motif?.leak === id).length
  return { spots: hand, habit: id && count ? { id, count } : null, reviews: reviews.length }
}

export interface Departure {
  opening: Opening
  line: OpeningLine
  /** The half-move where the game and the line part ways. */
  at: number
  you: boolean
  played: string
}

const plain = (san: string) => san.replace(/[+#]/, '')

/** Where a game left the closest line you can learn here. Null if it never got going, or never left. */
export function departure(game: Game): Departure | null {
  let best: { opening: Opening; line: OpeningLine; at: number } | null = null
  for (const opening of OPENINGS) {
    if (opening.side !== game.me) continue
    for (const line of opening.lines) {
      let at = 0
      while (at < line.moves.length && at < game.sans.length && plain(line.moves[at].san) === plain(game.sans[at])) at++
      if (!best || at > best.at) best = { opening, line, at }
    }
  }
  if (!best || best.at < 3 || best.at >= best.line.moves.length || best.at >= game.sans.length) return null
  return { ...best, you: (best.at % 2 === 0) === (game.me === 'w'), played: game.sans[best.at] }
}

export interface LinePick {
  key: string
  opening: Opening
  line: OpeningLine
  why: { kind: 'left'; game: Game; at: number; played: string } | { kind: 'due' } | { kind: 'new' }
}

interface Studied {
  drills: Record<string, number>
  learned: Record<string, true>
  /** When each line was last played through here, in milliseconds. */
  seen: Record<string, number>
}

/** One opening line for the day: one you strayed from, else one that's due, else a new one from the opening you play most. */
export function pickLine(games: Game[], { drills, learned, seen }: Studied, now: number): LinePick {
  for (const game of games.slice(0, RECENT)) {
    const left = departure(game)
    if (!left?.you) continue
    const key = `${left.opening.id}/${left.line.id}`
    if ((seen[key] ?? 0) > game.end * 1000) continue
    return { key, opening: left.opening, line: left.line, why: { kind: 'left', game, at: left.at, played: left.played } }
  }

  const all = OPENINGS.flatMap((opening) => opening.lines.map((line) => ({ key: `${opening.id}/${line.id}`, opening, line })))
  const dueAt = (key: string) => (seen[key] ?? 0) + LINE_GAPS[Math.min(Math.max(1, drills[key] ?? 0), LINE_GAPS.length) - 1] * DAY
  const met = (key: string) => learned[key] || drills[key] || seen[key]
  const known = all.filter(({ key }) => met(key)).toSorted((a, b) => dueAt(a.key) - dueAt(b.key))
  if (known[0] && dueAt(known[0].key) <= now) return { ...known[0], why: { kind: 'due' } }

  const plays = new Map<string, number>()
  for (const game of games) {
    const opening = game.opening && lessonFor(game.opening, game.me)
    if (opening) plays.set(opening.id, (plays.get(opening.id) ?? 0) + 1)
  }
  const fresh = all
    .filter(({ key }) => !met(key))
    .toSorted((a, b) => (plays.get(b.opening.id) ?? 0) - (plays.get(a.opening.id) ?? 0))
  return fresh[0] ? { ...fresh[0], why: { kind: 'new' } } : { ...known[0], why: { kind: 'due' } }
}
