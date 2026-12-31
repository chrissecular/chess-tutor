import { useSyncExternalStore } from 'react'

export type Room = 'title' | 'report' | 'progress' | 'trophies' | 'games' | 'review' | 'openings' | 'lesson' | 'rematch'
export interface Route {
  room: Room
  id?: string
  sub?: string
}

const ROOMS: Record<string, Room> = {
  '': 'title',
  report: 'report',
  progress: 'progress',
  trophies: 'trophies',
  games: 'games',
  game: 'review',
  openings: 'openings',
  opening: 'lesson',
  rematch: 'rematch',
}

function parse(hash: string): Route {
  const [head, id, sub] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  return { room: ROOMS[head] ?? 'title', id, sub }
}

export const href = {
  title: '#/',
  report: '#/report',
  progress: '#/progress',
  trophies: (id?: string) => `#/trophies${id ? `/${id}` : ''}`,
  games: '#/games',
  game: (id: string, ply?: number) => `#/game/${encodeURIComponent(id)}${ply === undefined ? '' : `/${ply}`}`,
  openings: '#/openings',
  opening: (id: string, line?: string) => `#/opening/${id}${line ? `/${line}` : ''}`,
  rematch: (leak?: string) => `#/rematch${leak ? `/${leak}` : ''}`,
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
