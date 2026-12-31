import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { dayOf } from './lib/progress'

/** `win` is the bonus round, on days there's a game to finish. */
export type Round = 'game' | 'rematches' | 'line' | 'win'

/** What today's rounds hold once you've opened them, so they don't change while you're at it. */
interface Day {
  day: string
  user: string
  game?: { id: string }
  spots?: string[]
  line?: string
  /** The game to finish. */
  win?: string
  done: Partial<Record<Round, true>>
}

interface TodayState {
  now: Day | null
  open(user: string, what: Partial<Pick<Day, 'game' | 'spots' | 'line' | 'win'>>): void
  finish(round: Round): void
}

export const useToday = create<TodayState>()(
  persist(
    (set) => ({
      now: null,
      open: (user, what) => set(({ now }) => ({ now: { ...(current(now, user) ?? { day: dayOf(new Date()), user, done: {} }), ...what } })),
      finish: (round) => set(({ now }) => ({ now: now && { ...now, done: { ...now.done, [round]: true } } })),
    }),
    { name: 'chess-tutor:today' },
  ),
)

/** Yesterday's rounds, or another player's, don't count. */
export const current = (now: Day | null, user: string | undefined) => (now && now.user === user && now.day === dayOf(new Date()) ? now : null)
