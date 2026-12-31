import { describe, expect, it, vi } from 'vitest'
import { EnginePool, type Transport } from '../src/lib/engine'

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** Answers like a UCI engine. `dies` picks the command that kills it instead. */
function fakeTransport(dies?: 'uci' | 'go'): Transport {
  let say = (_: string) => {}
  let fail = () => {}
  let open = true
  const later = (run: () => void) => setTimeout(() => open && run())
  return {
    post(line) {
      if (dies && line.startsWith(dies)) later(() => fail())
      else if (line === 'uci') later(() => say('uciok'))
      else if (line === 'isready') later(() => say('readyok'))
      else if (line.startsWith('go')) {
        later(() => {
          say('info depth 1 multipv 1 score cp 30 nodes 20 pv e2e4')
          say('bestmove e2e4')
        })
      }
    },
    listen(onLine, onFail) {
      say = onLine
      fail = onFail
    },
    close: () => (open = false),
  }
}

/** A pool whose engines die until `fix` is called. */
function brokenPool(size: number, dies: 'uci' | 'go') {
  let broken = true
  const onDown = vi.fn()
  const pool = new EnginePool(size, () => fakeTransport(broken ? dies : undefined), onDown)
  return { pool, onDown, fix: () => (broken = false) }
}

describe('when the engine fails', () => {
  it.each(['uci', 'go'] as const)('reports it once and finishes every search after a restart (dies on %s)', async (dies) => {
    const { pool, onDown, fix } = brokenPool(3, dies)
    const searches = Array.from({ length: 8 }, () => pool.search(FEN, { depth: 1 }))
    await vi.waitFor(() => expect(onDown).toHaveBeenCalledTimes(1))

    // Still broken: it says so again rather than going quiet.
    pool.restart()
    await vi.waitFor(() => expect(onDown).toHaveBeenCalledTimes(2))

    fix()
    pool.restart()
    const results = await Promise.all(searches)
    expect(results.map((r) => r.best)).toEqual(Array(8).fill('e2e4'))
    expect(onDown).toHaveBeenCalledTimes(2)
  })

  it('lets you cancel a search that is waiting for a restart', async () => {
    const { pool, onDown } = brokenPool(1, 'uci')
    const abort = new AbortController()
    const search = pool.search(FEN, { depth: 1, signal: abort.signal })
    await vi.waitFor(() => expect(onDown).toHaveBeenCalled())
    abort.abort()
    await expect(search).rejects.toBe(abort.signal.reason)
  })
})
