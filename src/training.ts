import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** What you've practised. Lives in localStorage, never leaves the browser. */
interface Training {
  /** "italian/pianissimo" -> times drilled start to finish without a mistake. */
  drills: Record<string, number>
  /** "gameId:ply" -> spaced repetition state for a rematch position. */
  rematches: Record<string, { level: number; due: number }>
  bestStreak: number
  learned: Record<string, true>
  finishLesson(line: string): void
  finishDrill(line: string): void
  answer(position: string, right: boolean, streak: number): void
}

const DAY = 86_400_000
/** Days until a solved position comes back: tomorrow, then further and further out. */
const GAPS = [1, 3, 7, 21, 60]

export const useTraining = create<Training>()(
  persist(
    (set) => ({
      drills: {},
      rematches: {},
      learned: {},
      bestStreak: 0,
      finishLesson: (line) => set((s) => ({ learned: { ...s.learned, [line]: true } })),
      finishDrill: (line) => set((s) => ({ drills: { ...s.drills, [line]: (s.drills[line] ?? 0) + 1 } })),
      answer: (position, right, streak) =>
        set((s) => {
          const level = right ? (s.rematches[position]?.level ?? 0) + 1 : 0
          const due = right ? Date.now() + GAPS[Math.min(level, GAPS.length) - 1] * DAY : Date.now()
          return {
            rematches: { ...s.rematches, [position]: { level, due } },
            bestStreak: Math.max(s.bestStreak, streak),
          }
        }),
    }),
    { name: 'chess-tutor:training' },
  ),
)

export const isDue = (r: { due: number } | undefined) => !r || r.due <= Date.now()
