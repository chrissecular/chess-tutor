import { Chess } from 'chess.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Engine } from '../src/lib/engine'
import { explain } from '../src/lib/explain'
import { diagnose, exchange, forkTargets, materialSwing } from '../src/lib/tactics'
import type { Motif, MoveReview, Phase } from '../src/lib/types'
import { nodeTransport } from './support/nodeEngine'

describe('exchange', () => {
  it('wins an undefended piece outright', () => {
    expect(exchange('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'd5', 'w')).toBe(3)
  })
  it('refuses to take when the recapture costs more', () => {
    expect(exchange('4k3/8/4p3/3n4/8/8/8/3QK3 w - - 0 1', 'd5', 'w')).toBe(0)
    expect(exchange('4k3/8/4p3/3n4/8/8/8/3QK3 w - - 0 1', 'd5', 'w', 'd1')).toBe(-6)
  })
  it('sees attackers lined up behind each other', () => {
    expect(exchange('3rk3/8/8/3p4/8/8/3R4/3RK3 w - - 0 1', 'd5', 'w')).toBe(1)
  })
  it('does not let the king capture into check', () => {
    expect(exchange('8/8/8/3k4/4p3/3P1P2/8/4K3 b - - 0 1', 'd3', 'b')).toBe(1)
    expect(exchange('8/8/2p5/3n4/4K3/8/8/4k3 w - - 0 1', 'd5', 'w')).toBe(0)
  })
})

describe('forkTargets', () => {
  it('finds king and rook under a knight', () => {
    const targets = forkTargets('r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1', 'c7')
    expect(targets.map((t) => t.piece)).toEqual(['k', 'r'])
  })
  it('ignores defended pieces of equal value', () => {
    expect(forkTargets('4k3/8/1p6/n7/8/1N6/8/4K3 b - - 0 1', 'b3')).toEqual([])
  })
})

describe('materialSwing', () => {
  it('does not count a capture that is taken straight back', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    expect(materialSwing(fen, ['e4d5', 'd8d5'], 'w', 6)).toBe(0)
  })
})

describe('diagnose, with the real engine', () => {
  let engine: Engine
  beforeAll(() => void (engine = new Engine(nodeTransport())))
  afterAll(() => engine.close())

  async function judge(setup: string, san: string, phase: Phase = 'middlegame'): Promise<Motif> {
    const chess = setup.includes('/') ? new Chess(setup) : new Chess()
    if (!setup.includes('/')) for (const m of setup.split(' ')) chess.move(m)
    const fen = chess.fen()
    const before = await engine.search(fen, { depth: 14 })
    const move = chess.move(san)
    const fenAfter = chess.fen()
    const after = await engine.search(fenAfter, { depth: 14 })
    const s = after.lines[0].score
    return diagnose({
      fen,
      fenAfter,
      color: move.color,
      uci: move.from + move.to,
      phase,
      before: before.lines[0].score,
      bestPv: before.lines[0].pv,
      after: s.mate !== undefined ? { mate: -s.mate } : { cp: -s.cp! },
      replyPv: after.lines[0].pv,
    })
  }

  it('spots a queen moved where a pawn takes it', async () => {
    const m = await judge('e4 e5 Nf3 Nc6 Bc4 d6', 'Nxe5')
    expect(m).toMatchObject({ kind: 'bad-trade', leak: 'hanging', piece: 'n', square: 'e5' })
    const q = await judge('e4 e5 Qh5 Nc6', 'Qg5')
    expect(q).toMatchObject({ kind: 'moved-into-danger', piece: 'q', square: 'g5' })
  })
  it('spots a threat that was ignored', async () => {
    const m = await judge('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 Na5 O-O Nxb3 axb3 g6 d4 exd4 Nxd4 Bg7 Nf3 c5 Nc3 b4', 'h3')
    expect(m).toMatchObject({ kind: 'ignored-threat', piece: 'n', square: 'c3' })
  })
  it('does not blame the move for a piece that was already hanging, even in check', async () => {
    // The knight on d3 checks the king and hits the queen. The king never guarded f4.
    const m = await judge('r3kb1r/1pp2ppp/p7/3q2P1/5Q2/2Nn3P/bPPP1P2/R1B1K1R1 w Qkq - 0 15', 'Kd1')
    expect(m).toMatchObject({ kind: 'ignored-threat', piece: 'q', square: 'f4' })
  })
  it('spots mate in one, missed and allowed', async () => {
    expect(await judge('e4 e5 Bc4 Nc6 Qh5 Nf6', 'Qg5')).toMatchObject({ kind: 'missed-mate', mateIn: 1 })
    expect(await judge('e4 e5 Bc4 Nc6 Qh5', 'Nf6')).toMatchObject({ kind: 'allowed-mate', mateIn: 1 })
  })
  it('spots a knight fork that was allowed', async () => {
    const m = await judge('r3k2r/ppp2ppp/8/3N4/8/8/PPP2PPP/4K3 b kq - 0 1', 'h6')
    expect(m).toMatchObject({ kind: 'allowed-fork', leak: 'tactics', piece: 'n', square: 'c7' })
    expect(m.targets?.map((t) => t.piece)).toEqual(['k', 'r'])
  })
  it('spots a free piece left on the board', async () => {
    const m = await judge('e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4', 'a6')
    expect(m).toMatchObject({ kind: 'missed-capture', leak: 'missed', piece: 'n', square: 'd4' })
  })
})

describe('explaining a dropped pawn', () => {
  const move = (motif: Partial<Motif>, reply: string[]) =>
    ({ san: 'Bb3', bestLine: ['c3'], reply, motif: { kind: 'lost-pawn', leak: 'plan', square: 'b3', material: 1, ...motif } }) as MoveReview

  it('says so when a pawn is simply taken', () => {
    expect(explain(move({ piece: 'p' }, ['Nxb3']))!.body).toBe('Nxb3 wins the pawn on b3. c3 held on to it.')
  })
  it('does not call a bishop a pawn when pieces are swapped off on the way', () => {
    const swapped = move({ piece: 'b' }, ['Nxb3', 'cxb3', 'Nxe4'])
    expect(explain(swapped)!.body).toBe('Nxb3 starts a run of trades that leaves you a pawn down: Nxb3 cxb3 Nxe4. c3 avoided it.')
    expect(explain(swapped, 'KnightOwl')!.body).toContain('leaves KnightOwl a pawn down')
  })
})
