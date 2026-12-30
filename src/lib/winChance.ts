import type { MoveClass, Score } from './types'

/**
 * Centipawns -> win chance, using the curve Lichess fitted to real games.
 * Losing a pawn when equal matters; losing one when a queen up barely does.
 */
export function winChance(score: Score): number {
  if (score.mate !== undefined) return score.mate > 0 ? 100 : 0
  const cp = Math.max(-1500, Math.min(1500, score.cp ?? 0))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

/** How much of a move's quality survived, 0-100. Same formula as Lichess. */
export function moveAccuracy(drop: number): number {
  const raw = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669
  return Math.max(0, Math.min(100, raw))
}

export const THRESHOLD = { inaccuracy: 5, mistake: 10, blunder: 15 } as const

export function classify(drop: number, isBest: boolean): MoveClass {
  if (isBest) return 'best'
  if (drop >= THRESHOLD.blunder) return 'blunder'
  if (drop >= THRESHOLD.mistake) return 'mistake'
  if (drop >= THRESHOLD.inaccuracy) return 'inaccuracy'
  return drop < 1 ? 'best' : 'good'
}

/**
 * Whole-game accuracy: the average of a volatility-weighted mean (sharp moments count
 * for more) and a harmonic mean (one disaster drags you down). `curve` is White's win
 * chance at every position including the start.
 */
export function gameAccuracy(curve: number[], color: 'w' | 'b'): number {
  const plies = curve.length - 1
  if (plies < 1) return 100
  const size = Math.max(2, Math.min(8, Math.floor(plies / 10)))

  const accuracies: number[] = []
  const weights: number[] = []
  for (let ply = 0; ply < plies; ply++) {
    if ((ply % 2 === 0 ? 'w' : 'b') !== color) continue
    const before = color === 'w' ? curve[ply] : 100 - curve[ply]
    const after = color === 'w' ? curve[ply + 1] : 100 - curve[ply + 1]
    accuracies.push(moveAccuracy(Math.max(0, before - after)))
    const from = Math.max(0, Math.min(ply + 2 - size, curve.length - size))
    weights.push(Math.max(0.5, Math.min(12, deviation(curve.slice(from, from + size)))))
  }
  if (!accuracies.length) return 100

  const total = weights.reduce((a, b) => a + b, 0)
  const weighted = accuracies.reduce((sum, a, i) => sum + a * weights[i], 0) / total
  const harmonic = accuracies.length / accuracies.reduce((sum, a) => sum + 1 / Math.max(a, 1), 0)
  return (weighted + harmonic) / 2
}

function deviation(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((sum, x) => sum + (x - mean) ** 2, 0) / xs.length)
}
