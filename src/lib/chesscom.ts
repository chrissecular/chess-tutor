import { parsePgn } from './pgn'
import type { Game, Outcome, TimeClass } from './types'

const API = 'https://api.chess.com/pub'

export class ChessComError extends Error {
  readonly kind: 'not-found' | 'busy' | 'offline' | 'other'
  constructor(kind: 'not-found' | 'busy' | 'offline' | 'other', message: string) {
    super(message)
    this.kind = kind
  }
}

export interface Profile {
  username: string
  avatar?: string
  name?: string
  joined?: number
}

export interface RawSide {
  username: string
  rating: number
  result: string
}

export interface RawGame {
  url: string
  uuid?: string
  pgn?: string
  end_time: number
  time_class: string
  time_control: string
  rated?: boolean
  rules: string
  white: RawSide
  black: RawSide
  eco?: string
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function get<T>(url: string, signal?: AbortSignal): Promise<T> {
  // chess.com asks for one request at a time and answers 429 when pushed.
  for (let attempt = 0; ; attempt++) {
    let res: Response
    try {
      res = await fetch(url, { signal })
    } catch (error) {
      if (signal?.aborted) throw error
      // A dropped connection and a request blocked by chess.com's firewall look the same from here.
      throw new ChessComError(
        'offline',
        "Couldn't reach chess.com. Check your connection. If that's fine, chess.com may be blocking requests, so try again in a few minutes.",
      )
    }
    if (res.ok) return res.json() as Promise<T>
    if (res.status === 404 || res.status === 410) {
      throw new ChessComError('not-found', 'No chess.com player has that username. Check the spelling.')
    }
    if (res.status === 429 && attempt < 4) {
      await wait(1500 * 2 ** attempt)
      continue
    }
    throw res.status === 429
      ? new ChessComError('busy', 'chess.com is limiting requests right now. Wait a minute, then try again.')
      : new ChessComError('other', `chess.com answered with an error (${res.status}). Try again shortly.`)
  }
}

const slug = (username: string) => encodeURIComponent(username.trim().toLowerCase())

export async function fetchProfile(username: string, signal?: AbortSignal): Promise<Profile> {
  const raw = await get<{ username: string; avatar?: string; name?: string; joined?: number; url?: string }>(
    `${API}/player/${slug(username)}`,
    signal,
  )
  // The profile URL keeps the capitalisation the player chose; `username` is lower-cased.
  const styled = raw.url?.split('/').pop()
  const display = styled?.toLowerCase() === raw.username.toLowerCase() ? styled : raw.username
  return { username: display, avatar: raw.avatar, name: raw.name, joined: raw.joined }
}

const HOUR = 3_600_000
/**
 * The month chess.com is filing games under, as "2027/01". It turns over at midnight Pacific time, which
 * is 08:00 UTC, or 07:00 in summer. An hour early does no harm: the new month is just empty.
 */
const monthAt = (now: number) => new Date(now - 7 * HOUR).toISOString().slice(0, 7).replace('-', '/')

/** Monthly archive URLs, newest first. */
export async function fetchArchives(username: string, signal?: AbortSignal, now = Date.now()): Promise<string[]> {
  const games = `${API}/player/${slug(username)}/games`
  const { archives } = await get<{ archives: string[] }>(`${games}/archives`, signal)
  // The list can be hours old, so a month that has just begun may be missing from it.
  const current = monthAt(now)
  return (archives.some((url) => url.endsWith(current)) ? archives : [...archives, `${games}/${current}`]).toReversed()
}

/** Months marked finished without a date were marked by an older version, too eagerly. Count them as fetched then. */
const UNDATED = Date.UTC(2027, 0, 2)
/**
 * Whether a month fetched at this moment was over, and can never gain another game. That's from the 3rd
 * of the next month: a day or two after it ends, so chess.com has caught up.
 */
export function monthIsFinal(url: string, fetchedAt = UNDATED): boolean {
  const [y, m] = url.split('/').slice(-2).map(Number)
  return fetchedAt >= Date.UTC(y, m, 3)
}

export async function fetchMonth(url: string, username: string, signal?: AbortSignal): Promise<Game[]> {
  const { games } = await get<{ games: RawGame[] }>(url, signal)
  return games.flatMap((g) => toGame(g, username) ?? [])
}

const DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'])

/** Returns null for variants, custom starting positions and games with no moves to learn from. */
export function toGame(raw: RawGame, username: string): Game | null {
  if (raw.rules !== 'chess' || !raw.pgn) return null
  const user = username.trim().toLowerCase()
  const me = raw.white.username.toLowerCase() === user ? 'w' : raw.black.username.toLowerCase() === user ? 'b' : null
  if (!me) return null

  const { headers, sans, clocks } = parsePgn(raw.pgn)
  if (headers.SetUp === '1' || sans.length < 2) return null

  const mine = me === 'w' ? raw.white : raw.black
  const theirs = me === 'w' ? raw.black : raw.white
  const outcome: Outcome = mine.result === 'win' ? 'win' : DRAWS.has(mine.result) ? 'draw' : 'loss'

  return {
    id: raw.uuid ?? raw.url,
    url: raw.url,
    user,
    end: raw.end_time,
    timeClass: raw.time_class as TimeClass,
    timeControl: raw.time_control,
    rated: raw.rated ?? false,
    me,
    white: { name: raw.white.username, rating: raw.white.rating },
    black: { name: raw.black.username, rating: raw.black.rating },
    outcome,
    how: outcome === 'win' ? theirs.result : mine.result,
    opening: openingFromUrl(headers.ECOUrl ?? raw.eco),
    sans,
    clocks,
  }
}

/** ".../openings/Italian-Game-Two-Knights-Defense-4.Ng5-d5" -> "Italian Game Two Knights Defense". */
export function openingFromUrl(url: string | undefined): string | null {
  const tail = url?.split('/openings/')[1]
  if (!tail) return null
  const words = decodeURIComponent(tail).split('-')
  const cut = words.findIndex((w) => /^\d+\./.test(w) || w === '...' || /^\.\.\./.test(w))
  const name = (cut === -1 ? words : words.slice(0, cut)).join(' ').replace(/\s+/g, ' ').trim()
  return !name || name === 'Undefined' ? null : punctuate(name)
}

/** URLs drop apostrophes and hyphens; put back the ones that matter. */
const punctuate = (name: string) =>
  name
    .replace(/\b(Queen|King|Petrov|Alekhine|Bird|Bishop|Philidor|Owen|Anderssen|Larsen)s\b/g, "$1's")
    .replace(/\b(Caro) (Kann)\b/, '$1-$2')
    .replace(/\b(Nimzo|Bogo) (Indian)\b/, '$1-$2')

/** "Italian Game Two Knights Defense" -> "Italian Game". */
export function openingFamily(name: string): string {
  return /^.*?\b(?:Gambit (?:Declined|Accepted)|Defense|Game|Opening|Gambit|System|Attack|Lopez)\b/.exec(name)?.[0] ?? name
}

const HOW: Record<string, string> = {
  checkmated: 'checkmate',
  timeout: 'time',
  resigned: 'resignation',
  abandoned: 'abandonment',
  agreed: 'agreement',
  repetition: 'repetition',
  stalemate: 'stalemate',
  insufficient: 'insufficient material',
  '50move': 'the 50-move rule',
  timevsinsufficient: 'time vs insufficient material',
}
export const howLabel = (how: string) => HOW[how] ?? how
