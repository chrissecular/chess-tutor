import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { dayOf, type Practice } from './lib/progress'

/** What you've practised. Lives in localStorage, never leaves the browser. */
interface Training {
  /** "italian/pianissimo" -> times drilled start to finish without a mistake. */
  drills: Record<string, number>
  /** "gameId:ply" -> spaced repetition state for a rematch position. */
  rematches: Record<string, { level: number; due: number }>
  bestStreak: number
  learned: Record<string, true>
  /** When each line was last played through, in milliseconds. */
  seen: Record<string, number>
  /** Games you'd let slip and have since won here: when, in milliseconds, and the fewest moves taken back. */
  finished: Record<string, { at: number; takeBacks: number }>
  /** "2026-12-31" -> what you got done that day, for the weekly log. */
  practice: Record<string, Practice>
  finishLesson(line: string): void
  finishDrill(line: string): void
  /** Played through to the end, mistakes or not. */
  playThrough(line: string): void
  answer(position: string, right: boolean, streak: number): void
  finishGame(id: string, takeBacks: number): void
}

const DAY = 86_400_000
/** Days until a solved position comes back: tomorrow, then further and further out. */
const GAPS = [1, 3, 7, 21, 60]

const practised = (practice: Record<string, Practice>, what: keyof Practice) => {
  const today = dayOf(new Date())
  const sofar = practice[today] ?? { solved: 0, lines: 0 }
  return { ...practice, [today]: { ...sofar, [what]: (sofar[what] ?? 0) + 1 } }
}

export const useTraining = create<Training>()(
  persist(
    (set) => ({
      drills: {},
      rematches: {},
      learned: {},
      seen: {},
      finished: {},
      bestStreak: 0,
      practice: {},
      finishLesson: (line) => set((s) => ({ learned: { ...s.learned, [line]: true }, practice: practised(s.practice, 'lines') })),
      finishDrill: (line) =>
        set((s) => ({ drills: { ...s.drills, [line]: (s.drills[line] ?? 0) + 1 }, practice: practised(s.practice, 'lines') })),
      playThrough: (line) => set((s) => ({ seen: { ...s.seen, [line]: Date.now() } })),
      answer: (position, right, streak) =>
        set((s) => {
          const level = right ? (s.rematches[position]?.level ?? 0) + 1 : 0
          const due = right ? Date.now() + GAPS[Math.min(level, GAPS.length) - 1] * DAY : Date.now()
          return {
            rematches: { ...s.rematches, [position]: { level, due } },
            bestStreak: Math.max(s.bestStreak, streak),
            practice: right ? practised(s.practice, 'solved') : s.practice,
          }
        }),
      finishGame: (id, takeBacks) =>
        set((s) => ({
          finished: { ...s.finished, [id]: { at: Date.now(), takeBacks: Math.min(takeBacks, s.finished[id]?.takeBacks ?? Infinity) } },
          // Playing the same one again straight away is one game won back, not two.
          practice: s.finished[id] && dayOf(new Date(s.finished[id].at)) === dayOf(new Date()) ? s.practice : practised(s.practice, 'won'),
        })),
    }),
    { name: 'chess-tutor:training' },
  ),
)

/** How many times running you've beaten a position, and when you last did, in Unix seconds. */
export const beaten = (rematches: Training['rematches']) =>
  Object.values(rematches)
    .filter((r) => r.level > 0)
    .map(({ level, due }) => ({ times: level, at: (due - GAPS[Math.min(level, GAPS.length) - 1] * DAY) / 1000 }))

export const isDue = (r: { due: number } | undefined) => !r || r.due <= Date.now()
