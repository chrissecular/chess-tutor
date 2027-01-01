import { Chess } from 'chess.js'
import { afterAll, describe, expect, it } from 'vitest'
import bookData from '../src/data/book.json'
import { analyseGame } from '../src/lib/analyse'
import { makeBook } from '../src/lib/book'
import { toGame, type RawGame } from '../src/lib/chesscom'
import { EnginePool } from '../src/lib/engine'
import { GRADE, GRADES, gradesOf, lookForOthers, slipOf, tally } from '../src/lib/grade'
import type { Analysis, MoveReview } from '../src/lib/types'
import { classify } from '../src/lib/winChance'
import archive from './fixtures/archive.json'
import { nodeTransport } from './support/nodeEngine'

/** One move from a position, as the analysis would save it. Chances are the mover's. */
function move(fen: string, san: string, best: string, before: number, after: number, over: Partial<MoveReview> = {}): MoveReview {
  const uci = (s: string) => {
    const m = new Chess(fen).move(s)
    return m.from + m.to + (m.promotion ?? '')
  }
  const top = san === best
  const drop = top ? 0 : Math.max(0, before - after)
  return {
    ply: 0, color: fen.split(' ')[1], san, uci: uci(san), bestUci: uci(best), fen, before, after, drop,
    cls: classify(drop, top), bestLine: [best], reply: [], replyUci: null, phase: 'middlegame', ...over,
  } as MoveReview
}
/** The grade of the last move, after whatever came before it. */
const grade = (moves: MoveReview[], other: number | null = null) => {
  const all = moves.map((m, ply) => ({ ...m, ply }))
  return gradesOf({ moves: all, others: all.map((_, i) => (i === all.length - 1 ? other : null)) } as Analysis).at(-1)
}

const START = new Chess().fen()
/** White's queen comes to c7, where Black's can take it: the pawn that takes back then queens. */
const DEFLECT = '2q3k1/Pp2Qpp1/1pp2r1p/3P4/2nPB3/6P1/P1N2P1P/6K1 w - - 5 27'

describe('what a move is called', () => {
  it('goes by how much it cost', () => {
    const quiet = (after: number, before = 60) => grade([move(START, 'a3', 'e4', before, after)])
    expect(grade([move(START, 'e4', 'e4', 55, 54)])).toBe('best')
    expect(quiet(59)).toBe('excellent')
    expect(quiet(57)).toBe('good')
    expect(quiet(53)).toBe('inaccuracy')
    expect(quiet(48)).toBe('mistake')
    expect(quiet(40)).toBe('blunder')
  })
  it('leaves book and only moves as they are', () => {
    expect(grade([move(START, 'a3', 'e4', 60, 59, { cls: 'book' })])).toBe('book')
    expect(grade([move(START, 'e4', 'e4', 60, 60, { cls: 'forced' })])).toBe('forced')
  })
  it('is great when nothing else would do', () => {
    const only = move(START, 'e4', 'e4', 60, 60)
    expect(grade([only], 49)).toBe('great')
    expect(grade([only], 55)).toBe('best')
    // Before the engine has looked at the others.
    expect(grade([only], null)).toBe('best')
  })
  it('isn’t great for taking back, or for taking something left there', () => {
    const traded = new Chess()
    for (const san of ['e4', 'd5']) traded.move(san)
    const takes = move(traded.fen(), 'exd5', 'exd5', 60, 40)
    traded.move('exd5')
    expect(grade([takes, move(traded.fen(), 'Qxd5', 'Qxd5', 50, 50)], 30)).toBe('best')
    const free = 'rnb1kbnr/p1p2ppp/8/1p1qp3/3P4/5Q2/PPP2PPP/RNB1KBNR w KQkq - 0 5'
    expect(grade([move(free, 'Qxd5', 'Qxd5', 97, 96)], 67)).toBe('best')
  })
  it('is brilliant when the best move offers a piece, and the game wasn’t already won', () => {
    const offer = move(DEFLECT, 'Qc7', 'Qc7', 92, 96)
    expect(grade([offer], 85)).toBe('brilliant')
    expect(grade([offer], 95)).toBe('best')
    // The same offer when it doesn't work.
    expect(grade([move(DEFLECT, 'Qc7', 'Qe8+', 92, 60)])).toBe('blunder')
  })
  it('is tricky when a small slip sets a hard problem the best move didn’t', () => {
    const fen = 'rn3rk1/pb1nqppp/1p1bp3/2ppN3/3P4/2PBPQB1/PP1N1PPP/R3K2R w KQ - 8 11'
    expect(grade([move(fen, 'Nec4', 'Qe2', 52, 48)])).toBe('tricky')
    // In a lost game it's only desperate.
    expect(grade([move(fen, 'Nec4', 'Qe2', 12, 8)])).toBe('good')
  })
})

describe('a miss', () => {
  const slip = (before: number, after: number) => move(START, 'a3', 'e4', before, after)
  const answer = (before: number, after: number) => move(new Chess(START.replace(' w ', ' b ')).fen(), 'a6', 'e5', before, after)
  it('hands back what the other side had just given away', () => {
    // They drop from 55 to 30, which takes you from 45 to 70. Then you fall back to where you were.
    expect(slipOf(answer(70, 45), slip(55, 30))).toBe('miss')
    expect(grade([slip(55, 30), answer(70, 45)])).toBe('miss')
  })
  it('is a mistake of your own if you end up worse than before their slip', () => {
    expect(slipOf(answer(70, 20), slip(55, 30))).toBe('blunder')
  })
  it('needs a slip to miss, and something to gain', () => {
    expect(slipOf(answer(70, 58), slip(35, 30))).toBe('mistake')
    expect(slipOf(answer(25, 12), slip(90, 75))).toBe('mistake')
    expect(slipOf(answer(70, 68), slip(55, 30))).toBeNull()
  })
})

describe('the stats for a real game', () => {
  const pool = new EnginePool(4, nodeTransport)
  afterAll(() => pool.close())
  it('count every move of both sides once', async () => {
    const [game] = (archive.games as RawGame[]).flatMap((g) => toGame(g, 'sampleplayer') ?? [])
    const checked = await analyseGame(game, pool, makeBook(bookData))
    const others = await lookForOthers(checked, pool)
    expect(others).toHaveLength(checked.moves.length)
    expect(others.some((o) => o !== null)).toBe(true)
    const analysis = { ...checked, others }
    const [w, b] = [tally(analysis, 'w'), tally(analysis, 'b')]
    const sum = (t: Record<string, number>) => Object.values(t).reduce((a, n) => a + n, 0)
    expect([sum(w), sum(b)]).toEqual([Math.ceil(game.sans.length / 2), Math.floor(game.sans.length / 2)])
    // Misses are mistakes and blunders under another name.
    const slips = checked.moves.filter((m) => m.cls === 'mistake' || m.cls === 'blunder').length
    expect([w, b].reduce((n, t) => n + t.mistake + t.miss + t.blunder, 0)).toBe(slips)
  })
  it('has a name and a meaning for every kind of move', () => {
    for (const g of GRADES) expect(GRADE[g].label && GRADE[g].name && GRADE[g].means).toBeTruthy()
  })
})
