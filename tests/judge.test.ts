import { Chess } from 'chess.js'
import { afterAll, describe, expect, it } from 'vitest'
import { EnginePool } from '../src/lib/engine'
import { judge, lesson, weigh } from '../src/lib/judge'
import type { MoveReview } from '../src/lib/types'
import { nodeTransport } from './support/nodeEngine'

/** White hung the queen on h5 with 3.Qh5?? when 3.Nf3 or plenty else was fine. */
const blunder: MoveReview = {
  ply: 4,
  color: 'w',
  san: 'Qh5',
  uci: 'd1h5',
  fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3',
  before: 53,
  after: 6,
  drop: 47,
  cls: 'blunder',
  phase: 'opening',
  bestLine: ['d3'],
  bestUci: 'd2d3',
  reply: ['Nxh5'],
  replyUci: 'f6h5',
  motif: { kind: 'moved-into-danger', leak: 'hanging', piece: 'q', square: 'h5' } as MoveReview['motif'],
  clock: null,
  spent: null,
}

describe('a second go at a blunder', () => {
  const pool = new EnginePool(1, nodeTransport)
  afterAll(() => pool.close())

  it('takes the engine’s move, or any other that holds up', async () => {
    expect(await judge(blunder, { from: 'd2', to: 'd3' }, pool)).toMatchObject({ right: true, chance: 53 })
    expect((await judge(blunder, { from: 'b1', to: 'c3' }, pool)).right).toBe(true)
  })
  it('turns down the same blunder and new ones, and shows the answer to fear', async () => {
    const same = await judge(blunder, { from: 'd1', to: 'h5' }, pool)
    expect(same).toMatchObject({ right: false, chance: 6, reply: 'f6h5' })
    expect(same.note).toContain('last time')
    const other = await judge(blunder, { from: 'c4', to: 'f7' }, pool)
    expect(other).toMatchObject({ right: false, reply: 'e8f7' })
    expect(other.note).toMatch(/^Bxf7\+ drops you from 53% to \d+%\.$/)
  })
  it('always takes checkmate, and turns down stalemate when you were winning', async () => {
    const mate = { ...blunder, fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', bestUci: 'a1b1', uci: 'g1f1' }
    expect(await judge(mate, { from: 'a1', to: 'a8' }, pool)).toEqual({ right: true, chance: 100 })
    const winning = { ...blunder, fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', before: 99, bestUci: 'g1g7', uci: 'g1a1' }
    expect(await judge(winning, { from: 'g1', to: 'g6' }, pool)).toMatchObject({ right: false, chance: 50 })
  })
  it('credits a good move that wasn’t the first choice', () => {
    expect(lesson(blunder, 'Nc3', true).body).toMatch(/^Nc3 works too\. The engine’s first choice was d3\. /)
    expect(lesson(blunder, 'd3', true).body).not.toContain('works too')
  })
})

describe('a move played against Stockfish', () => {
  const pool = new EnginePool(1, nodeTransport)
  afterAll(() => pool.close())
  const after = (san: string) => {
    const next = new Chess(blunder.fen)
    next.move(san)
    return next
  }

  it('measures what it cost', async () => {
    const verdict = await weigh(blunder.fen, after('Qh5'), pool, new AbortController().signal)
    expect(verdict!.was - verdict!.now).toBeGreaterThan(30)
  })
  it('says nothing about one you took back, and still answers for the next', async () => {
    const abort = new AbortController()
    const undone = weigh(blunder.fen, after('Qh5'), pool, abort.signal)
    abort.abort()
    expect(await undone).toBeNull()
    const verdict = await weigh(blunder.fen, after('d3'), pool, new AbortController().signal)
    expect(verdict!.was - verdict!.now).toBeLessThan(5)
  })
})
