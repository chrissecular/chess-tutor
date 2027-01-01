import { openDB, type DBSchema } from 'idb'
import { ANALYSIS_VERSION } from './analyse'
import { monthIsFinal } from './chesscom'
import type { Analysis, Game } from './types'

interface Schema extends DBSchema {
  games: { key: [string, string]; value: Game; indexes: { user: string } }
  analyses: { key: [string, string]; value: Analysis; indexes: { user: string } }
  /** Monthly archives that can no longer change, so they never need fetching again. */
  months: { key: [string, string]; value: { user: string; url: string; at?: number } }
}

const db = () =>
  openDB<Schema>('chess-tutor', 1, {
    upgrade(d) {
      for (const store of ['games', 'analyses'] as const) {
        d.createObjectStore(store, { keyPath: ['user', 'id'] }).createIndex('user', 'user')
      }
      d.createObjectStore('months', { keyPath: ['user', 'url'] })
    },
  })
let handle: ReturnType<typeof db> | undefined
const open = () => (handle ??= db())

export async function loadGames(user: string): Promise<Game[]> {
  return (await open()).getAllFromIndex('games', 'user', user)
}
export async function loadAnalyses(user: string): Promise<Analysis[]> {
  const all = await (await open()).getAllFromIndex('analyses', 'user', user)
  return all.filter((a) => a.version === ANALYSIS_VERSION)
}
export async function saveAnalysis(analysis: Analysis) {
  await (await open()).put('analyses', analysis)
}
export async function monthIsSaved(user: string, url: string) {
  const saved = await (await open()).get('months', [user, url])
  return !!saved && monthIsFinal(url, saved.at)
}
/** `at` is when the month was fetched. One that was already over is remembered, and not fetched again. */
export async function saveMonth(user: string, url: string, games: Game[], at: number) {
  const tx = (await open()).transaction(['games', 'months'], 'readwrite')
  await Promise.all([
    ...games.map((g) => tx.objectStore('games').put(g)),
    monthIsFinal(url, at) ? tx.objectStore('months').put({ user, url, at }) : undefined,
    tx.done,
  ])
}
