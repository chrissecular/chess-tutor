import type { PieceKind } from '../../lib/pieceShapes'
import type { Color } from '../../lib/types'

export interface Tracked {
  id: number
  kind: PieceKind
  color: Color
  square: string
}
export interface Step {
  from: string
  to: string
}

let nextId = 1

export function placement(fen: string): Omit<Tracked, 'id'>[] {
  const out: Omit<Tracked, 'id'>[] = []
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let file = 0
    for (const ch of row) {
      if (/\d/.test(ch)) file += +ch
      else {
        out.push({
          kind: ch.toLowerCase() as PieceKind,
          color: ch === ch.toLowerCase() ? 'b' : 'w',
          square: 'abcdefgh'[file++] + (8 - r),
        })
      }
    }
  })
  return out
}

const distance = (a: string, b: string) =>
  Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), a.charCodeAt(1) - b.charCodeAt(1))

/**
 * Carries piece identities from one position to the next, so pieces slide instead of
 * blinking. The move hint settles which rook or knight actually moved.
 */
export function follow(old: Tracked[], fen: string, hint?: Step | null): Tracked[] {
  const wanted = placement(fen)
  const pool = new Set(old)
  const next: (Tracked | null)[] = wanted.map((w) => {
    const same = old.find((o) => o.square === w.square && o.kind === w.kind && o.color === w.color)
    if (same) pool.delete(same)
    return same ?? null
  })

  wanted.forEach((w, i) => {
    if (next[i]) return
    const candidates = [...pool].filter((o) => o.color === w.color)
    // Works in both directions, so stepping backwards animates too.
    const hinted = candidates.find(
      (o) =>
        hint &&
        ((o.square === hint.from && w.square === hint.to) || (o.square === hint.to && w.square === hint.from)) &&
        (o.kind === w.kind || o.kind === 'p' || w.kind === 'p'),
    )
    const nearest = candidates
      .filter((o) => o.kind === w.kind)
      .toSorted((a, b) => distance(a.square, w.square) - distance(b.square, w.square))[0]
    const match = hinted ?? nearest
    if (match) pool.delete(match)
    next[i] = { ...w, id: match?.id ?? nextId++ }
  })
  return (next as Tracked[]).toSorted((a, b) => a.id - b.id)
}
