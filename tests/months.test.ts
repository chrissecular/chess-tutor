import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchArchives, monthIsFinal } from '../src/lib/chesscom'

const month = (path: string) => `https://api.chess.com/pub/player/someone/games/${path}`
const at = (iso: string) => Date.parse(iso)

afterEach(() => vi.unstubAllGlobals())

describe('new months', () => {
  const asked = async (listed: string[], now: string) => {
    vi.stubGlobal('fetch', async () => Response.json({ archives: listed.map(month) }))
    return (await fetchArchives('Someone', undefined, at(now))).map((url) => url.replace(month(''), ''))
  }

  it('asks for a new month even when chess.com has not listed it yet', async () => {
    expect(await asked(['2026/11', '2026/12'], '2027-01-01T21:28Z')).toEqual(['2027/01', '2026/12', '2026/11'])
  })
  it('asks for it once when it is listed', async () => {
    expect(await asked(['2026/12', '2027/01'], '2027-01-01T21:28Z')).toEqual(['2027/01', '2026/12'])
  })
  it('keeps to the old month until it ends in California', async () => {
    expect(await asked(['2026/12'], '2027-01-01T06:59Z')).toEqual(['2026/12'])
    expect(await asked(['2026/12'], '2027-01-01T08:00Z')).toEqual(['2027/01', '2026/12'])
    expect(await asked(['2027/06'], '2027-07-01T07:00Z')).toEqual(['2027/07', '2027/06'])
  })
})

describe('finished months', () => {
  it('keeps fetching a month until chess.com can have no more games for it', () => {
    // Played at 02:30 in London on 1 January, a game is still in chess.com's December.
    expect(monthIsFinal(month('2026/12'), at('2027-01-01T00:30Z'))).toBe(false)
    expect(monthIsFinal(month('2026/12'), at('2027-01-01T22:00Z'))).toBe(false)
    expect(monthIsFinal(month('2026/12'), at('2027-01-03T00:00Z'))).toBe(true)
    expect(monthIsFinal(month('2027/01'), at('2027-01-31T23:59Z'))).toBe(false)
    expect(monthIsFinal(month('2027/01'), at('2027-02-03T00:00Z'))).toBe(true)
  })
  it('fetches December 2026 again where it was marked finished too early', () => {
    expect(monthIsFinal(month('2026/12'), undefined)).toBe(false)
    expect(monthIsFinal(month('2026/11'), undefined)).toBe(true)
  })
})
