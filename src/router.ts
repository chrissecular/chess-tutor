import { useSyncExternalStore } from 'react'

export type Room = 'title' | 'today' | 'report' | 'progress' | 'trophies' | 'games' | 'review' | 'won' | 'finish' | 'openings' | 'lesson' | 'rematch'
export interface Route {
  room: Room
  id?: string
  sub?: string
  /** Opened as one of today's rounds. */
  today?: boolean
}

const ROOMS: Record<string, Room> = {
  '': 'title',
  today: 'today',
  report: 'report',
  progress: 'progress',
  trophies: 'trophies',
  games: 'games',
  game: 'review',
  won: 'won',
  finish: 'finish',
  openings: 'openings',
  opening: 'lesson',
  rematch: 'rematch',
}

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  const today = parts.length > 1 && parts.at(-1) === 'today'
  const [head, id, sub] = today ? parts.slice(0, -1) : parts
  return { room: ROOMS[head] ?? 'title', id, sub, today }
}

export const href = {
  title: '#/',
  today: '#/today',
  report: '#/report',
  progress: '#/progress',
  trophies: (id?: string) => `#/trophies${id ? `/${id}` : ''}`,
  games: '#/games',
  game: (id: string, ply?: number) => `#/game/${encodeURIComponent(id)}${ply === undefined ? '' : `/${ply}`}`,
  /** The games you were winning and didn't win. */
  won: '#/won',
  /** One of them, from where it was last yours to win. With a `ply`, any game from any move. */
  finish: (id: string, ply?: number) => `#/finish/${encodeURIComponent(id)}${ply === undefined ? '' : `/${ply}`}`,
  openings: '#/openings',
  opening: (id: string, line?: string) => `#/opening/${id}${line ? `/${line}` : ''}`,
  rematch: (leak?: string) => `#/rematch${leak ? `/${leak}` : ''}`,
  /** The same place, opened as one of today's rounds. */
  round: (to: string) => `${to}/today`,
}

let hash = location.hash
let route = parse(hash)

const subscribe = (onChange: () => void) => {
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}
const snapshot = () => {
  if (location.hash !== hash) route = parse((hash = location.hash))
  return route
}

export const useRoute = () => useSyncExternalStore(subscribe, snapshot)
export const go = (to: string) => void (location.hash = to)
/** Changes the address without adding a Back step or a room change. */
export const replace = (to: string) => history.replaceState(null, '', to)
