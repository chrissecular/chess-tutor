import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const saved = new Map<string, string>()
const localStorage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
  removeItem: (key: string) => void saved.delete(key),
}
vi.stubGlobal('window', { localStorage })
// Saved by a version that had never heard of winning games back.
saved.set('chess-tutor:training', JSON.stringify({ state: { bestStreak: 4, practice: { '2026-12-30': { solved: 2, lines: 0 } } }, version: 0 }))
const { useTraining } = await import('../src/training')
const win = (id: string, takeBacks: number) => useTraining.getState().finishGame(id, takeBacks)

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('keeps a game you won back, and counts it as practice once a day', () => {
  expect(useTraining.getState().finished).toEqual({})

  vi.setSystemTime(new Date(2026, 11, 30, 12))
  win('a', 3)
  win('a', 1)
  win('a', 2)
  expect(useTraining.getState().finished.a.takeBacks).toBe(1)
  expect(useTraining.getState().practice['2026-12-30']).toEqual({ solved: 2, lines: 0, won: 1 })

  win('b', 0)
  expect(useTraining.getState().practice['2026-12-30'].won).toBe(2)

  vi.setSystemTime(new Date(2026, 11, 31, 12))
  win('a', 5)
  expect(useTraining.getState().finished.a).toEqual({ at: Date.now(), takeBacks: 1 })
  expect(useTraining.getState().practice['2026-12-31']).toEqual({ solved: 0, lines: 0, won: 1 })
  expect(useTraining.getState().bestStreak).toBe(4)
})
