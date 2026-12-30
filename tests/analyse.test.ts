import { afterAll, describe, expect, it } from 'vitest'
import bookData from '../src/data/book.json'
import { analyseGame } from '../src/lib/analyse'
import { makeBook } from '../src/lib/book'
import { toGame, type RawGame } from '../src/lib/chesscom'
import { EnginePool } from '../src/lib/engine'
import { explain, isBad } from '../src/lib/explain'
import { buildInsights } from '../src/lib/insights'
import type { Analysis } from '../src/lib/types'
import archive from './fixtures/archive.json'
import { nodeTransport } from './support/nodeEngine'

const games = (archive.games as RawGame[]).flatMap((g) => toGame(g, 'sampleplayer') ?? [])

describe('full pipeline on synthetic games', () => {
  const pool = new EnginePool(4, nodeTransport)
  afterAll(() => pool.close())

  it('analyses games and turns them into insights that add up', async () => {
    const book = makeBook(bookData)
    const analyses = new Map<string, Analysis>()
    for (const game of games.slice(0, 5)) {
      const progress: number[] = []
      const a = await analyseGame(game, pool, book, { onProgress: (p) => progress.push(p) })
      analyses.set(game.id, a)

      expect(a.moves).toHaveLength(game.sans.length)
      expect(a.curve).toHaveLength(game.sans.length + 1)
      expect(a.bookPly).toBeGreaterThan(1)
      expect(progress.at(-1)).toBe(1)
      for (const c of [...a.curve, a.accuracy.w, a.accuracy.b]) {
        expect(c).toBeGreaterThanOrEqual(0)
        expect(c).toBeLessThanOrEqual(100)
      }
      for (const m of a.moves.filter((m) => isBad(m.cls))) {
        const text = explain(m)!
        expect(m.motif).toBeDefined()
        expect(`${text.title} ${text.body}`).not.toMatch(/undefined|null|NaN/)
      }
    }

    const insights = buildInsights(games, analyses)
    expect(insights.total.games).toBe(games.length)
    expect(insights.total.win + insights.total.draw + insights.total.loss).toBe(games.length)
    expect(insights.checked).toBe(5)
    expect(insights.leaks.length).toBeGreaterThan(0)
    const costs = insights.leaks.map((l) => l.cost)
    expect(costs).toEqual(costs.toSorted((a, b) => b - a))
    const phaseCost = insights.phases.reduce((n, p) => n + p.cost, 0)
    expect(costs.reduce((a, b) => a + b, 0)).toBeCloseTo(phaseCost, 5)
  }, 180_000)

  it('stops when cancelled', async () => {
    const abort = new AbortController()
    const run = analyseGame(games[6], pool, makeBook(bookData), { signal: abort.signal })
    abort.abort()
    await expect(run).rejects.toThrow()
  })
})
