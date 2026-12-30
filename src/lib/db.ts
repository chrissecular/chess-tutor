import { openDB, type DBSchema } from 'idb'
import { ANALYSIS_VERSION } from './analyse'
import type { Analysis, Game } from './types'

interface Schema extends DBSchema {
  games: { key: [string, string]; value: Game; indexes: { user: string } }
  analyses: { key: [string, string]; value: Analysis; indexes: { user: string } }
  /** Monthly archives that can no longer change, so they never need fetching again. */
  months: { key: [string, string]; value: { user: string; url: string } }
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
  return !!(await (await open()).getKey('months', [user, url]))
}
/** `closed` months are over, so they are remembered as fully fetched. */
export async function saveMonth(user: string, url: string, games: Game[], closed: boolean) {
  const tx = (await open()).transaction(['games', 'months'], 'readwrite')
  await Promise.all([
    ...games.map((g) => tx.objectStore('games').put(g)),
    closed ? tx.objectStore('months').put({ user, url }) : undefined,
    tx.done,
  ])
}
