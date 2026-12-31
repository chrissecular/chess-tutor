import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { explain } from '../src/lib/explain'
import { reason, threats } from '../src/lib/why'
import type { MoveReview, Phase } from '../src/lib/types'

/** A mistake nothing simple explains, as it is saved: the move, the better line, and the answer to it. */
function slip(fen: string, san: string, best: string, reply: string, { before = 60, after = 40, phase = 'middlegame' as Phase } = {}): MoveReview {
  const uci = (from: string, move: string) => {
    const m = new Chess(from).move(move)
    return m.from + m.to + (m.promotion ?? '')
  }
  const next = new Chess(fen)
  const { color } = next.move(san)
  const [bestLine, replies] = [best.split(' '), reply.split(' ')]
  return {
    ply: 40, color, san, uci: uci(fen, san), fen, before, after, drop: before - after, cls: 'mistake', phase,
    bestLine, bestUci: uci(fen, bestLine[0]), reply: replies, replyUci: uci(next.fen(), replies[0]),
    motif: { kind: 'drift', leak: 'plan' }, clock: null, spent: null,
  }
}

describe('threats', () => {
  it('finds what a side could take if left alone', () => {
    expect(threats('4k3/8/8/8/8/5n2/8/3KR3 w - - 0 1', 'b')).toMatchObject([{ kind: 'win', piece: 'r', to: 'e1' }])
  })
  it('leaves out captures that cost more than they win', () => {
    expect(threats('4k3/8/4p3/3n4/8/8/8/3QK3 b - - 0 1', 'w')).toEqual([])
  })
})

describe('mistakes with no single capture behind them', () => {
  // g4 blocks the queen's view of f3, and the knight goes there.
  const shut = slip('r3r1k1/pp1q2pb/2pb1pNp/3p1P1Q/3n4/P1N4P/1PPB2P1/1K1RR3 w - - 3 23', 'g4', 'Rf1 Bc5 g4 b5', 'Nf3 Rf1 Bxg6 Qxg6', { before: 35, after: 21 })

  it('says which of your own pieces the move got in the way of', () => {
    expect(reason(shut)).toMatchObject({ kind: 'allowed-threat', at: 'f3', how: 'covered', lost: { piece: 'q', by: 'blocked' }, threats: [{ piece: 'r', to: 'e1' }] })
    expect(explain(shut)!.body).toBe('g4 shut your queen out of f3. Now Nf3 attacks your rook on e1. Rf1 keeps f3 covered.')
  })
  it('sees a mate threat that was passed up', () => {
    const missed = slip('r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3', 'f3', 'Bc4 g6 Qf3 Nf6', 'Be7 Nc3 g6 Qh3', { phase: 'opening' })
    expect(reason(missed)).toMatchObject({ kind: 'missed-threat', threats: [{ kind: 'mate', san: 'Qxf7#' }] })
  })
  it('sees a pawn left on the board', () => {
    const left = slip('r1bqkbnr/pp1ppppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4', 'Nbd2', 'Nxd4 e5 Nb5 d6', 'e5 Bc4 Be7 Bd5', { phase: 'opening' })
    expect(reason(left)).toEqual({ kind: 'free', square: 'd4', worse: false })
  })
  it('sees a king about to be chased', () => {
    const open = slip('rnb2bnr/pp2kppp/1q6/1B1pP3/2Pp3N/8/PP3PPP/R1BQ1RK1 b - c3 0 11', 'dxc4', 'Nc6 Nf3 Ke8 e6', 'Bg5+ f6 exf6+ gxf6 Re1+ Kd8 Re8+ Kc7', { before: 67, after: 28 })
    expect(reason(open)).toEqual({ kind: 'hunt', mine: false, plies: 7 })
  })
  it('does not blame a threat the better move would have allowed too', () => {
    // Black can chase the knight whatever White does on the other side.
    const quiet = slip('4k3/p6p/1p6/8/3N4/8/P6P/4K3 w - - 0 1', 'a3', 'h3 Kd7 h4 Kd6', 'Kd7 a4 a5 Kd2', { phase: 'endgame' })
    expect(reason(quiet).kind).toBe('idea')
  })
  it('admits it when nothing concrete happened', () => {
    const quiet = slip('4k3/p6p/1p6/8/8/1P6/P6P/4K3 w - - 0 1', 'h3', 'a3 Kd7 b4 Kd6', 'a5 a4 Kd7 Kd2', { phase: 'endgame' })
    expect(explain(quiet)!.body).toContain('Nothing is lost on the spot after h3')
  })
  it('ignores a material count the score does not back up', () => {
    // The saved line stops with White a knight up, but the score says that isn't the end of it.
    const fen = '4k3/8/8/3p4/8/2N5/8/3RK3 w - - 0 1'
    const small = slip(fen, 'Kf2', 'Nxd5 Kd7 Ke2 Kc6', 'd4 Kf3 dxc3 Ke2', { before: 52, after: 46 })
    expect(reason(small).kind).not.toBe('costs')
  })
  it('follows the engine’s line to the pawn it wins, and only when nothing wins it back', () => {
    const fen = 'r3r2k/pp2n1pb/2pb1p1p/q2p4/3P3N/P1N4P/1PPBQPP1/1K1R1R2 w - - 7 18'
    const best = 'Ne4 Qc7 Nxd6 Qxd6 Rfe1 Qd7 Qe6 Qxe6'
    const slow = slip(fen, 'Rfe1', best, 'Qb6 Bc1 Bxa3 Qf3 Bb4 Re6 Rf8 g4', { before: 50, after: 36 })
    expect(reason(slow)).toMatchObject({ kind: 'costs', material: 1 })
    // Stop the line where White can still take the bishop back, and it proves nothing.
    expect(reason({ ...slow, reply: slow.reply.slice(0, 3) }).kind).not.toBe('costs')
    expect(reason({ ...slow, cls: 'inaccuracy' }).kind).not.toBe('costs')
  })
})
