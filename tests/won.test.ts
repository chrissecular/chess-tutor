import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { toGame, type RawGame } from '../src/lib/chesscom'
import type { Analysis, Game } from '../src/lib/types'
import { howToWin, lastHold, letSlip, positionAt } from '../src/lib/won'
import archive from './fixtures/archive.json'

const game = (id: string, over: Partial<Game> = {}) => ({ id, me: 'w', outcome: 'loss', how: 'timeout', sans: [], ...over }) as Game
/** White's win chance at every position, as the analysis keeps it. */
const curve = (...white: number[]) => ({ curve: white, moves: [] }) as unknown as Analysis

describe('where a game was last yours to win', () => {
  it('is your last turn while you were winning', () => {
    // White to move at 0, 2, 4 and 6. The win goes with the move at 4.
    expect(lastHold(game('a'), curve(50, 50, 90, 91, 93, 40, 42, 20))).toEqual({ ply: 4, chance: 93 })
  })
  it('works from Black’s side too', () => {
    expect(lastHold(game('a', { me: 'b' }), curve(50, 10, 12, 8, 60, 61))).toEqual({ ply: 3, chance: 92 })
  })
  it('is the very end when you ran out of time in a winning position', () => {
    expect(lastHold(game('a'), curve(50, 50, 90, 90, 95))).toEqual({ ply: 4, chance: 95 })
  })
  it('leaves out a chance that lasted one move', () => {
    expect(lastHold(game('a'), curve(50, 50, 97, 45, 44, 40, 41))).toBeNull()
    // The other side's turn doesn't count as holding on.
    expect(lastHold(game('a'), curve(50, 95, 97, 95, 50, 50))).toBeNull()
  })
  it('goes by the last spell, however many there were', () => {
    expect(lastHold(game('a'), curve(50, 50, 90, 90, 90, 50, 50, 50, 88, 88, 86, 30, 30))).toEqual({ ply: 10, chance: 86 })
  })
})

describe('games that got away', () => {
  it('are the ones you were winning and didn’t win, drawn ones included', () => {
    const held = curve(50, 50, 90, 91, 93, 40, 42)
    const games = [game('lost'), game('won', { outcome: 'win' }), game('drawn', { outcome: 'draw' }), game('never'), game('unchecked')]
    const analyses = new Map([['lost', held], ['won', held], ['drawn', held], ['never', curve(50, 40, 30, 20)]])
    const found = letSlip(games, analyses)
    expect(found).toMatchObject({ checked: 4, winning: 3 })
    expect(found.slipped.map((s) => [s.game.id, s.ply])).toEqual([['lost', 4], ['drawn', 4]])
  })
})

describe('the board to take over', () => {
  const games = (archive.games as RawGame[]).flatMap((g) => toGame(g, 'sampleplayer') ?? [])
  it('is the game’s own position at any move, first to last', () => {
    const [real] = games
    const chess = new Chess()
    expect(positionAt(real, 0)).toEqual({ fen: chess.fen(), last: null })
    real.sans.forEach((san, i) => {
      const { from, to } = chess.move(san)
      expect(positionAt(real, i + 1)).toEqual({ fen: chess.fen(), last: { from, to } })
    })
  })
})

describe('what to keep in mind', () => {
  const say = (board: string, me: 'w' | 'b' = 'w') => howToWin(`${board} ${me} - - 0 1`, me)
  it('warns about stalemate once they only have a king', () => {
    expect(say('7k/8/5K2/8/8/8/8/6Q1')).toContain('stalemate')
    expect(say('7K/8/5k2/8/8/8/8/6q1', 'b')).toContain('stalemate')
  })
  it('names what you’re up, and says to swap pieces', () => {
    const rookUp = say('r1bq1rk1/ppp2ppp/2n2n2/8/8/2N2N2/PPP2PPP/R1BQRRK1'.replace('RRK1', 'RK1').replace('r1bq1rk1', '2bq1rk1'))
    expect(rookUp).toBe('You’re a rook up. Swap pieces, not pawns. Every trade makes your extra material count for more.')
    expect(say('r1bq1rk1/ppp2ppp/8/8/8/2N2N2/PPP2PPP/R1BQ1RK1')).toContain('two knights up')
  })
  it('calls a mixed lead what it is', () => {
    // A rook for a bishop, and a pawn.
    expect(say('r1bqrbk1/pp3ppp/8/8/8/8/PPP2PPP/R1BQRRK1')).toContain('ahead on material')
  })
  it('turns to the king and pawns in an endgame', () => {
    expect(say('3k4/8/8/6Pp/2K4P/8/1R6/8')).toContain('Bring your king up')
    expect(say('3k4/8/8/7p/2K5/8/1R6/8')).toContain('give mate')
    expect(say('3k4/3p4/8/8/2K5/2P5/8/8')).toContain('Material is level')
  })
  it('points at their king when you’re winning without extra material', () => {
    expect(say('r1bq1rk1/ppp2ppp/2n2n2/8/8/2N2N2/PPP2PPP/R1BQ1RK1')).toContain('check and capture')
  })
})
