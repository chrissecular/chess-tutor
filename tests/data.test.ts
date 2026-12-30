import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import bookData from '../src/data/book.json'
import { makeBook } from '../src/lib/book'
import { openingFamily, openingFromUrl, toGame, type RawGame } from '../src/lib/chesscom'
import { parseInfo } from '../src/lib/engine'
import { parsePgn, parseTimeControl, timeControlLabel } from '../src/lib/pgn'
import { classify, gameAccuracy, moveAccuracy, winChance } from '../src/lib/winChance'

const RAW: RawGame = {
  url: 'https://www.chess.com/game/live/1',
  uuid: 'abc',
  pgn: `[Event "Live Chess"]
[ECOUrl "https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.Ng5-d5"]

1. e4 {[%clk 0:09:58.1]} 1... e5 {[%clk 0:09:57]} 2. Nf3! {[%clk 0:09:50]} (2. f4 exf4 (2... d5)) 2... Nc6 $1 3. Bc4 Nf6 0-1
`,
  end_time: 1700000000,
  time_class: 'rapid',
  time_control: '600',
  rated: true,
  rules: 'chess',
  white: { username: 'Me', rating: 800, result: 'resigned' },
  black: { username: 'Them', rating: 820, result: 'win' },
}

describe('PGN', () => {
  it('keeps the main line and clocks, drops variations and glyphs', () => {
    const { sans, clocks } = parsePgn(RAW.pgn!)
    expect(sans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'])
    expect(clocks).toEqual([598.1, 597, 590, null, null, null])
  })
  it('reads time controls', () => {
    expect(parseTimeControl('180+2')).toEqual({ base: 180, increment: 2 })
    expect(parseTimeControl('1/86400')).toBeNull()
    expect(['180+2', '600', '30', '1/86400'].map(timeControlLabel)).toEqual(['3 | 2', '10 min', '30 sec', 'Daily'])
  })
})

describe('chess.com games', () => {
  it('reads a game from your side, whatever the capitalisation', () => {
    const g = toGame(RAW, 'ME')!
    expect(g).toMatchObject({ me: 'w', outcome: 'loss', how: 'resigned', opening: 'Italian Game Two Knights Defense' })
    expect(toGame(RAW, 'them')).toMatchObject({ me: 'b', outcome: 'win', how: 'resigned' })
  })
  it('skips variants and games you were not in', () => {
    expect(toGame({ ...RAW, rules: 'chess960' }, 'me')).toBeNull()
    expect(toGame(RAW, 'someone')).toBeNull()
  })
  it('names openings', () => {
    const url = (s: string) => openingFromUrl(`https://www.chess.com/openings/${s}`)
    expect(url('Caro-Kann-Defense-Advance-Variation-3...Bf5')).toBe('Caro-Kann Defense Advance Variation')
    expect(url('Undefined')).toBeNull()
    expect(openingFamily('Italian Game Two Knights Defense')).toBe('Italian Game')
    expect(openingFamily("Queen's Gambit Declined Exchange")).toBe("Queen's Gambit Declined")
    expect(openingFamily('Sicilian Defense Open')).toBe('Sicilian Defense')
  })
})

describe('book', () => {
  it('knows named positions and transpositions, and when you leave it', () => {
    const book = makeBook(bookData)
    const at = (moves: string) => {
      const c = new Chess()
      for (const m of moves.split(' ')) c.move(m)
      return c.fen()
    }
    expect(book.name(at('e4 e5 Nf3 Nc6 Bc4'))?.name).toBe('Italian Game')
    expect(book.has(at('Nf3 Nc6 e4 e5 Bc4'))).toBe(true)
    expect(book.has(at('e4 e5 Qh5 Ke7'))).toBe(false)
  })
})

describe('scoring', () => {
  it('maps centipawns to win chance', () => {
    expect(winChance({ cp: 0 })).toBe(50)
    expect(winChance({ cp: 100 })).toBeCloseTo(59.1, 1)
    expect(winChance({ mate: 3 })).toBe(100)
    expect(winChance({ mate: 0 })).toBe(0)
  })
  it('grades moves', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 0)
    expect([0.5, 3, 6, 12, 30].map((d) => classify(d, false))).toEqual(['best', 'good', 'inaccuracy', 'mistake', 'blunder'])
  })
  it('punishes only the side that slipped', () => {
    const curve = [50, 50, 50, 50, 90, 90, 90, 90, 90, 90, 90, 90]
    expect(gameAccuracy(curve, 'w')).toBeGreaterThan(98)
    expect(gameAccuracy(curve, 'b')).toBeLessThan(80)
  })
  it('reads engine output and ignores bound scores', () => {
    expect(parseInfo('info depth 12 seldepth 16 multipv 1 score cp -34 nodes 1 pv e7e5 g1f3')).toEqual({
      index: 0,
      depth: 12,
      line: { score: { cp: -34 }, pv: ['e7e5', 'g1f3'] },
    })
    expect(parseInfo('info depth 12 score cp 20 lowerbound nodes 1 pv e7e5')).toBeNull()
  })
})
