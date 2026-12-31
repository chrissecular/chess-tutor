import { describe, expect, it } from 'vitest'
import { ALL_TIME, monthInRange, onwards, rangeLabel, within } from '../src/lib/range'
import type { Game } from '../src/lib/types'

/** Finished at this moment on the player's own clock. */
const at = (...local: [number, number, number, number, number]) => {
  const [y, m, d, h, min] = local
  return { id: local.join('-'), end: new Date(y, m - 1, d, h, min).getTime() / 1000 } as Game
}
const ids = (games: Game[]) => games.map((g) => g.id)
const month = (path: string) => `https://api.chess.com/pub/player/someone/games/${path}`

describe('choosing dates', () => {
  const lastOf2025 = at(2025, 12, 31, 23, 59)
  const firstOf2026 = at(2026, 1, 1, 0, 0)
  const lateMarch = at(2026, 3, 31, 23, 59)
  const april = at(2026, 4, 1, 0, 0)
  const all = [lastOf2025, firstOf2026, lateMarch, april]

  it('counts everything until told otherwise', () => {
    expect(within(all, ALL_TIME)).toEqual(all)
  })
  it('splits the years at midnight where the player is', () => {
    expect(ids(within(all, onwards(2026)))).toEqual(ids([firstOf2026, lateMarch, april]))
  })
  it('includes the whole of the last day', () => {
    expect(ids(within(all, { from: null, to: '2026-03-31' }))).toEqual(ids([lastOf2025, firstOf2026, lateMarch]))
    expect(ids(within(all, { from: '2026-03-31', to: '2026-03-31' }))).toEqual(ids([lateMarch]))
  })
  it('only asks chess.com for months that could matter', () => {
    const wanted = (range: Parameters<typeof monthInRange>[1]) =>
      ['2025/10', '2025/11', '2025/12', '2026/01', '2026/02'].filter((m) => monthInRange(month(m), range))
    expect(wanted(ALL_TIME)).toHaveLength(5)
    // December stays: its last hours are already January somewhere.
    expect(wanted(onwards(2026))).toEqual(['2025/12', '2026/01', '2026/02'])
    expect(wanted({ from: '2025-11-10', to: '2025-11-20' })).toEqual(['2025/11'])
    expect(wanted({ from: null, to: '2025-11-20' })).toEqual(['2025/10', '2025/11'])
  })
  it('says what is being counted', () => {
    expect(rangeLabel(ALL_TIME)).toBe('All games')
    expect(rangeLabel(onwards(2026))).toBe('2026 onwards')
    expect(rangeLabel({ from: '2025-01-01', to: '2025-12-31' })).toBe('2025')
    expect(rangeLabel({ from: '2026-03-05', to: null })).toMatch(/^Since .*2026/)
    expect(rangeLabel({ from: null, to: '2026-03-05' })).toMatch(/^Up to .*2026/)
    // One year between them, said once.
    expect(rangeLabel({ from: '2026-03-05', to: '2026-03-28' }).match(/2026/g)).toHaveLength(1)
  })
})
