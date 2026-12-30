import { openingFamily } from './chesscom'
import { isBad } from './explain'
import { parseTimeControl } from './pgn'
import type { Analysis, Color, Game, LeakId, MoveReview, Outcome, Phase, TimeClass } from './types'
import { moveAccuracy } from './winChance'

export interface Tally {
  games: number
  win: number
  draw: number
  loss: number
}
export const score = (t: Tally) => (t.games ? ((t.win + t.draw / 2) / t.games) * 100 : 0)

export interface MomentRef {
  gameId: string
  move: MoveReview
}

export interface Leak {
  id: LeakId
  /** Win chance lost to this habit, in points, across all checked games. */
  cost: number
  costPerGame: number
  count: number
  /** Share of checked games it showed up in, 0-1. */
  reach: number
  /** Costliest examples first. */
  moments: MomentRef[]
}

export interface OpeningRow extends Tally {
  name: string
  color: Color
  accuracy: number | null
}

export interface Bucket {
  label: string
  moves: number
  mistakes: number
  /** Mistakes and blunders per 100 moves. */
  rate: number
}

export interface Insights {
  total: Tally
  byColor: Record<Color, Tally>
  ratings: { timeClass: TimeClass; points: { t: number; rating: number }[] }[]
  losses: { how: string; count: number }[]
  openings: OpeningRow[]
  checked: number
  accuracy: number | null
  leaks: Leak[]
  phases: { phase: Phase; accuracy: number; moves: number; cost: number }[]
  pace: Bucket[]
  pressure: Bucket[]
}

const tally = (): Tally => ({ games: 0, win: 0, draw: 0, loss: 0 })
const count = (t: Tally, o: Outcome) => {
  t.games++
  t[o]++
}
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export function buildInsights(games: Game[], analyses: ReadonlyMap<string, Analysis>): Insights {
  const total = tally()
  const byColor = { w: tally(), b: tally() }
  const ratings = new Map<TimeClass, { t: number; rating: number }[]>()
  const losses = new Map<string, number>()
  const openings = new Map<string, OpeningRow & { accuracies: number[] }>()

  const leaks = new Map<LeakId, { cost: number; games: Set<string>; moments: MomentRef[] }>()
  const phases = new Map<Phase, { accuracies: number[]; cost: number }>()
  const pace = bucketer(['Under 3s', '3 to 10s', '10 to 30s', 'Over 30s'])
  const pressure = bucketer(['Over half left', 'Half to a fifth', 'Under a fifth'])
  const accuracies: number[] = []

  for (const game of games.toSorted((a, b) => a.end - b.end)) {
    count(total, game.outcome)
    count(byColor[game.me], game.outcome)
    const rating = (game.me === 'w' ? game.white : game.black).rating
    if (game.rated) push(ratings, game.timeClass, { t: game.end, rating })
    if (game.outcome === 'loss') losses.set(game.how, (losses.get(game.how) ?? 0) + 1)

    const analysis = analyses.get(game.id)
    const accuracy = analysis?.accuracy[game.me]

    const opening = game.opening ?? analysis?.bookName
    if (opening) {
      const name = openingFamily(opening.replace(/:.*/, ''))
      const key = game.me + name
      if (!openings.has(key)) openings.set(key, { ...tally(), name, color: game.me, accuracy: null, accuracies: [] })
      const row = openings.get(key)!
      count(row, game.outcome)
      if (accuracy !== undefined) row.accuracies.push(accuracy)
    }

    if (!analysis || accuracy === undefined) continue
    accuracies.push(accuracy)
    const base = parseTimeControl(game.timeControl)?.base

    for (const move of analysis.moves) {
      if (move.color !== game.me) continue
      if (!phases.has(move.phase)) phases.set(move.phase, { accuracies: [], cost: 0 })
      const phase = phases.get(move.phase)!
      phase.accuracies.push(moveAccuracy(move.drop))

      if (isBad(move.cls)) {
        phase.cost += move.drop
        if (move.motif) {
          const id = move.motif.leak
          if (!leaks.has(id)) leaks.set(id, { cost: 0, games: new Set(), moments: [] })
          const leak = leaks.get(id)!
          leak.cost += move.drop
          leak.games.add(game.id)
          leak.moments.push({ gameId: game.id, move })
        }
      }

      // Theory and forced moves say nothing about how you use your clock.
      if (move.cls === 'book' || move.cls === 'forced') continue
      const slip = move.cls === 'mistake' || move.cls === 'blunder'
      if (move.spent !== null) pace.add(move.spent < 3 ? 0 : move.spent < 10 ? 1 : move.spent < 30 ? 2 : 3, slip)
      if (move.clock !== null && base) {
        const left = move.clock / base
        pressure.add(left > 0.5 ? 0 : left >= 0.2 ? 1 : 2, slip)
      }
    }
  }

  const checked = accuracies.length
  return {
    total,
    byColor,
    ratings: [...ratings]
      .map(([timeClass, points]) => ({ timeClass, points }))
      .toSorted((a, b) => b.points.length - a.points.length),
    losses: [...losses].map(([how, n]) => ({ how, count: n })).toSorted((a, b) => b.count - a.count),
    openings: [...openings.values()]
      .map(({ accuracies: xs, ...row }) => ({ ...row, accuracy: mean(xs) }))
      .toSorted((a, b) => b.games - a.games),
    checked,
    accuracy: mean(accuracies),
    leaks: [...leaks]
      .map(([id, l]) => ({
        id,
        cost: l.cost,
        costPerGame: l.cost / checked,
        count: l.moments.length,
        reach: l.games.size / checked,
        moments: l.moments.toSorted((a, b) => b.move.drop - a.move.drop),
      }))
      .toSorted((a, b) => b.cost - a.cost),
    phases: (['opening', 'middlegame', 'endgame'] as const).flatMap((phase) => {
      const p = phases.get(phase)
      return p ? [{ phase, accuracy: mean(p.accuracies)!, moves: p.accuracies.length, cost: p.cost }] : []
    }),
    pace: pace.rows(),
    pressure: pressure.rows(),
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

function bucketer(labels: string[]) {
  const rows = labels.map((label) => ({ label, moves: 0, mistakes: 0 }))
  return {
    add(i: number, slip: boolean) {
      rows[i].moves++
      if (slip) rows[i].mistakes++
    },
    rows: () => rows.map((r) => ({ ...r, rate: r.moves ? (r.mistakes / r.moves) * 100 : 0 })),
  }
}

/** The one thing your clock says about your mistakes, if it says anything. */
export function clockVerdict({ pace, pressure }: Insights): string | null {
  const enough = (b: Bucket) => b.moves >= 25
  const [fast, ...slow] = pace
  const slower = slow.filter(enough)
  const slowRate = slower.length
    ? (slower.reduce((n, b) => n + b.mistakes, 0) / slower.reduce((n, b) => n + b.moves, 0)) * 100
    : 0
  if (enough(fast) && slower.length && fast.rate > slowRate * 1.25) {
    return 'Your snap moves go wrong more often than the ones you think about. Slow down.'
  }
  const [calm, , squeezed] = pressure
  if (enough(calm) && enough(squeezed) && squeezed.rate > calm.rate * 1.4) {
    return 'You fall apart when the clock runs low. Spend less early, or play longer games.'
  }
  const [long] = pace.slice(-1)
  if (enough(long) && enough(fast) && long.rate > fast.rate * 1.4) {
    return 'Your longest thinks go wrong the most. Those are the hard positions, so train tactics.'
  }
  return null
}
