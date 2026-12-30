import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { follow } from '../src/components/board/track'
import { lessonFor, OPENINGS } from '../src/data/openings'

describe('opening lessons', () => {
  it.each(OPENINGS.flatMap((o) => o.lines.map((l) => [`${o.id}/${l.id}`, o, l] as const)))('%s is playable', (_, o, l) => {
    const chess = new Chess()
    for (const m of l.moves) {
      expect(chess.move(m.san).san).toBe(m.san)
      expect(m.note.length).toBeGreaterThan(0)
    }
    // The student always gets the last word.
    expect(l.moves.length % 2 === 1 ? 'w' : 'b').toBe(o.side)
  })
  it('matches openings from your games to the lesson for your side', () => {
    expect(lessonFor('Italian Game', 'w')?.id).toBe('italian')
    expect(lessonFor('Italian Game', 'b')).toBeUndefined()
    expect(lessonFor('Sicilian Defense', 'b')?.id).toBe('dragon')
    expect(lessonFor("Queen's Gambit Declined", 'b')?.id).toBe('qgd')
    expect(lessonFor("King's Indian Defense", 'b')?.id).toBe('kings-indian')
  })
})

describe('board animation', () => {
  const start = () => follow([], new Chess().fen())
  const idAt = (pieces: ReturnType<typeof follow>, square: string) => pieces.find((p) => p.square === square)?.id

  it('keeps each piece itself, forwards and backwards', () => {
    const chess = new Chess()
    const before = start()
    chess.move('Nf3')
    const after = follow(before, chess.fen(), { from: 'g1', to: 'f3' })
    expect(idAt(after, 'f3')).toBe(idAt(before, 'g1'))
    const back = follow(after, new Chess().fen(), { from: 'g1', to: 'f3' })
    expect(idAt(back, 'g1')).toBe(idAt(before, 'g1'))
    expect(new Set(after.map((p) => p.id)).size).toBe(32)
  })
  it('moves both pieces when castling, drops the captured one, and promotes in place', () => {
    const castle = new Chess('4k3/8/8/8/8/8/8/4K2R w K - 0 1')
    const a = follow([], castle.fen())
    castle.move('O-O')
    const b = follow(a, castle.fen(), { from: 'e1', to: 'g1' })
    expect([idAt(b, 'g1'), idAt(b, 'f1')]).toEqual([idAt(a, 'e1'), idAt(a, 'h1')])

    const promo = new Chess('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1')
    const c = follow([], promo.fen())
    promo.move('axb8=Q')
    const d = follow(c, promo.fen(), { from: 'a7', to: 'b8' })
    expect(idAt(d, 'b8')).toBe(idAt(c, 'a7'))
    expect(d).toHaveLength(3)
  })
})
